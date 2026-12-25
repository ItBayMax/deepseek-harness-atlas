# 21 · exec-host：让工具在另一台机器上执行

> 基线：`dsh@0.4.0-alpha.1`（上游 commit `e018ed8`）· 本篇为 0.4.0 全新
> 对应源码：`packages/experimental/exec-host*`、`packages/experimental/client-ui-exec-host`、`packages/fs/fs-exec-host`；
> 官方文档 [`docs/subsystems/exec-host.zh.md`](../deepseek-harness/docs/subsystems/exec-host.zh.md)。
> 结论来自读源码，没有连真实机器跑过。

## 〇、一句话

**dsh、模型、会话日志都留在你这台机器上，只有工具的动作送到远端去做。**

`bash`、读写文件、搜索、`run_code` 发起的调用，可以落到你 `~/.ssh/config` 里的任意一台主机。
它随 dsh 一起安装，但默认关闭，插件页也不显示，要改配置才能开。

### 它和 14 篇讲的 SSH 是两回事

dsh 里现在有两条上远端的路，**并存**，不是新旧替换：

| | `packages/ssh/`（[14 篇](14-远程执行与账号体系.md)） | exec-host（本篇） |
|---|---|---|
| 换的是什么 | 整个会话的 `ctx.fs` / `ctx.subprocess` | **每一次工具调用**的目标 |
| 一个会话能用几台机器 | 一台 | 可以多台 |
| 读一个目录 | 每个小动作一次网络往返 | 整个函数送过去跑完再回来 |
| 远端要先装什么 | 部署方装好 helper | **什么都不用**，首次连接自动装 |
| 受益的工具 | 所有走 `ctx.fs` / `ctx.subprocess` 的，包括终端、LSP | 只有声明支持的 |
| Web 界面 | 自己集成 | 有现成的可选 bundle |

名字还改过两次，查资料时会碰到：最早叫 `environment`，然后是 `tool-exec-host`，最后定为 `exec-host` 和 `exec-host-policy`。

## 一、五层，各管一件事

| 层 | 包 | 管什么 | 不管什么 |
|---|---|---|---|
| 注册表 | `exec-host`（`ctx.execHosts`） | 登记主机、缓存连接、跑函数 | 不管谁能用 |
| 传输 | `exec-host-ssh`、`-ssh-config`、`-local` | 怎么连上 | 不实现执行协议 |
| 策略 | `exec-host-policy`（`ctx.execHostPolicy`） | 每个会话的允许名单、当前主机 | 不联系任何主机 |
| 工具 | `core/tools` 和各工具包 | 声明自己能不能在远端跑 | 不知道 SSH 存在 |
| 界面 | `client-ui-exec-host` | 把远端文件夹加成工作区 | 不自己写名单 |

**远端没有插件系统。** 工具把一个自包含函数的**源码文本**发过去，远端的守护进程执行它。
好处是装卸插件不用更新远端；代价是这个函数不能引用外面的变量，也不能 import。
仓库里有个静态检查专门盯这件事：`pnpm run verify-exec-host-functions`。

官方否决了"直接用远程 `ctx.fs`"，理由很具体：*每个原语都是一次往返，工具无法把多步操作保留在远端*。
在 50 毫秒延迟的链路上，遍历一千个文件，一种做法是一次往返，另一种是上千次。

## 二、一次调用落到哪台机器

### 每个工具先声明自己和机器的关系

| `host` 写什么 | 意思 | 例子 |
|---|---|---|
| **不写** | 只能在本机跑，目标是远端就直接失败 | `lsp`、`present` |
| `'bound'` | 在目标主机上跑 | `bash`、`read`、`write`、`glob`、`run_code` |
| `'explicit'` | 主机写在工具自己的参数里 | `change_host` |
| `'independent'` | 效果和机器无关 | `todo_write`、`web_fetch`、`subagent` |

默认值选得很对：**不声明等于不支持，直接报错**，不会悄悄在本机跑一遍。

### 目标在所有策略之前就定死

```ts
// packages/core/tools/src/pipeline.ts:283-294
  private resolveCallHost(exec: ToolExecutionInput, definition: ToolDefinition): ToolHostTarget | undefined {
    if (definition.host === 'explicit' || definition.host === 'independent') return undefined
    // A program call runs where its enclosing execution runs; that target travels in the input, so a pipeline that
    // never saw the enclosing execution still inherits it.
    const host = exec.parent === undefined
      ? definition.resolveHost?.(exec.arguments, exec)
      : exec.parent.host
    if (host !== undefined && definition.host !== 'bound') {
      throw new HostUnsupportedError(definition.name, host.id)
    }
    return host
  }
```

