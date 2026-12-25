# Cordis 内核机制 —— "一切皆插件"的地基

> 本文是 Claude 基于源码阅读的独立解读，非官方文档。对应源码：
> `vendor/cordis/src/`（context/reflect/fiber/registry/events/service）、`vendor/loader/`、`vendor/include/`、`vendor/hmr/`、`vendor/schemastery/`。
> 注意 vendor 是**钉版本的源码拷贝**（基于 cordis@4.0.0-rc.7），本地修改清单在 `vendor/README.md`。

## 五个核心概念（源码视角）

### 1. Context：原型派生的服务仓库

`new Context()`（`vendor/cordis/src/context.ts`）创建根上下文：本体套一层 `Proxy`（`ReflectService.handler`），按序装入四个内建服务 `fiber`、`reflect`、`registry`、`events`（外加 logger）。

Context **从不被修改，只被派生**（原型链）：
- `extend(meta)` → `Object.create(...)` + 自有属性
- `isolate(name)` → 子上下文遮蔽 `[symbols.isolate]` 映射（`name → symbol`）——**领域隔离**的机制
- `intercept(name, config)` → 遮蔽拦截配置

访问 `ctx.tools` 这类属性时走 Proxy get 陷阱 → `internal/get` waterfall → 沿 **fiber 链**向上找 `fiber.store[prop]`。找不到时报错分两种：`cannot get property "x" without inject`（没声明注入）与 `... in inactive context`（声明了但服务未激活）——**新手最常见的两个报错，根因都在这里**。

### 2. Service 与 provide/mixin

- `reflect.provide(name, value)` 在根 isolate 映射里分配 `Symbol(name)`，重复注册直接报错；**它本身是个 effect**，随 fiber 卸载而反注册并 `notify` 所有依赖方。
- `reflect.mixin(source, keys)` 解释了一个"魔法"：`ctx.on`/`ctx.emit`/`ctx.plugin`/`ctx.effect` 其实都是 mixin 出来的转发访问器：

```ts
// vendor/cordis/src/reflect.ts:219
this.mixin('reflect', ['get', 'set', 'provide', 'accessor', 'mixin'])
this.mixin('fiber', ['runtime', 'effect'])
this.mixin('registry', ['inject', 'plugin'])
this.mixin('events', ['on', 'once', 'parallel', 'emit', 'serial', 'bail', 'waterfall'])
```

- `Service` 子类在构造时 `ctx.reflect.provide(name, this)` 自动占坑；带 `[Service.invoke]` 的服务实例**可直接调用**（`ctx.logger('name')` 就是这么来的）。

### 3. Fiber：纪元驱动的生命周期

每次 `ctx.plugin()` 产生一个 Fiber（旧名 EffectScope），状态机：`PENDING → LOADING → ACTIVE → UNLOADING → DISPOSED`（+ `FAILED`）。

最精妙的设计是**纪元（epoch）驱动激活**（`fiber.ts` `_refresh()`）：把所有被注入服务的提供者 fiber uid 拼成纪元字符串，任何一个依赖的提供者换人/消失，纪元变化 → 自动调度 reload/unload。**"提供者被替换"和"提供者消失"是同一个机制**——这就是热替换 provider 后所有消费者自动重载的原理。

插件的三种形态由 `RegistryService.resolve()` 统一：函数、`{ apply(ctx, config) }` 对象、`Service` 子类构造器。`inject` 声明可以是数组或对象（可带 required/optional）。

### 4. Effect：可逆效果

`ctx.effect(execute, label)` 接受：disposer、Promise<disposer>、同步/异步生成器（每 yield 一个 disposer 就登记一个）。析构逆序执行。

两个本地加固值得注意（`vendor/README.md` 条目 6）：
- wrapper 在 `execute()` **运行前**就压入 `_disposables`——setup 内部重入 unload 也能等到它
- fiber 处于 UNLOADING/已销毁时 `effect()` 抛 `INACTIVE_EFFECT`

