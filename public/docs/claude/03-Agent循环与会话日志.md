# Agent 循环与会话日志 —— dsh 的"心脏"

> 本文是 Claude 基于源码阅读的独立解读，非官方文档。对应源码：
> `packages/core/agent-loop/src/agent.ts`（驱动器）、`packages/core/agent-loop/src/inbox.ts`（收件箱）、`packages/core/session/src/types.ts`（事件词汇表）。

## 一句话总结

**dsh 的一切都围绕一条 append-only 的会话日志（Session Log）转**：模型看到的历史是从日志"投影"出来的，UI 是从日志渲染出来的，恢复/分叉/遥测/持久化全部派生自这条日志。驱动 Agent 的循环（`ReactLoopAgent`）只做一件事：把收件箱里的消息变成日志事件，把日志事件变成模型请求，把模型响应变成工具执行，再全部记回日志。

## 核心分层：turn / step / round

| 概念 | 含义 | 源码锚点 |
|---|---|---|
| **step（步）** | 一次模型请求 + 该响应触发的全部工具执行 | `agent.ts` 中 `private async step()` |
| **turn（轮）** | 一次输入排空过程，包含 0 或多个 step；开于首个输入被认领前，闭于"不再欠任何东西"时 | `agent.ts` 中 `private async turn()` |
| **round（回合）** | 外层策略迭代（如 goal round），归属策略而非循环本身 | `packages/goal/` |

一个关键设计：**turn 可以是零 step 的**。如果 `agent/pre-step` 拒绝了消息、或首次认领被改写为空，turn 仍然开闭一次并记录 `turn/start`/`turn/end`——日志必须记下"曾经尝试过"这一事实。

## 驱动器状态机：三相 Phase

`ReactLoopAgent` 内部是一个三态状态机（`agent.ts:38`）：

```ts
type Phase =
  | { kind: 'idle'; lastTurn: number }
  | { kind: 'maintenance'; abort: AbortController; lastTurn: number; wakeRequested: boolean }
  | { kind: 'running'; abort: AbortController; turn: number; step: number; wakeRequested: boolean }
```

- `idle`：无活动。唤醒（`wakeDriver`）从这里开启新 driver。
- `running`：driver 正在跑 `while (await this.turn()) {}`（见 `kick()`）。
- `maintenance`：独占维护窗口（如压缩 compaction 使用），期间到达的唤醒被"闩存"（latch），维护结束后重放。

状态迁移唯一入口是 `setPhase()`，它同时负责对外广播 `agent/status`（running/idle）——**对外只有两态**，maintenance 对外表现为 idle。

## 输入的三种进入方式

`Agent` 接口暴露三个方法，全部收敛到一个 `send(message, target, wakeup)`（`agent.ts:113`）：

| 方法 | target | 是否唤醒 | 语义 |
|---|---|---|---|
| `followup(msg)` | `next-turn` | ✅ | 排队一条用户消息，开启新 turn |
| `steer(msg)` | `next-step` | ✅ | 插入到当前 turn 的下一个 step（转向） |
| `inject(msg)` | `next-step` | ❌ | 注入上下文，**不唤醒**——空闲的 agent 保持空闲，注入内容等下一条唤醒消息到来时一起进入请求 |

这就是插件给模型"塞上下文"的统一通道：文件变更通知、子目录 AGENTS.md、技能内容、定时任务通知，全部走 `agent.inject()`，最终以 `user/message` 事件落日志（`source` 字段区分来源）。

一个细节（`send()` 内注释）：**唤醒消息不能加入已被中止的活动**——若当前 phase 的 abort 信号已触发，target 会被强制改为 `next-turn`，且该分类在插入收件箱**之前**捕获，防止 splice 观察者重入 cancel 导致重分类。

## 一个 turn 的完整旅程

对照 `turn()`（agent.ts:246）与 `step()`（agent.ts:332）源码，事件时序为：