解析只做一次，结果写进只读的 `exec.host`。之后的审批、守卫、工具本体、结果观察者，看到的是同一个值。
不然就可能出现"审批时说的是测试机，执行时已经切到生产机"。

### 嵌套调用怎么算

| 场景 | 规则 |
|---|---|
| `run_code` 里再调工具 | 继承外层那次 `run_code` 的目标 |
| `run_code` 程序**自己的代码** | ⚠️ **仍在本机跑**，送去远端的只有它发起的工具调用 |
| 程序里调 `change_host` | 对本次程序无效，下一次才生效 |
| 本地子代理 | 委派那一刻复制父级的名单和当前主机，之后父级再切换不影响它 |
| 外部子代理（Codex、Claude Code） | 不继承，在本机跑 |

子代理那条处理得很小心：如果子级的环境里没有主机策略服务，**直接拒绝启动**。
注释写了原因，否则子级会以为自己在远端，实际改的是你本机的文件。

## 三、授权：名单和"当前在哪"分开存

- **允许名单**：这个会话可以用哪些机器。由人在界面上选，或者由 Host 插件写。**没有任何模型工具能改它。**
- **当前主机**：现在在哪台上跑。模型可以用 `change_host` 切，但只能在名单里切。

随附的界面用了最保守的写法：在某台主机上选了文件夹开会话，名单里就**只有这一台**。
名单不到两台，`change_host` 工具根本不会出现在模型面前。

> 这是 [13 篇](13-新交互模态与多提供者接缝.md) 讲过的"用看不见代替被拒绝"：
> 没得选的时候，不要给模型一个必然失败的工具。

## 四、它是安全边界吗

官方没有这么声称，而且主动写清楚了边界在哪断。几条最要紧的：

| 限制 | 后果 |
|---|---|
| 名单只限制**工具调用** | Host 上的插件可以到达每一台已注册的主机 |
| 程序自己的代码在本机跑 | 会话只允许远端时，`run_code` 里的 Node 代码仍能按沙箱模式访问**本机** |
| 与机器无关的工具不受限 | "不许碰本机"的会话照样能调它们 |
| 没有名单记录 → 允许本机 | 换到不带这个插件的组合里恢复会话，**工具会静默回到本机跑** |

最后一条尤其要记住：原本只该动远端的会话，换个环境打开，就可能动到你自己的机器。

### 和"授权做得细、隔离不做"的家族模式对照

[18 篇](18-SuperAgent架构解析与落地评估.md) 归纳过 CUA、claude-code-mods 和 superagent 原型的共同取向：
边界建在授权，不建在隔离。exec-host **一半符合，另一半是反例**：

| 问题 | 靠什么 | |
|---|---|---|
| 能去哪台机器 | 会话的允许名单 | 授权 |
| 到了那台能碰什么 | **会话的沙箱模式原样带过去**：文件写入有围栏，命令用 `bwrap` 包住 | **真隔离** |
| 对面是不是本人 | SSH 严格主机密钥 | 传输认证 |

隔离那一半做得很硬，条件不满足就拒绝，不会放行：

```ts
// packages/experimental/exec-host/src/sandbox.ts:206-217
export function confinedExec(argv: readonly string[], run: RunSandbox): ConfinedCommand | undefined {
  if (run.mode === 'danger-full-access') return undefined
  const { runner } = run
  if (runner === undefined) throw sandboxUnavailable(run.mode, process.platform)
  const wrap: ConfinedArgv = {
    argv: [...bwrapRunnerArgv(run.policy), '--', ...argv],
    enforcement: 'full',
    denialSignatures: BWRAP_DENIAL_SIGNATURES,
    runnerFailureRules: BWRAP_RUNNER_FAILURE_RULES,
  }
  return { run: { ...run, enforcement: 'full', runner }, wrap }
}
```

为什么这里有隔离、CUA 没有？我的判断是：`bash` 在本机本来就有沙箱，
如果搬到远端就没了，那切一次主机等于绕过一次沙箱。桌面操作没有现成的沙箱可以带。

⚠️ 副作用：远端是 macOS 或 Windows 时没有可用的 `bwrap`，受限模式下 `bash` **一律用不了**。

## 五、第一次连接发生了什么

| 阶段 | 做什么 |
|---|---|
| 1. 连接 | 读 SSH 配置，核对主机密钥。密钥没受信过就失败，要先手动 `ssh` 一次 |
| 2. 平台 | 探测系统、架构、有没有 Node |
| 3. Node | 远端版本合适就用；不合适就装一份固定版本 |
| 4. 守护进程 | 放到 `~/.cache/dsh/daemon/`。大版本不同时**不替换也不降级**，直接报不兼容 |
| 5. ripgrep | 没有就装。**失败不影响其他工具**，只是 `glob`、`grep` 用不了 |
| 6. 启动 | 启动前再核对一次守护进程文件的摘要 |