`ctx.on()` 本身就是 effect（`events.ts:254`），`ctx.plugin()` 也是——所以**整个插件树是一棵 effect 树**，任何子树可以干净卸载。这是 HMR 能"暴力但正确"的根本原因。

### 5. 事件派发四模式

全部实现在 `vendor/cordis/src/events.ts`。`_resolve()` 统一前端：剥出可选 `thisArg`（scope 过滤靠它）、按 `[Context.filter]` 过滤监听器，返回这一刻的监听器快照。快照里已经被注销的监听器，轮到时会跳过（0.4.0 起）。

| 模式 | 实现 | 语义 |
|---|---|---|
| `emit` | 同步逐个调用，不 await，不取返回值；个别监听器抛错不影响其余的，最后汇总成 `AggregateError` 抛出（0.4.0 起） | 纯广播 |
| `parallel` | `Promise.allSettled` + 聚合重抛 | 并发扇出 |
| `serial` | 顺序 await，遇非空返回值即"保释"返回 | 按序决策 |
| `waterfall` | 见下 | 环绕中间件 |

waterfall 的链式实现非常紧凑，值得一读：

```ts
// vendor/cordis/src/events.ts
waterfall(...args: any[]) {           // :299，中文注释是我加的
  const [thisArg, hooks] = this._resolve('waterfall', args)
  const inner = args.pop()          // 调用方传入的"默认行为"是最内层
  let index = 0
  const dispatch = () => {
    while (hooks[index]?.removed) index++   // 中途被注销的跳过
    const hook = hooks[index++]             // 从最外层开始消费
    if (!hook) return inner()
    let called = false
    const next = () => {
      if (called) throw new Error('next() called multiple times')
      called = true
      return dispatch()
    }
    return Reflect.apply(hook.callback, thisArg, [...args, next])
  }
  return dispatch()
}
```

**每个监听器拿到自己的 `next`，且只能调一次**：监听器调 `next()` 委托下游，不调则短路（连默认行为一起被否决）。这就是 dsh 全部策略点（`agent/pre-step`、`tools/pre-execute`、`llm/stream`…）的底层机制，也解释了仓库铁律"**waterfall 监听器必须调 next() 才能委托**"。

## Loader：cordis.yml 如何变成插件树

`vendor/loader` + `vendor/include`。整个引导只有 15 行（`vendor/cordis/bin.js`）：根 Context → 挂 Loader → 挂一个 include 指向 `cordis.yml`。

关键机制：

- **Entry 行**：`{ id, name, config?, group?, disabled?, inject?, isolate?, intercept? }`。省略 `id` 会得到随机 8 位 hex——于是每次改配置看起来都是"删了重加"，**所以务必写 id**。
- **`!!js` 表达式**：YAML 自定义标签构造 `{ __jsExpr }` 节点，求值是简单粗暴的 `new Function('ctx', 'expr', 'with (ctx) { return eval(expr) }')`。插值是**懒惰、按行**的：钩在 `internal/config` waterfall 上，等该行声明的注入激活后才求值，且跳过 Group/Include 这类"树载体"（它们的 config 是别的行）。`disabled` 是唯一被插值的元数据字段，在每次挂载决策时求值。
- **`cordis:group`**：config 就是子行数组，整棵子树作为一个单元挂卸；`isolate: { planMode: true }` 给子树一个私有服务领域——agent preset 靠它防止服务泄漏进根领域。
- **写回**：运行时改配置会 `simplify`（剥离等于默认值的字段）后写回 yml 文件（tmp + rename 原子写）。`Include.write()` 在 preset 场景被覆写为 no-op——**Loader 永远不能把运行时状态写回出厂组合**。

## HMR：暴力但正确