```text
turn/start                          ← session.append，先落日志
  ├─ preStep(target)：
  │    1. inbox.claim(target, turn)         认领收件箱消息
  │    2. systemPrompt.assemble(...)        组装 prompt 分节 + 工具 schema
  │    3. dispatch.waterfall('agent/pre-step', ...)   ← 插件可改写/拒绝
  ├─ 拒绝 → turnEnds = blocked，零 step 关turn
  ├─ step/start
  │    ├─ user/message*                     认领的消息逐条落日志
  │    ├─ buildRequest()                    从 session.deriveMessages() 派生历史
  │    │    └─ agent/request waterfall      插件可改写请求配置
  │    ├─ llm.stream(request)               ← llm/stream waterfall 可包裹
  │    ├─ （流式 chunk 先攒着，保留逐 token 时间）
  │    ├─ agent/request-finish waterfall    每次请求结束都触发，可返回 retry（0.4.0 前叫 request-error，只在失败时触发）
  │    ├─ assistant/message                 完整消息 + usage + 带时间的 stream；被要求重试则落 assistant/attempt
  │    └─ executeToolCalls()                tool/call → 管线 → tool/result（见 04 篇）
  ├─ step/end
  ├─ 无欠账且 next-step 空 → agent/turn-stopping（serial，插件最后的续命机会）
  └─ 还有 next-step 输入 → 认领 → 下一个 step
turn/end { reason }                 ← finally 里必然落日志
```

几个值得学习的工程细节：

1. **max-tokens 是"粘性"的**：一旦某 step 触顶，后续正常完成的 step 不能把 turn 的结局降级（`agent.ts:287-290`）。
2. **每个 turn 结束后换新 AbortController**（`agent.ts:325`），旧控制器上的闩存唤醒自动作废——活着的 driver 自己认领队列。
3. **错误结构化**：任何失败要么保留 `LlmError` 的结构化事实，要么压平成 `{ message: errorChain(error), code: 'UNKNOWN' }`，绝不丢失（`agent.ts:308-314`）。
4. **驱动器边界收容**：`kick()` 里 `catch (_error) {}` ——失败已在 `throwError()` 处通过 `agent/error` 事件上报过，driver 边界只负责收尾不再扩散。

## 会话日志：事件词汇表

`SessionEventMap`（`session/src/types.ts:283`）是**声明合并可扩展**的——插件加新事件类型就是往这个 map 里 merge。核心词汇：

| 事件 | 是否上"表面" | 用途 |
|---|---|---|
| `turn/start` / `turn/end` | 否 | turn 边界；`turn/end` 带结构化 `TurnEndReason` |
| `step/start` / `step/end` | 否 | step 边界 |
| `user/message` | ✅ | 人类输入 / inject 注入 / goal 续跑，`source` 区分 |
| `assistant/attempt` | 否 | 没有进入历史的一次尝试（失败或被重试），同样带 `stream`（0.2.0 起取代 `assistant/chunk`） |
| `assistant/message` | ✅ | 组装后的助手消息 + usage，逐 token 的 chunk 打包在 `data.stream` 里；取消时带 `interrupted: true`（见下文 rc.8 增量） |
| `tool/call` / `tool/result` | result ✅ | 工具调用与唯一模型可见结果；`meta` 承载 UI 卡片回放数据 |
| `todo/write` | 否 | 全量快照，last-write-wins，纯 UI 状态 |
| `request/header` / `request/context` | 否 | 请求头快照（config/system/tools）与路由元数据 |
| `session/end-seed` | 否 | 种子边界标记，区分继承历史与本次生命周期产出 |

### "表面"（Surface）机制 —— 压缩的基石

只有 `user/message`、`assistant/message`、`tool/result` 三种事件能上"有序表面"（ordered surface），即真正投影为模型历史。它们携带 `surfaceOp`：

```ts
type SurfaceOp = 'append' | { op: 'replace'; start: number; end: number }
```

`replace` 就是**压缩（compaction）的实现原语**：一条摘要消息替换表面上 start..end 的节点，被遮蔽的节点 seq 记入 `sourceEventSeqs`。日志本身不删任何东西——**表面变了，历史还在**，回放和审计永远完整。

### 铁律：模型可见 ⟺ 已落日志

任何到达模型请求的内容都必须能从日志重建，运行时不变量（invariant）会断言这一点。所以**给模型加新可见输入 = 加新会话事件类型**，没有旁路。这条铁律换来的能力：
- 无损 resume/fork（0.4.0 起是 `session.readonlyView().fork(childId, { at })`）
- 可重放的快照测试（keyless snapshot：录一次真 API，之后离线回放）
- UI 与模型视角永远一致

### 版本与兼容策略

`SESSION_FORMAT_VERSION = 4`（0.2.0 之前是 0，无兼容承诺；迁移链见 [12 篇](12-会话格式版本化与持久化治理.md)）。事件级兼容用 `ignorable: true` 标记：读者遇到不认识且未标记 ignorable 的事件类型时**必须拒绝重建会话**而不是静默跳过——宁可"过度拒绝"（不便），不可"悄悄读坏"（灾难）。这是一个值得抄的防御性设计。