远端下载失败时，会改由本机下载、再通过 SSH 传过去，所以远端不能上外网也有机会成功。

官方早期让守护进程常驻，断线后可以重连。后来发现常驻既不保存状态也不能恢复运行，
**白白多出来一堆 socket 权限和启动锁的问题**，于是改成一条连接一个进程，那些问题全部消失。

### 断线

还没发出去的请求会重连再发一次；**已经发出去的绝不重放**，直接报告"结果未知"。
和 14 篇的 SSH、22 篇的 IM 发送是同一条原则。

### 升级注意

`0.3.0-rc.4` 之后每次 SSH 连接多了 10 秒超时，优先于你 `ssh_config` 里的设置。
慢网络下以前能连的主机，升级后可能连不上，需要调 `connectTimeoutMs`。

## 六、在远端会话里，哪些东西不一样

| 方面 | 表现 |
|---|---|
| MCP 工具 | **全部不可用**：`packages/mcp` 里没有一处声明 `host` |
| 终端、LSP、Office 文档工具、IM 工具、桌面操作 | 不可用 |
| `bash` | 没有流式输出；超时直接杀掉，不会转成后台任务；Windows 远端不支持 |
| 工作树 | 双向互斥：在远端跑时不能建工作树，在工作树里时不能选远端 |
| 界面上的文件树、终端、diff | 看到的是本机的一个**空占位目录** |
| 审批 | 在本机弹出；提权审批会写明是哪台主机、哪个目录 |

所以现阶段它适合"让 agent 在某台 Linux 机器上跑命令、改代码"，还不是一个完整的远程开发环境。

## 七、怎么开

1. 目标 profile 的 `package.json` 里，把 `@deepseek-ai/dsh-client-ui-exec-host` 加进 `dsh.profile.bundles`。
2. `~/.ssh/config` 里每个写明的 `Host` 别名自动变成一台可选主机，这时还不会真的去连。
3. 先用 `ssh <别名>` 手动连一次，把主机密钥存下来。
4. 侧边栏"工作区"旁边点"添加其他机器上的文件夹"。

## 八、插件作者要改什么

1. **给工具写上 `host`。** 与机器无关的工具（查网页、改待办、调外部 API）一定要写 `'independent'`，
   不写的话，用户一切到远端会话，你的工具就会报 `HOST_UNSUPPORTED`。这是改动最小、收益最大的一条。
2. 想真正支持远端：声明 `'bound'`，用 `ctx.execHosts.define()` 定义自包含函数，从 `exec.host` 读目标。
   `packages/fs/fs-exec-host` 是官方的样板。
3. ⚠️ **一定要传 `sandbox`。** 不传等于 `danger-full-access`，类型注释里写着
   （`packages/experimental/exec-host/src/index.ts:136-142`）。
4. 想改当前主机，调 `ctx.workingDirectory.setHost()`，不要自己往日志里追加事件。

## 九、一个值得抄的重构：规则放在拥有事实的那一方

"在工作树里不能选远端"这条规则，最初写在主机策略插件里：它去日志里找工作树插件的记录，按**字符串字面量**匹配记录名。

三个问题接连出现：记录改名不会有任何报错，规则静默失效；离开工作树之后仍然一直拒绝；还漏掉了一个写入方。

后来把规则搬到工作树插件自己身上：切换主机要过 `working-directory/access` 这道门，工作树插件在门口否决
（Note [`2026-12-16-worktree-owns-execution-host-refusal`](../deepseek-harness/.agents/notes/implemented/architecture/2026-12-16-worktree-owns-execution-host-refusal.zh.md)）。

> **判断一条规则该放哪：看它依赖的事实归谁管。**
> A 通过猜 B 的内部记录来执行规则，B 一改，A 就错，而且错得没有声音。

## 十、上游自己的文档漂移（供提 issue 参考）

1. `exec-host/README.zh.md` 仍说"尚无随产品交付的工具使用此能力"，实际 `bash`、文件、搜索工具都已接入。
2. 同一份 README 说受限模式下不能写临时目录，代码里可写根包含 `/tmp`；
   而命令看到的是 `bwrap` 的临时 `/tmp`，文件工具写的是真实 `/tmp`，**两边互相看不见对方的文件**。
3. `exec-host-local` 的默认名和策略插件的本机别名都是 `local`，两个都用默认值时，切换主机会一直报别名冲突。