`vendor/hmr` 的哲学：**从不修补活对象**。文件变了 → 清 ESM/CJS 双缓存 → 重新 import → `registry.delete(plugin)`（所有 fiber 销毁、所有 effect 逆序回卷）→ 用**原始 config**（`!!js` 重新求值）在原父上下文重挂。失败则整体回滚（恢复缓存、重挂旧插件）。

正确性完全押在 effect 契约上——这也是为什么仓库纪律要求"每个注册必须有 disposer"。

## Schemastery：Config 校验 + 表单元数据

Schema 是**可调用函数对象**：`schema(data)` 即校验。与 cordis 的桥是 Standard Schema 适配器（cordis 只依赖 `@standard-schema/spec`，不依赖 schemastery 本体）。

对插件作者的意义：
- `z.object({...})` 声明的 Config 在 fiber reload 时自动校验，失败 → fiber FAILED → loader 报 `failed to apply loader entry <id>`——**配置错误在加载时炸响**（fail loud），呼应仓库纪律。
- `.default()` 提供默认值；`simplify` 让写回文件只留用户改过的字段。
- `.description()/.role()/.hidden()` 等链式元数据直接驱动 Web 控制台的**配置表单渲染**——schema 即 UI。

```ts
// vendor/hmr/src/index.ts:560 真实示例
export const Config: z<Config> = z.object({
  base: z.string(),
  root: z.array(String).role('table').default(['.']),
  debounce: z.natural().role('ms').default(100),
})
```

## 对 dsh 的意义：为什么这套地基撑得起"大平台"

1. **服务名即接口**：`ctx.tools`/`ctx.llm`/`ctx.fs` 这些 key 是稳定 API，实现随便换（epoch 机制自动波及消费者）。
2. **配置即组合**：整个产品形态（web/headless/自定义）就是 yml 行的堆叠与补丁，见 01 篇的 profile/bundle 分层。
3. **effect 树保证可卸载**：任何插件、任何子树都能干净拔掉——运行时自我修改（`tool-cordis`：agent 检视/挂载自己的插件）因此是安全的。
4. **isolate 领域**：同一服务可以在子树里有私有实现——per-session 的 agent preset 组合靠它成立。


## 📌 0.2.0 增量（0.1.2-alpha.2 → 0.2.0-rc.2，`0a53fb5` → `639ed01`）

**结论先行（只对这个区间成立，0.4.0 已改，见文末）：本篇不需要重写。** 内核五个核心文件在整个区间**字节级未变**——
`context.ts` / `service.ts` / `registry.ts` / `reflect.ts` / `utils.ts` 的 blob hash 完全一致。
Context 代理、Service 基类与定义方式、Registry/Inject、`ctx.effect()` 的宿主 Fiber 逻辑全部零改动。
官方自己的 `docs/cordis-primer.md` 在这个区间也是**零 diff**。

`fiber.ts` / `events.ts` 有改动，涉及两处订正 + 一个新增机制。

### 订正 1：`internal/update` waterfall 变成纯同步

```ts
// vendor/cordis/src/events.ts:342-343
  /** Waterfall: a fiber config update is being applied; skip next() to veto. */
  'internal/update'(this: Fiber, config: any, noSave: boolean, next: () => void): void
```

0.1.2 时签名是 `next: () => void | Promise<void>): void | Promise<void>`。
这是内核里**唯一的破坏性签名变更**。

### 订正 2：`Fiber.update()` 不再返回 waterfall 结果

```ts
// vendor/cordis/src/fiber.ts:747-752
    config = this._resolveConfig(config)
    this.context.waterfall(this, 'internal/update', config, noSave, () => {
      this.config = config
      this._error = undefined
      return this.restart()
    })
```

0.1.2 是 `return this.context.waterfall(...)`。**含义：调用方不能再 await 一次 update 的重启完成。**

### 新增：Volatile 配置引用（旁路，不替换任何既有机制）