## 📌 rc.8 增量（rc.5 → rc.8，commit 47f9438 → 141eb6f）

### 取消的流也要"定稿"已送达前缀

rc.5 的问题：用户中途点停止，屏幕上已经渲染出的半截回答只存在于 `assistant/chunk`，没有 `assistant/message` 收口，`deriveMessages()` 会把它排除——下一句"第二点展开讲讲"时模型根本不知道自己说过什么，分支也继承这个缺口。

rc.8 的修复（[官方 Note](../deepseek-harness/.agents/notes/archived/architecture/2026-08-10-cancelled-stream-prefix-finalize.zh.md)）：`ReactLoopAgent.step()` 在消费模型流时捕捉取消，用 `BlockAssembler.interruptedBlocks()` 取出**内容非空白的 text/reasoning 块**（省略工具调用——它们从未派发），追加为带 `interrupted: true`、`surfaceOp: 'append'`、`sourceEventSeqs` = 恰好已记录 chunk 的 `assistant/message`，然后才 `step/end` → aborted `turn/end`。

三个值得记住的细节：
- **用户取消 ≠ 提供方失败**：终局 provider error 仍丢弃已流出前缀——error 轮次的结束不是用户决定，不对称是有意保留的。
- UI 从持久的 `interrupted` 标记渲染 Stopped 标签，回放同样成立（模型可见 ⟺ 已落日志的又一次胜利）。
- 工具执行期取消不受影响：assistant 消息已提交，未派发的调用拿 `ABORTED_BEFORE_DISPATCH` 结果。

### SQLite 持久化：schema 17 物理分片打包

> 🕰️ **历史**：本节和下面"SQLite schema 17 → 20"讲的是 0.2.0 之前那个旧 SQLite 包，已删除。
> 现在的 SQLite 后端是 0.2.3 重写的，存法完全不同，见 [12 篇](12-会话格式版本化与持久化治理.md)。留着是因为演进过程本身值得读。

token 级 `assistant/chunk` 让标量 SQLite 布局一行一事件，105 会话语料膨胀到 709 MB。rc.8 的 schema 17（[官方 Note](../deepseek-harness/.agents/notes/archived/architecture/2026-08-18-sqlite-physical-chunk-row-compression.zh.md)）引入**物理打包行**：

- 一个物理行打包最多 **1024 个连续 chunk 事件 / 1 MiB 原文**，存储标签 `text-chunks` / `reasoning-chunks` / `tool-call-chunks`（这是**存储词汇，不是 SessionEventMap 成员**——逻辑事件流一个字都没变）。
- `data` ≥ 4 KiB 时用 **Zstandard level 3** 压缩（仅在压得更小时保留）；`sourceEventSeqs` 用 varint + ZigZag 差值编码。
- 实测：**体积 -89.4%**（709.57→75.01 MB）、写入快 19.4%、完整读取 p50 快 56%、250 万物理行 → 65,810 行。
- 防御性依旧拉满：`synchronous=FULL` 显式钉死（防 SQLite 构建默认值削弱持久性）；预发布**不做迁移**，旧库直接拒绝；外部 SQL 工具必须用提供方解码器。

**教学价值**：这是"物理表示与逻辑契约分离"的教科书案例——回放、`sourceEventSeqs`、UI 保真、恢复语义全部不变，变的只是磁盘布局。对比被否掉的方案（合并逻辑事件、周期性压缩器、逐 payload 压缩）比结论本身更值得读。

## 📌 0.1.2 增量（rc.8 → 0.1.2-alpha.2）

### SQLite schema 17 → 20：一段值得读的三步曲

版本号跳了三级，而**每一级的故事都不一样**——这段历史本身就是"预发布期如何演进持久格式"的教材：

| 变更 | 版本 | 内容 |
|---|---|---|
| `42dc2a46c2` | 17 → 18 | **删除 `ignorable` 字段**（普查后认为没有第一方生产者） |
| `df76bc695b` | 18 → 19 | 存储优化（下面详述） |
| `2c6ff296af` | 19 → 20 | **Revert**：恢复 `ignorable` |

第三步是本轮最有教育意义的事件：PR #3087 普查了所有生产者、没找到第一方用户，于是把 `ignorable?: true` 从信封里删掉、让所有未知事件变成读必需（schema 18）。**但普查漏掉了一个仓库外的第三方插件**——它会发一个信息性事件，不在仓库生成的 `KNOWN_SESSION_EVENT_TYPES` 里，于是第一方读者开始拒绝已经存好的会话。因为该插件没有别的注册或版本化机制，字段被**跨全部表示层回滚**（种子校验、JSONL、SQLite、API 传输、生成目录、测试夹具）。

所以今天的规则与 rc.8 **逐字节相同**：

```ts
// packages/session/session-persistence/src/coordinator.ts:1145
if (KNOWN_SESSION_EVENT_TYPES.has(event.type) || event.ignorable === true) continue
```

**字段缺失仍然意味着读必需。** 官方给这个字段设了明确的退休条件：只有当替代机制覆盖了生产、持久化、重载**和**传输，并为已携带该标记的会话提供显式切换路径之后，才可以再删。（被否决的两个方案也有价值："把所有仓库外事件当可忽略"——读者无法推断跳过一个未知持久事件是否安全；"把已挂载插件的事件名注册为已知"——名字注册不能证明省略安全，还会让"能否接受"取决于读者当前的组合。）

### 存储优化：阈值消失、字典压缩、64KiB 页

新语料是 **501 个真实会话 / 1615 万逻辑事件 / 20 亿字节**（rc.8 那轮是 105 个会话），每个候选重建 5 次、轮换执行顺序、3 轮完整读+尾读，去掉最高最低取平均。结论：

- **rc.8 的"≥4 KiB 才压"阈值取消了**。现在每个 `events.data` 值都试 level-3 Zstandard + 一份**打包进 schema 的 64 KiB 原始内容字典**，只在更小时保留压缩形式：

  ```ts
  // packages/session/session-persistence-sqlite/src/compression.ts:110
  function encodeData(serialized: string): string | Uint8Array {
    const bytes = Buffer.from(serialized)
    const compressed = zstdCompressSync(bytes, DATA_ZSTD_OPTIONS)
    return compressed.length < bytes.length ? compressed : serialized
  }
  ```

  字典的**字节本身属于 schema**（SHA-256 由测试钉住），换字典必须提版本——延续了"同一 schema 版本的库必须独立于运行时可读"的纪律。
- **JSONL 从 Zstandard level 19 退回标准级别**：level 19 多省 12.1% 体积，但**完整写入 +67.0%、fork +129.8%**，而读取变化 <1%——典型的"省空间省过头"，果断退回。
- **全新数据库 `PRAGMA page_size = 65536`**（在建 schema 之前应用；已有库保持原页大小，因为 SQLite 在分配后忽略该 pragma）。实测 4 KiB → 256.97 MB，64 KiB → 233.18 MB（**−9.26%**），`events` 页内未用字节 30.25 MB → 6.95 MB，且没有测到延迟回归（fork 反而 −14.8%）。
- `sourceEventSeqs` 换新编码（JSONL 存标量+闭区间；SQLite 存"标记 zigzag 差值"或 `(start, count)` varint，取更小者），SQLite 还加了内部整数 `sessions.id`，公开会话 id 只在 `sessions.session_key` 出现一次。

> ⚠️ 我们发现的一处官方**归因**漂移：2026-08-25 那篇 Note 把这批成果写成 schema 20（"字典字节属于 schema 20"），但 git 显示被测的工作落在 **19**，20 来自不相关的 `ignorable` 回滚。包 README（`session-persistence-sqlite/README.md:36`）说得精确，Note 不精确——只读 Note 的人会把页大小/字典结论归给 20。

### 会话投影升级为"强制接缝"

rc.8 时宿主 reader 可以容忍 `sessionProjections` 注册表或某个键缺失并用默认值兜底——于是"宿主行为依赖投影状态"的插件可能在状态静默缺席的情况下激活。0.1.2 把它变成**强制**：宿主 reader 要么在插件 `inject` 里声明 `sessionProjections`，要么显式解析注册表+键，并在**首次依赖访问时抛错**，永不默认。

配套一个**类型表分裂**：
- `SessionProjectionStateMap`（当时新增，后来已删）—— 宿主 fold 状态
- `SessionProjectionMap`（沿用旧名与语义）—— **唯一**客户端可见的全值表

于是：每个 `ProjectionDefinition` 必须提供 `stateSchema`（缓存行必须先校验才能给 fold 播种）；客户端可见的单元额外提供 `wire.viewSchema` + `wire.view`，宿主专属单元**整个省掉 `wire`**；`snapshot()` 只枚举有 `wire` 的定义——**宿主专属状态即使漏标受众也不可能漏进 API 载荷**（结构性保证优于纪律性保证）。`persist` 退出开关被移除：每个单元的状态都做检查点。