```ts
// vendor/cosmokit/src/volatile.ts:5-13
export type VolatileSnapshot<T> = T extends object ? { readonly [K in keyof T]: VolatileSnapshot<T[K]> } : T

/** A stable reference; keep the reference, or capture its value for one operation only. */
export interface Volatile<T> {
  get(): VolatileSnapshot<T>
}
```

schema 可以返回 `Volatile<T>`；Loader 对**只涉及 volatile 字段的配置变更**直接写进运行中的引用、
**不重启 fiber**，并通过新事件 `loader/volatile-update` 通知宿主 fiber。
而**直接调 `fiber.update()` 仍走原有 update waterfall + 默认重启**。

这条对插件作者很实际：**"改了不该重挂"的配置字段打 `.volatile()`**，
否则用户每改一次配置你的服务就被 dispose 重建一次。详见 [15 插件生命周期](15-插件生命周期与可观测性.md)。

### 顺带：一个 `ctx.effect` disposer 的闭包反面教材

```ts
// vendor/cordis/src/logger.ts:232-237
  exporter(exporter: Exporter) {
    return this.ctx.effect(() => {
      const id = ++this._snExporter
      this.exporters.set(id, exporter)
      return () => this.exporters.delete(id)
    }, 'ctx.logger.exporter()')
  }
```

旧版 disposer 里读的是**当时最新的** `_snExporter`，注册第二个 exporter 后再 dispose 第一个**会删错人**。

**规则：`ctx.effect` 的 disposer 必须闭包捕获自己的 handle，不能读共享的可变状态。**

## 📌 0.4.0 增量（0.2.3-alpha.2 → 0.4.0-alpha.1，`4b399c3` → `e018ed8`）

**内核这次真的改了。** 前几轮我们反复写"内核核心文件字节级未变"，到这一轮为止。
`context.ts` / `events.ts` / `reflect.ts` / `registry.ts` / `service.ts` / `utils.ts` 六个文件都有改动，
其中 `events.ts` 是重写级的。上面第 5 节的派发表和 `waterfall()` 源码已按新版改过。

但 vendored 的 Cordis **没有整体升版**：版本仍标 `4.0.0-rc.12`，dsh 是把上游后来合并的几个 PR 单独摘进来。
每一次摘取都在 [`vendor/README.md`](../deepseek-harness/vendor/README.md) 里有编号：
`U` 开头是从上游导入的改动，`P` 开头是 dsh 自己的补丁。

⚠️ **分清两个"0.4.0-alpha.1"。** 我们分析的提交 `e018ed8` 比发布提交晚一天、273 个 commit，根版本号没变。
下面第一、二、五节在发布版里已经有；**第三、四节（冒号键名、监听选项只认对象）是发布之后才合入的**。

### 一、`emit()` 不再让一个坏监听器拖垮后面的

```ts
// vendor/cordis/src/events.ts:242-258
  emit(...args: any[]) {
    const [thisArg, hooks, name] = this._resolve('emit', args)
    const errors: any[] = []
    for (const hook of hooks) {
      if (hook.removed) continue
      try {
        const result = Reflect.apply(hook.callback, thisArg, args)
        if (isObject(result)) {
          Promise.resolve(result).catch((error) => hook.ctx.logger.error(error))
        }
      } catch (error) {
        errors.push(error)
      }
    }
    aggregate(name, errors)
  }
```

| 情况 | 以前 | 现在 |
|---|---|---|
| 第一个监听器同步抛错 | 错误立刻逃逸，**后面的监听器都不执行** | 全部执行完，最后抛一个 `AggregateError`，`.errors` 按顺序装着每个错误 |
| 监听器返回的 promise 被拒绝 | 没人接，变成进程级 `unhandledRejection` | 记到**那个监听器自己的** logger，`emit()` 不抛 |

**对插件作者**：如果你写过 `try { ctx.emit(...) } catch (e) { if (e instanceof MyError) … }`，
这段现在永远匹配不到，要改成读 `error.errors`。
想要"第一个失败就停"，得自己按顺序调用，`emit()` 不再提供这个副作用。