**投影缓存改为每会话一个文件**（当时域规格版本 3 → 4，0.4.0 已是 7，`layout: 'per-record'`）。原来是一个全局 `session_projcache.json` 持有 sessions 表，于是每次节流检查点都要**重写所有会话的行**（写放大随会话数增长），一个文件损坏就废掉整个缓存。现在一个会话一份版本化文档，**爆炸半径是一条记录**（损坏或版本过期读作"无此记录"）。另一个大改进：读写共享同一份一致状态——`cachedSnapshot(meta)`（0.4.0 改名 `getProjectionsFromCache`）是**同步零 I/O** 的内存表查找，写入排在域的单写链上（先持久后内存），rc.8 那个"落后于节流写入的直读磁盘"路径消失了。

### 新增：会话日志增量上传（默认关闭）

新包 `session/session-log-deepseek`：把规范会话日志**增量上传**到官方 DeepSeek LLM API，默认 `enabled: false`（出厂 profile 挂载它，但要靠 overlay 打开）。三个设计点值得学：

1. **模型不可见**：它是请求的模型输入字段的**兄弟**，绝不插进 `messages`/系统提示/工具 schema——**零模型输入 token、不改 KV 缓存前缀**。
2. **水位按精确会话身份折叠**（所以 fork 会忽略继承来的父水位），每次发"水位之后的连续后缀"。
3. **at-least-once 且方向明确**：适配器在 HTTP 2xx 之后、消费 SSE 体**之前**调 `accept()`；传输或非 2xx 失败不追加记录，于是不确定区间会重发——**不确定产生重复，永不产生跳号**。

## 与上层的关系

- **UI/SDK 消费 `session/event`**（可回放的事实流），**live 协调走 `agent/*`**（inbox/status/pre-step/request/turn-stopping）——两个域职责分明。
- 子代理（subagent）、goal 续跑都不改这个循环——它们要么造新 agent，要么通过 `followup()`/事件监听在外面"包"一层。**"新行为 = 挂插件，永不改循环"** 是整个仓库的第一架构纪律。


## 📌 0.2.0 增量（0.1.2-alpha.2 → 0.2.0-rc.2，`0a53fb5` → `639ed01`）

本篇讲的 append-only 日志、"模型可见 ⟺ 已记录"、SurfaceOp、`deriveMessages()` 等机制**仍然成立**。
但**格式本身从 v0 走到了 v4**。完整机制见新增的
[12 会话格式版本化与持久化治理](12-会话格式版本化与持久化治理.md)，这里只列必须改的事实。

### 被推翻的事实（原地更正）

| 旧表述（0.1.2） | 0.2.0 事实 | 依据 |
|---|---|---|
| `SESSION_FORMAT_VERSION = 0`，"无兼容承诺" | **= 4**，四条相邻迁移边已交付 | `packages/core/session/src/types.ts:89` |
| 落盘 `session.jsonl.zstd` | **`session.v4.jsonl.zstd`**；无 `.vN` 后缀专指 generation 0 | `session-format/src/filename.ts:14-18` |
| 存储行是**打包 chunk rows**，字段 `seq0`/`time0` | **顶层打包行不存在了**；`seq0` 只活在冻结的 v0 解码器里 | `session-format-v1-to-v2/src/codec.ts:21-22` |
| 成员数组 `texts`/`args`、间隔数组 `dt` 在行上 | **字段名保留**，搬进 `assistant/message.data.stream[]` | `packages/llm/llm/src/assistant-stream.ts:20-47` |
| 有 jsonl 和 sqlite 两种持久化 | 当时**只剩 JSONL**；0.2.3 起 SQLite 又作为可选后端回归，默认仍是 JSONL | `simplification/2026-08-30-jsonl-only-session-persistence` |
| 会话投影缓存独立于格式版本 | cache 行现在把 fold **绑定到会话头的格式版本** | 架构 Note |

### 当前物理行形态

```ts
// packages/session/session-format-v1-to-v2/src/codec.ts:21-22
const EVENT_REQUIRED = ['type', 'seq', 'time', 'data'] as const
const EVENT_OPTIONAL = ['ignorable', 'sourceEventSeqs', 'surfaceOp'] as const
```

这个 codec 被 v2→v3 再导出、v3→v4 导入，**就是今天的编码器**。

### 事件词表：51 → 59（0.4.0 时是 66）