### 二、派发途中被注销的监听器，不会再被调用

以前每次派发先拍一份回调快照，中途注销只对**下一次**派发生效——
于是 A 监听器里 dispose 了 B，B 这一轮还是会跑，而它依赖的资源可能已经没了。

现在快照里存的是 hook 对象，注销时打上 `removed` 标记，轮到它时跳过。五种派发模式全部遵守。
派发途中**新增**的监听器仍然等下一次。

这是个很干净的修法：快照保证"遍历过程中数组不变"，标记保证"已经注销的不再执行"，
两个需求分开满足，不用在遍历时改数组。

### 三、关联服务的键名从 `.` 换成 `:`

| 以前 | 现在 | 属性访问（不变） |
|---|---|---|
| `inject: ['remote.session']` | `inject: ['remote:session']` | `ctx.remote.session` |
| `connection.authentication` | `connection:authentication` | `ctx.connection.authentication` |
| `uiSession.sessionStatus` | `uiSession:sessionStatus` | `ctx.uiSession.sessionStatus` |

原来同一个 `.` 有两个意思：JS 的属性访问，和"这是某服务下面的子服务"。换成 `:` 以后键名和访问路径不会再混。

旧写法暂时还能用——补丁 **P19** 在内核里做了规范化：

```ts
// vendor/cordis/src/utils.ts:310-312
export function normalizeServiceName(name: string): string {
  return name.includes('.') ? name.replaceAll('.', ':') : name
}
```

⚠️ 这层兼容**没有任何运行时告警**，而且官方写明会在后续破坏性窗口移除。
也就是说你的插件会一直好好的，直到某次升级突然失效。

**但先别急着改。** 已发布的 `0.4.0-alpha.1` 还不认识冒号，写成 `remote:session` 会一直等一个不存在的服务。
点号写法两边都能跑，所以正确的时机是：等你支持的最低版本高于 `0.4.0-alpha.1` 时再统一换。

### 四、`ctx.on()` 的第三个参数只认对象

```diff
- ctx.on('session/event', listener, true)
+ ctx.on('session/event', listener, { prepend: true })
```

布尔简写被删了，而且**运行时不报错**：传 `true` 的监听器会按普通顺序注册，不再插到最前面。
对象写法新旧版本都支持，**这一条可以现在就改**。
TypeScript 项目编译会拦下来，纯 JS 插件只会表现为"顺序不对"，很难查。

### 五、访问出错时才生成堆栈

以前每次 `ctx.foo` 都先 `new Error()` 备着，万一访问失败好带上调用栈。
捕获堆栈很贵，而绝大多数访问都成功。现在先造一个**没有堆栈的占位对象**，真失败了才换成原生 `Error`：

```ts
// vendor/cordis/src/reflect.ts（节选）
// An access creates this placeholder before its outcome is known, since capturing a stack is costly.
function createAccessError(message: string): Error {
  const error = Object.create(Error.prototype)
  error.message = message
  return error
}
```

**可以抄的地方**：诊断信息的成本应该由失败的那次付，不该由每一次成功的调用付。

> 参考：升级指南 [`cordis-emit-error-isolation`](../deepseek-harness/docs/upgrade-guide/v0.2.3-alpha.3/cordis-emit-error-isolation/guide.zh.md)、
> [`cordis-listener-removal-snapshot`](../deepseek-harness/docs/upgrade-guide/v0.2.3-alpha.3/cordis-listener-removal-snapshot/guide.zh.md)、
> [`cordis-associate-colon`](../deepseek-harness/docs/upgrade-guide/v0.4.0-alpha.1/cordis-associate-colon/guide.zh.md)、
> [`cordis-event-options`](../deepseek-harness/docs/upgrade-guide/v0.4.0-alpha.1/cordis-event-options/guide.zh.md)。