**新增 11 个**：`assistant/attempt`、`deliverables/presented`、`developer/message`、
`feedback/message-delete`、`feedback/message-put`、`image/offload`、`subagent/catalog`、
`system/message`、`tool/ptc-dispatch`、`tool/ptc-dispatch-start`、`workspace/changes`

**删除 3 个**：`assistant/chunk`、`tool/code-dispatch`、`tool/code-dispatch-start`

对应关系值得记：`assistant/chunk` 删除 + `assistant/attempt` 新增 = **v1→v2 的折叠**；
`tool/code-dispatch*` → `tool/ptc-dispatch*` = **v2→v3 的 PTC 词表更名**（见 [04](04-工具系统与执行管线.md)）；
`system/message` = **v2→v3 系统提示词提升为消息**；`subagent/catalog` = **v3→v4 父目录补全**。

### 新增投影单元：`session-turn-outline`

在会话投影注册表上注册 `turnOutline` 键，提供**涵盖完整会话**的轮次大纲——
让客户端能导航**尚未加载**的轮次，并从"载入所选轮次所需的精确事件序号"向后分页。

两处讲究：**锚定 `turn/start` 而非提示词 `user/message`**（它的 seq 就是跳转的载入目标）；
提示词**只**从带人类 `user` 来源的消息填充，**注入的上下文与工具结果绝不进入导航**。

## 📌 0.4.0 增量（0.2.3-alpha.2 → 0.4.0-alpha.1，`4b399c3` → `e018ed8`）

turn / step 的状态机、"模型可见 ⟺ 已落日志"、表面机制都**没有变**。变的是循环对外的一个扩展点，以及会话由谁持有。

### 一、`agent/request-error` 改名 `agent/request-finish`，而且每次都触发

以前只有请求**失败**才派发，插件在这里决定要不要重试。现在每次模型请求结束都派发，**成功也算**。

```ts
ctx.on('agent/request-finish', async (event, next) => {
  if (event.reason.kind !== 'error' && event.reason.kind !== 'aborted') return next()
  // 到这里才是以前 request-error 的语义
  return next()
})
```

（上面是示意写法，字段以 `packages/core/agent/src/runtime-types.ts` 的类型为准。）

⚠️ 两个坑：

1. **旧监听器不会报错，只是再也不被调用。** 自定义重试策略会悄悄失效。
2. 改名后忘了判断 `reason.kind`、无条件返回重试，会把**成功的请求无限重发**，每次都计费。

为什么要连成功也通知？回复被截断（`max-tokens`）在协议上属于"成功"，但压缩插件需要在这时介入。
官方考虑过新旧两个事件并存，否决理由是：动作完全一样，载荷只差一个字段，插件却要注册两遍。

顺序也变了：成功的 `assistant/message` 在这个事件**返回之后**才落日志；
如果监听器要求重试，这次的内容会落成 `assistant/attempt`。

### 二、会话数据独立成一层

`sessions.fork()`、`Session.create()` 这些方法没了，日志和写句柄搬进新服务 `ctx.sessionData`。
完整的拆解见 [12 篇](12-会话格式版本化与持久化治理.md) 的 0.4.0 增量，这里只记对照：

| 本篇前面写的 | 现在 |
|---|---|
| `sessions.fork(source, boundary?)` | `session.readonlyView().fork(childId, { at })`，`at` 必填 |
| `cachedSnapshot(meta)` | `ctx.sessionProjections.getProjectionsFromCache(header, keys?)`，仍是同步、零读盘 |
| 折叠由投影注册表做 | 归 `ctx.sessionData`，插件注册的入口不变 |

### 三、阻塞式提问有了期限

电脑操作审批这类**会卡住整轮**的问题，现在有独立的倒计时，由 Host 判断是否到期。
到期后迟到的回答一律拒绝，超时也不算"用户拒绝"。用户可以在界面上取消倒计时，对所有标签页生效。

让浏览器来计时的方案被否决了：标签页休眠，请求就永远不会结束。

### 四、压缩的默认形态变了

以前压缩后，最近几条消息**原样留在**摘要后面。现在默认把全部历史换成一份摘要，
最近的消息以**引文**形式写进摘要末尾的 `<recent-messages>` 里，长参数和长结果会截掉中段。

- 想要旧行为：`compaction-basic` 设 `retainTail: true`
- `compactionRetries` 这个配置项被删，**留着会让插件加载失败**
- 生成摘要前会先估算放不放得下，放不下就先裁工具结果、再丢最旧的消息
