// DeepSeek Harness (dsh) 知识库数据集 —— 由 Claude 深度源码分析后人工整编。
// 文件数由 gen-inventory.mjs 的清单自动统计（FILE_MAP），不手填。
// doc 路径相对 public/docs/（claude/ = Claude 解读文档；official/ = 官方文档）。

export const LAYERS = [
  { id: 'entry',     side: '宿主（Node 进程）', name: '入口与组合',       color: '#f59e0b', order: 1 },
  { id: 'kernel',    side: '宿主（Node 进程）', name: 'Cordis 内核',      color: '#f43f5e', order: 2 },
  { id: 'core',      side: '宿主（Node 进程）', name: '核心脊柱',         color: '#ef4444', order: 3 },
  { id: 'model',     side: '宿主（Node 进程）', name: '模型域',           color: '#fb923c', order: 4 },
  { id: 'exec',      side: '宿主（Node 进程）', name: '执行世界',         color: '#8b5cf6', order: 5 },
  { id: 'feature',   side: '宿主（Node 进程）', name: '高阶能力',         color: '#ec4899', order: 6 },
  { id: 'data',      side: '宿主（Node 进程）', name: '会话与数据',       color: '#06b6d4', order: 7 },
  { id: 'protocol',  side: '宿主（Node 进程）', name: '宿主服务与外部协议', color: '#10b981', order: 8 },
  { id: 'support',   side: '宿主（Node 进程）', name: '支撑与质量',       color: '#64748b', order: 9 },
  { id: 'fe-kernel', side: '浏览器（Web 客户端）', name: '浏览器内核',    color: '#3b82f6', order: 10 },
  { id: 'fe-ui',     side: '浏览器（Web 客户端）', name: 'UI 插件族',     color: '#38bdf8', order: 11 },
];

export const MODULES = [
  { id: 'cli-boot', side: '宿主（Node 进程）', layer: 'entry', name: 'cli + boot', title: 'dsh 命令行入口与启动流水线',
    doc: 'claude/01-架构总览与启动组合.md',
    oneLiner: '从 `dsh web` 一条命令到插件树：分层 .env → 叠补丁 → boot 挂 Loader → 启动巡检 → 用户补丁热监听。巡检只对必需条目 fail-loud（0.4.0 是 11 个，新增凭据库），其余失败只告警。',
    keyClasses: ['runProfile()', 'createRuntimeResolution()', 'boot()', 'auditStartupEntries()', 'PROFILE_TEMPLATES'],
    patterns: ['组合根', '分层配置补丁'], deps: ['bundles', 'cordis-vendor'],
    tags: ['entrypoint', 'profile', 'patch-layers'],
    risks: ['补丁替换的是目标行的整个 config，不做深合并——每个值只能住一层', '每次启动会把 profile 的 cordis.yml 重写为空列表根，别把配置写在那里'] },

  { id: 'bundles', side: '宿主（Node 进程）', layer: 'entry', name: 'bundle + preset', title: '发行组合层与 per-session 预设',
    doc: 'claude/01-架构总览与启动组合.md',
    oneLiner: '一个 profile 就是一串 bundle 补丁层。预设按会话组合 agent 面插件树，共五个：standard / chat / ptc / minimal / cordis。0.4.0：bundle 插入的行加载 bundle 自己选的那份包，第三方插件平铺的旧副本不再能顶替内置包。',
    keyClasses: ['cordis.patch.yml', 'dsh.profile.bundles', 'OPTIONAL_BUNDLES(18)', 'CONNECTOR_BUNDLES(7)', 'agent-preset-registry'],
    patterns: ['分层配置补丁', '领域隔离（isolate）'], deps: ['cordis-vendor'],
    tags: ['bundle', 'preset', 'composition'],
    risks: ['preset 组合审计：服务发布进根领域会被拒绝，必须包 isolate group', 'web-app 层 disable 掉 base 的约 25 个 agent 面行——工具改由 preset 挂载，排查"工具去哪了"先看这里'] },

  { id: 'cordis-vendor', side: '宿主（Node 进程）', layer: 'kernel', name: 'vendor (Cordis)', title: 'Cordis 框架源码拷贝（内核）',
    doc: 'claude/02-Cordis内核机制.md',
    oneLiner: '插件/服务/事件/效果四位一体：Context 原型派生、Fiber 纪元驱动生命周期、五种事件派发、effect 树支撑 HMR 与干净卸载。0.4.0 内核第一次有实质改动：emit 隔离监听器错误、派发途中注销的监听器会跳过、访问错误延后生成堆栈。',
    keyClasses: ['Context', 'Service', 'Fiber', 'EventsService.waterfall', 'ReflectService', 'Loader', 'Include', 'Hmr', 'Schema(schemastery)'],
    patterns: ['微内核', 'Waterfall 中间件', '效果/析构器（RAII）', '纪元驱动重载'], deps: [],
    tags: ['framework', 'vendored', 'plugin-system'],
    risks: ['vendor 是钉版本拷贝（cordis@4.0.0-rc.12 + 单独摘入的上游 PR，清单在 vendor/README.md），别当 npm 依赖升级', 'cordis.yml 行省略 id 会得随机 id，每次改配置都像删了重加——务必写 id', 'emit() 抛的是 AggregateError，按错误类型 catch 的旧代码要改读 error.errors', '主线已把关联服务键名从 . 换成 :（remote:session），但 0.4.0-alpha.1 发布版还不认识冒号，先别改'] },

  { id: 'core-spine', side: '宿主（Node 进程）', layer: 'core', name: 'core', title: '核心脊柱：会话日志·Agent 循环·工具·提示词',
    doc: 'claude/03-Agent循环与会话日志.md',
    oneLiner: 'append-only SessionEvent 日志是唯一事实源；ReactLoopAgent 驱动 turn/step；工具服务管注册与守卫管线；systemPrompt 组装分节与工具 schema。0.4.0：工具执行器改成根注册表（native / ptc 二选一），会话数据拆到独立的一层。',
    keyClasses: ['ReactLoopAgent', 'Session', 'SessionEventMap', 'Inbox', 'ToolsService', 'ToolRegistry', 'setRoot()', 'defineTool', 'SystemPromptService', 'createScope'],
    patterns: ['事件溯源', 'Waterfall 中间件', '单调守卫', '声明合并扩展'], deps: ['llm', 'cordis-vendor', 'session-data'],
    tags: ['agent-loop', 'session-log', 'tools', 'scope'],
    risks: ['铁律：模型可见 ⟺ 已落日志——新模型可见输入必须新增会话事件', 'agent/request-error 已改名 agent/request-finish，旧监听器静默失效；新事件成功也触发，无条件返回 retry 会无限重发', '改 agent-loop 本身需同步更新 docs/architecture.md；新行为一律挂扩展点'] },

  { id: 'llm', side: '宿主（Node 进程）', layer: 'model', name: 'llm', title: '模型接缝与适配器',
    doc: 'official/subsystems/llm-streaming.zh.md',
    oneLiner: '供应商中立的消息/流词汇 + 适配器注册表：llm-deepseek、llm-pi-ai、llm-replay（测试回放）；一切结局收敛为终结 finish chunk。rc.8：deepseek 直连视觉输入（按精确模型 inputModalities 门控）、reasoning_content 每推理轮回传、ReplayEnvelope 对齐修复、pi-ai 兼容字段漂移门（30 字段逐一 offer/withhold）。',
    keyClasses: ['LlmRuntime', 'LlmAdapter', 'BlockAssembler', 'ReplayEnvelope', 'StreamChunk', 'prepareCall()', 'ctx.auxiliaryModel'],
    patterns: ['适配器', '能力接缝三角色'], deps: ['cordis-vendor'],
    tags: ['llm', 'adapter', 'streaming', 'multimodal'],
    risks: ['adapter 不得跨流 API 抛错：操作性失败用 finish{error/aborted}', 'llm/stream 包装器 emit 过 chunk 后重试没有持久尝试边界——重试策略应挂 agent/request-error', '请求级图像 20MiB 上界用"最旧优先换占位符"的纯函数保证——回放可复现所以不落日志事件'] },

  { id: 'compaction', side: '宿主（Node 进程）', layer: 'model', name: 'compaction + context', title: '上下文压缩与请求上下文',
    doc: 'official/subsystems/compaction.zh.md',
    oneLiner: '压力触发（agent/pre-step）+ 溢出恢复（agent/request-finish）双路径；surface replace 保历史完整。0.4.0：默认把全部历史换成一份摘要，最近的消息以引文形式写进摘要，不再原样保留；发摘要请求前先估算放不放得下。',
    keyClasses: ['CompactionService', 'compaction-basic', 'tool-result-pruner', 'token-meter', 'agent-instructions', 'time-context'],
    patterns: ['事件溯源', '策略与能力解耦'], deps: ['llm', 'core-spine'],
    tags: ['compaction', 'context-window'],
    risks: ['压缩从不删日志——它写 surface replace 节点；调试历史问题永远能回放', 'compactionRetries 配置项已删除，留着会让插件加载失败；想要旧行为设 retainTail: true'] },

  { id: 'fs', side: '宿主（Node 进程）', layer: 'exec', name: 'fs', title: '文件系统接缝',
    doc: 'official/subsystems/filesystem.zh.md',
    oneLiner: 'ctx.fs 三实现（local/sandbox/e2b）+ tool-fs 消费者；fs-observation-policy 用 fs/* 事件门做"读后改"校验。',
    keyClasses: ['FsService', 'fs-local', 'fs-sandbox', 'tool-fs', 'fs/write-intent', 'fs/observed'],
    patterns: ['能力接缝三角色', '事件门'], deps: ['core-spine', 'sandbox'],
    tags: ['filesystem', 'seam'],
    risks: ['fs-sandbox 与 bash-sandbox 共读 sandboxPolicy——两族强制器不会限制到不同根目录'] },

  { id: 'shell-exec', side: '宿主（Node 进程）', layer: 'exec', name: 'shell + subprocess + terminal', title: 'Shell 执行·进程树·持久终端',
    doc: 'official/subsystems/shell.zh.md',
    oneLiner: '官方钦定的接缝模板：dsh-shell（定义）/ bash-local·bash-sandbox·pwsh-local（实现）/ tool-bash（消费）；一切进程经 ctx.subprocess 生成。rc.8：terminal-bash 加 shellDialect 双方言（bash/pwsh 同一 OSC 133;D; 就绪协议），新增 tool-pwsh-persistent + Windows koffi 进程探测器。',
    keyClasses: ['ShellExecutor', 'bash-local', 'bash-sandbox', 'pwsh-local', 'tool-pwsh-persistent', 'shellDialect', 'SubprocessService', 'WindowsProcessInspector', 'TerminalRegistry', 'shell-env'],
    patterns: ['能力接缝三角色', '显式 resolve(request)→Spec'], deps: ['core-spine', 'sandbox'],
    tags: ['shell', 'pty', 'subprocess'],
    risks: ['补默认值是 owning 实现里的显式 resolve 步骤，别在 run() 里藏 ?? default——这是全仓库的模板纪律', 'rc.8 修复：tool-bash-persistent 曾覆盖受控提示符把快速就绪打死（3540ms→86ms）；⚠️ tool-pwsh-persistent fork 自修复前代码，同一问题在 pwsh 上仍在（src/index.ts:20 覆盖 dsh> 提示符）'] },

  { id: 'sandbox', side: '宿主（Node 进程）', layer: 'exec', name: 'sandbox + native', title: '进程沙箱',
    doc: 'official/subsystems/sandbox.zh.md',
    oneLiner: '消费者交出 argv，backend 按策略包装（macOS sandbox-exec / Linux bwrap、landlock / Windows ACL），会话的沙箱模式只有一个家。0.4.0：PTC 程序提权一次，内层工具跟着继承；链接工作树里可以直接 git commit。',
    keyClasses: ['SandboxService', 'sandbox-policy', 'registerWritableRoot()', 'registerExecutionMode()', 'landlock-run', 'sandbox-policy-git'],
    patterns: ['能力接缝三角色', '换 provider 换世界'], deps: ['cordis-vendor'],
    tags: ['sandbox', 'security'],
    risks: ['沙箱模式+workspaceRoot 只有一个家（sandboxPolicy）；bash-sandbox 在 win32 被 disabled——Windows 走 ACL 方案'] },

  { id: 'code-lsp', side: '宿主（Node 进程）', layer: 'exec', name: 'lsp', title: '语言服务',
    doc: 'official/subsystems/lsp.zh.md',
    oneLiner: 'ctx.lsp 归一化语言服务导航：按扩展名路由到 provider，注册时先做完全部冲突检查再动状态。',
    keyClasses: ['Lsp', 'registerProvider()', 'lsp-stdio', 'tool-lsp'],
    patterns: ['能力接缝三角色'], deps: ['core-spine', 'shell-exec'],
    tags: ['lsp'],
    risks: ['lsp 工具没有声明 host，远端会话（exec-host）里用不了'] },

  { id: 'skill', side: '宿主（Node 进程）', layer: 'feature', name: 'skill', title: '技能系统',
    doc: 'official/subsystems/skills.zh.md',
    oneLiner: 'ctx.skills 合并多 provider 技能目录（filesystem/badge）；tool-skill 渲染会话前缀目录并按需加载完整技能体。',
    keyClasses: ['SkillService', 'skill-filesystem', 'tool-skill'],
    patterns: ['能力接缝三角色', '渐进披露'], deps: ['core-spine'],
    tags: ['skills', 'progressive-disclosure'],
    risks: ['技能内容经 inject() 落日志进下一请求——不是系统提示常驻'] },

  { id: 'subagent', side: '宿主（Node 进程）', layer: 'feature', name: 'subagent', title: '子代理委托（六种传输）',
    doc: 'official/subsystems/subagent.zh.md',
    oneLiner: '一个接缝六个 provider：同进程 spawn/fork、ACP、Codex CLI、Claude Code CLI、dsh SDK——模型工具无感知；可把 turn 委托给另一个产品。rc.8 四项产品化：providerName 具名多实例、one-shot 后台（复用 ctx.jobs）、产品原生 permissionMode（不进工具 schema，模型无法提权）、结构化失败诊断。',
    keyClasses: ['SubagentService', 'startContinuable({childId})', 'drainContinuableChildren()', 'providerName', 'SubagentResult.diagnostic', 'subagent-acp', 'subagent-claude-code', 'tool-subagent'],
    patterns: ['能力接缝三角色', '策略与传输分离'], deps: ['core-spine', 'shell-exec'],
    tags: ['delegation', 'multi-agent'],
    risks: ['delegationDepth 持久化在会话头——递归预算重启后仍生效，不会重置为顶层', 'permissionMode 按 provider 实例固定：想要不同权限=挂两行不同名 provider，不是加运行时开关'] },

  { id: 'agent-team', side: '宿主（Node 进程）', layer: 'feature', name: 'team/agent-team', title: 'Agent Teams：共享任务板',
    doc: 'claude/08-AgentTeams多代理协作.md',
    oneLiner: '共享任务板：任务归属用比较并交换更新，成员用标准 subagent 工具互相发现和联系。早期的花名册与信箱已退役，对应事件只为读旧日志保留。',
    keyClasses: ['TeamService(ctx.agentTeams)', 'foldTeam()', 'team/member', 'team/message/queued|delivered', 'team/task', 'spawn_teammate', 'wait_agent', 'team_task_update(CAS)'],
    patterns: ['事件溯源', 'CAS 乐观并发', '实验包隔离'], deps: ['subagent', 'session', 'core-spine'],
    tags: ['experimental', 'agent-teams', 'multi-agent'],
    risks: ['writeScopes 只警告不上锁——共享 checkout 的并发要靠任务切分 + Lead 终审 diff', 'scoped 的 send_message/list_agents/interrupt_agent 遮蔽 tool-subagent-control 同名全局工具，同挂需 disable 旧行', '失败成员永久占用名字（可见性优先于回收）；quiet 消息发给 inactive 成员会一直等它因别的原因醒来'] },

  { id: 'webhook', side: '宿主（Node 进程）', layer: 'feature', name: 'experimental/webhook', title: 'Webhook 自动化入口（0.2.1 迁入 experimental）',
    doc: 'claude/11-Webhook与自动化入口.md',
    oneLiner: '0.1.2 新增：刻意只有两个方法（register/dispatch），唯一内建动作是"把验签的外部事件变成一个普通根会话"，然后退出画面。HMAC 在 JSON.parse 之前验；GitHub 评审示例的结果进 DSH 会话而非 PR 评论。',
    keyClasses: ['WebhookRuntime(ctx.webhookRuntime)', 'register(rule)', 'dispatch(delivery)', 'WebhookSessionRequest', 'webhook-github handler', 'MessageSourceMap.webhook'],
    patterns: ['能力接缝三角色', '领域隔离（isolate）', 'Fail-closed 审批'], deps: ['core-spine', 'storage-config', 'host-rpc'],
    tags: ['webhook', 'automation', 'github'],
    risks: ['202 故意弱于现实：它先于规则匹配与会话创建，从不表示"会话已存在"', '无去重、无重试、无完成结果——幂等是规则的责任；崩溃会丢未准入的调用', '规则是任意受信代码（Cordis 插件，全宿主权限），信任级别等同 shell 访问', '默认没有任何 bundle 挂载它，只能靠 patch overlay 激活'] },

  { id: 'webworker', side: '宿主（Node 进程）', layer: 'feature', name: 'experimental/webworker', title: '🆕 浏览器内运行时（WebWorker）',
    doc: 'claude/09-浏览器内运行时WebWorker.md',
    oneLiner: '0.1.2 实验特性：整棵 harness 插件树跑在一个浏览器 Web Worker 里，跑逐字节相同的 web profile 配置。唯一平台分叉是一张模块代理表——fs-local/subprocess-local/bash-sandbox/chokidar/landlock-run 全部原样运行。',
    keyClasses: ['createWorkerHost()', 'MODULE_PROXIES', 'MemoryVfs', 'LOWERING_VERSION', 'WRAPPER_PARAMS', 'LANDLOCK_EXECUTABLE', 'TunnelServer'],
    patterns: ['能力接缝三角色', '换 provider 换世界', '同构插件树', '实验包隔离'], deps: ['cordis-vendor', 'fs', 'shell-exec', 'sandbox'],
    tags: ['experimental', 'browser', 'webworker', 'vfs'],
    risks: ['worker_threads/vm/net/sqlite/dns 是结构桩——workflow 与 code-runtime 插件挂得上、一用就失败', 'shell 不是 bash：无循环/函数/作业控制，命令表只有 coreutils（无 git 无网络工具）', 'Worker 限制是 VFS 边界不是内核 Landlock——官方明确不声称原生进程隔离', 'shell 进程无同步文件系统（SAB 需要 COOP/COEP，GitHub Pages 给不了），目录遍历每条目一次往返'] },

  { id: 'inspector', side: '宿主（Node 进程）', layer: 'support', name: 'experimental/inspector', title: '🆕 Inspector：DevTools 看活插件树',
    doc: 'claude/10-Inspector与运行时检视.md',
    oneLiner: '0.1.2 实验特性：把运行中的宿主与浏览器客户端同时挂到 Chrome DevTools。Worker 是唯一 CDP 端点——因为宿主主线程暂停时无法投递 Debugger.resume；Elements 面板里渲染活的 Cordis 树。',
    keyClasses: ['InspectorService(ctx.inspector)', 'publish(topic,payload)', 'CordisTreeCollector', 'CordisTreeSnapshot', 'CdpNumericId<Role>', 'cordis.getTree()'],
    patterns: ['Branded 不透明 id', '效果/析构器（RAII）', '实验包隔离'], deps: ['cordis-vendor', 'extensions'],
    tags: ['experimental', 'devtools', 'observability', 'cdp'],
    risks: ['CDP target 授予宿主/客户端领域任意代码执行，fetch 抓包含机密且零脱敏——loopback 监听是必须的，但它不是认证', '客户端活跃调试不支持（页面 JS 无法一边暂停自己一边处理控制消息）', 'Cordis 没有全局 Context 注册表：只被应用代码持有的 Context 刻意缺席', 'Worker 意外退出不自动重启'] },

  { id: 'jobs', side: '宿主（Node 进程）', layer: 'feature', name: 'jobs', title: '后台任务注册表',
    doc: 'official/subsystems/jobs.zh.md',
    oneLiner: 'ctx.jobs 是后台工作的统一注册表，bash、终端、子代理都是生产者。0.4.0：原先同组的工作流引擎（ctx.workflowEngine、workflow / ralph 工具）整个删除，要编排就用 subagent 自己写。',
    keyClasses: ['JobRegistry', 'jobs-local', 'tool-jobs', 'detach()'],
    patterns: ['统一任务注册表'], deps: ['subagent', 'core-spine'],
    tags: ['background-jobs'],
    risks: ['job id 一旦发布，外层调用取消不再杀死工作——job_kill/owner 销毁才拥有那条命', '旧日志里的 tool-workflow/* 事件仍能打开，只是不再有专用卡片'] },

  { id: 'goal-plan', side: '宿主（Node 进程）', layer: 'feature', name: 'goal + plan + todo + schedule + guard', title: '目标·计划·待办·调度·防护',
    doc: 'official/subsystems/goal.zh.md',
    oneLiner: '同会话持久目标（goal round 续跑）、日志态计划模式、todo 全量快照、定时调度、循环卫生与工具超时策略。',
    keyClasses: ['GoalService', 'goal-round-driver', 'PlanMode', 'tool-todo', 'schedule', 'repeat-tool-reminder', 'timeout-policy'],
    patterns: ['事件溯源', '外层策略回合（round）'], deps: ['core-spine'],
    tags: ['goal', 'plan-mode', 'todo', 'cron'],
    risks: ['goal activation 故意不持久化——resume/fork 后必须人再授权才能自动续跑（安全设计）'] },

  { id: 'web-capability', side: '宿主（Node 进程）', layer: 'feature', name: 'web + spill', title: 'Web 检索与超大输出外溢',
    doc: 'official/subsystems/web.zh.md',
    oneLiner: 'ctx.web 一个接缝聚合 exa/perplexity/deepseek 搜索 + http fetch；spill 把超限工具文本外溢成定位符+取回提示。',
    keyClasses: ['WebRuntime', 'web-search-deepseek', 'web-fetch-http', 'tool-web', 'SpillStore', 'spill-policy'],
    patterns: ['能力接缝三角色'], deps: ['core-spine'],
    tags: ['web-search', 'spill'],
    risks: ['spill-policy 是 tools/post-execute 消费者——外溢决策在结果管线里，不在工具本体'] },

  { id: 'interaction', side: '宿主（Node 进程）', layer: 'feature', name: 'interaction + feedback', title: '审批·提问·命令·Hook 桥',
    doc: 'official/subsystems/approval.zh.md',
    oneLiner: 'approval/request waterfall 一次性审批（无应答者=fail-closed 拒绝）；ctx.commands 人类命令不经模型；hooks-claude-code/codex 把外部 hook 配置桥到原生扩展点。',
    keyClasses: ['ApprovalService', 'user-questions', 'tool-ask-user', 'CommandRegistry', 'permission-presets', 'hooks-claude-code'],
    patterns: ['Fail-closed', 'Waterfall 中间件', '协议桥'], deps: ['core-spine', 'shell-exec'],
    tags: ['approval', 'commands', 'hooks'],
    risks: ['审批解析先于单调守卫，但"不可重排的所有者策略"必须注册成 guard 而不是 pre-execute 监听器'] },

  { id: 'session', side: '宿主（Node 进程）', layer: 'data', name: 'session + session-query', title: '会话持久化·投影·标题·遥测·检索',
    doc: 'official/subsystems/persistence.zh.md',
    oneLiner: '同一 SessionEvent 词汇的两个存储后端：JSONL（默认）与 SQLite（可选，0.4.0 改成每事件一行，可直接用 SQL 查）；投影把折叠好的状态变成客户端视图并推送；标题、遥测、全文检索各自成接缝。',
    keyClasses: ['session-persistence-jsonl', 'session-persistence-sqlite(schema 3)', 'SessionProjectionRegistry', 'getProjectionsFromCache()', 'session-environment', 'session-log-deepseek', 'session-query-sqlite'],
    patterns: ['事件溯源', 'CQRS 式投影', '能力接缝三角色'], deps: ['core-spine', 'session-data', 'storage-config'],
    tags: ['persistence', 'projection', 'telemetry'],
    risks: ['格式版本仍是 4，但事件词汇表在长：旧版 dsh 会拒绝含未知必需事件的日志，也不认识会话头 origin 的 side / rewind', 'SQLite 库升级到结构版本 3 后旧版 dsh 打不开，升级前先备份', 'snapshot() 不再抛错，错误放在返回值里——靠抛错发现问题的代码会悄悄拿到不完整数据'] },

  { id: 'storage-config', side: '宿主（Node 进程）', layer: 'data', name: 'storage + settings + credentials 等', title: '存储·设置·凭证·身份·附件·工作区',
    doc: 'official/subsystems/storage.zh.md',
    oneLiner: '非会话数据的 KV 存储枢纽（json/sqlite 后端并列）+ 域数据设施；分层设置；凭证"配置存引用、provider 存值"，轮换下个请求即生效。',
    keyClasses: ['StorageHub', 'storage-domain', 'SettingsService', 'settings-file', 'CredentialsService', 'attachment-local', 'workspace'],
    patterns: ['能力接缝三角色', '引用-值分离'], deps: ['cordis-vendor'],
    tags: ['storage', 'settings', 'credentials'],
    risks: ['凭证值绝不进配置与日志；web 网关只暴露无值视图 + 只写存储'] },

  { id: 'host-rpc', side: '宿主（Node 进程）', layer: 'protocol', name: 'host + api + typert', title: '宿主服务与 Typert RPC 网关',
    doc: 'claude/07-Web客户端与外部协议.md',
    oneLiner: '0.1.2 大重构：ctx.apiProxy 与 host/apiproxy 整包删除——传输归 gateway（ctx.remote），业务归五个 controller（session/settings/credentials/workspace/directoryPicker）。两条下行 WS 合为一条 /api/remote.mux；@Remote 新增 stream 模式；统一 RemoteError 码表；浏览器令牌认证取代 loopback 名单。',
    keyClasses: ['WebServer', 'TypertGateway(ctx.remote)', 'SessionController', 'SettingsController', 'WorkspaceController', '@Remote({mode:"stream"})', 'RemoteJournalStream', 'RemoteError', 'browserAuth'],
    patterns: ['编译期反射 RPC', '物理/逻辑表示分离', '信任围栏', 'Fail-closed 审批'], deps: ['core-spine', 'storage-config'],
    tags: ['rpc', 'typert', 'http'],
    risks: ['/api 信任围栏：非 loopback Host 需显式 trustedHosts（防 DNS rebinding）；特权方法钉死 loopback'] },

  { id: 'sdk-protocols', side: '宿主（Node 进程）', layer: 'protocol', name: 'sdk + acp + mcp + python', title: '外部协议：JSON-RPC SDK·ACP·MCP·Python',
    doc: 'claude/07-Web客户端与外部协议.md',
    oneLiner: 'SDK：3 请求 4 通知的 stdio JSON-RPC，prompt 返回入队回执；ACP：面向编辑器的自动化桥（等 idle 返回 stopReason）；Python SDK 是设计孪生并独家捆绑单文件运行时。',
    keyClasses: ['HarnessSdkRequestMap', 'HarnessClient(TS/Py)', 'DeepSeekHarness(py)', 'AcpServer', 'mcp-client'],
    patterns: ['协议驱动', '回执+事实流 vs 等待+摘要'], deps: ['core-spine', 'llm'],
    tags: ['sdk', 'acp', 'mcp', 'python'],
    risks: ['SDK 的 session/prompt 不等 turn 结束——想要结果请订阅 session.event 或用高层 run()', 'ACP 只发已提交 assistant 文本，不发原始 delta/推理'] },

  { id: 'extensions', side: '宿主（Node 进程）', layer: 'feature', name: 'extensions (tool-cordis)', title: '自修改：agent 检视/挂载自身插件',
    doc: 'official/subsystems/extensions.zh.md',
    oneLiner: 'ctx.dynamicCordisRunner 持内存定义注册表 + vm 沙箱跑宿主半件；tool-cordis 让 agent 在运行时检查并修改自己的插件树（demo:cordis）。',
    keyClasses: ['DynamicCordisRunner', 'CordisInspect', 'tool-cordis', 'cordis-host-runner'],
    patterns: ['自修改运行时', '微内核'], deps: ['core-spine', 'cordis-vendor'],
    tags: ['self-modification', 'dynamic-plugin'],
    risks: ['effect 树保证可卸载是自修改安全的前提——任何注册没有 disposer 都会破坏这个保证'] },

  { id: 'examples', side: '宿主（Node 进程）', layer: 'support', name: 'examples', title: 'snapshots 录制语料（原 examples）',
    doc: 'official/cookbook/extension-cookbook.zh.md',
    oneLiner: 'examples/ 与 packages/examples 均已删除，取而代之的是 snapshots/ 录制语料——会话格式迁移、LLM 回放、快照测试都以它为真源。',
    keyClasses: ['snapshots/session', 'snapshots/web', 'snapshots/sdk', 'snapshots/acp'],
    patterns: ['配置即组合'], deps: ['bundles', 'cli-boot'],
    tags: ['examples', 'snapshot'],
    risks: ['叶子树可用 include 嵌套再叠层（cordis-tools.cordis.yml 包 cordis.yml 的写法值得抄）'] },

  { id: 'support', side: '宿主（Node 进程）', layer: 'support', name: 'util + test-support + diagnostics', title: '零依赖工具·测试设施·运行时不变量',
    doc: 'official/testing.zh.md',
    oneLiner: 'Branded 类型、原子写、超时等零依赖工具；llm-mock-server/llm-replay 支撑无 key 快照测试。0.2.1：invariants 子系统**整包删除**（−15409 行），运行时关系检查的职责未转移而是被放弃，降级为评审规范。',
    keyClasses: ['Branded', 'atomic-write', 'llm-replay', 'llm-mock-server', 'InvariantsService', 'agent-loop-testkit'],
    patterns: ['契约即代码', '回放测试'], deps: [],
    tags: ['testing', 'util', '0.2.1 变更'],
    risks: ['CI 覆盖率门禁是 test:coverage（packages/*/*/src 每文件 100%），不是 test'] },

  { id: 'client-kernel', side: '浏览器（Web 客户端）', layer: 'fe-kernel', name: 'client 内核', title: '浏览器引导·模块系统·连接·slot 内核',
    doc: 'claude/07-Web客户端与外部协议.md',
    oneLiner: '浏览器里跑同一个 vendored Loader（loader.internal = 浏览器模块表）；__DSH_BOOT__ 图由宿主扫描 dsh.client 生成；ui-slots 是 slot 内核（声明即认领）。0.4.0：React 19 由 ui-react 这一行插件统一提供，外壳不再打包 React。',
    keyClasses: ['bootClient()', 'ClientModuleSystem', 'ui-react(React 19)', 'ui-renderer', 'ui-slots', 'client/store', 'PLATFORM_MODULES', 'ui-responsive', 'client-hmr'],
    patterns: ['同构插件树', '声明即认领', '懒 CJS 闭包工厂'], deps: ['host-rpc', 'cordis-vendor'],
    tags: ['browser', 'boot', 'slots', 'hmr'],
    risks: ['前端壳零组合决策：哪些插件进浏览器由宿主 yml 决定', '自带 React 18 的插件渲染不出来；自定义组合必须列上 ui-react', '裸 vite serve 被主动拒绝——页面必须由 dsh web 注入 boot 清单'] },

  { id: 'client-ui', side: '浏览器（Web 客户端）', layer: 'fe-ui', name: 'client UI 插件族', title: 'Chat 三段渲染与全部 UI 面板',
    doc: 'claude/07-Web客户端与外部协议.md',
    oneLiner: 'session/event → ConversationNodeDefinition 折叠 → ChatNodeDataMap 声明合并 → keyed slot 渲染。0.1.2：client/runtime 整包删除（内容散入 controller/ui-conversation/store）；新增 ui-chat（节点定义搬来）·ui-session（唯一 Session 适配器）·ui-approval·ui-schedule；工具卡改由客户端从原始事件派生；Lexical 编辑器取代三层耦合 textarea；locale 拥有全部文案（遗漏=类型错误）。',
    keyClasses: ['ConversationNodeDefinition', 'ui-chat', 'ui-session(ctx.uiSession)', 'ui-approval', 'ui-tool card models', 'ReferenceChipNode(Lexical)', 'pendingInteractions', 'ui-settings-*'],
    patterns: ['事件折叠', '声明合并扩展', 'keyed slot'], deps: ['client-kernel'],
    tags: ['chat', 'ui-plugins', 'react'],
    risks: ['未注册的节点 kind 渲染 JSON 兜底而不是崩——加新聊天行是挂插件不是改内建', '每节点一个 seat：assistant 增量不重渲染兄弟节点', '⚠️ 0.1.2 起给工具定义宿主侧 presentCall/presentResult 不再能得到 Web 卡片——必须在客户端插件注册 tool.call.toolview keyed renderer', 'Lexical chip 的 isKeyboardSelectable() 必须为 false，否则方向键在 chip 边缘死锁'] },
  {
    id: 'session-format',
    side: '宿主（Node 进程）',
    layer: 'data',
    name: 'session-format 迁移链',
    title: '会话格式版本化与持久化治理',
    doc: 'claude/12-会话格式版本化与持久化治理.md',
    oneLiner: 'SESSION_FORMAT_VERSION 从 0 走到 4：四条相邻迁移边 + 有状态流式 Stage + persistence-changes 机器化兼容性治理。0.4.0 又落了 13 条变更，版本号不动，其中 3 条会让更早的 dsh 拒绝打开会话。',
    keyClasses: ['SESSION_FORMAT_VERSION', 'SessionFormatEventRun', 'SessionFormatMigrationStage', 'CompiledSessionFormatChain', 'sessionFormatCatalogOptions'],
    patterns: ['相邻版本迁移', '物理/逻辑表示分离', '机器化兼容性治理'],
    deps: ['session'],
    tags: ['0.2.0 新增', '持久化', '迁移'],
    risks: ['v0/v1 边只接受冻结的第一方事件清单，未知外部插件事件会让迁移失败（含 ignorable）', '无 downgrade、无自动 fallback；v3 读取方拒绝更新的 generation'],
  },
  {
    id: 'ptc-runtime',
    side: '宿主（Node 进程）',
    layer: 'exec',
    name: 'ptc-runtime',
    title: 'PTC 运行时',
    doc: 'claude/04-工具系统与执行管线.md',
    oneLiner: 'PTC 跑在「OS 沙箱约束的独立进程」里——worker thread 只隔离 JS 状态，模型可直接 import(node:fs) 绕过工具策略。0.4.0：没 await 的 Promise 出错不再杀掉整个进程、丢光保留的变量。',
    keyClasses: ['PtcRuntime', 'resolve()', 'run()', 'NodePtcRuntime', 'PtcRunSandbox'],
    patterns: ['能力接缝三角色', '两段式解析/执行', 'fail closed'],
    deps: ['sandbox', 'shell-exec'],
    tags: ['0.2.0 新增', '沙箱', '重构'],
    risks: ['isolation: process 不声明多租户隔离', 'elapsed deadline 不是 process-tree CPU 预算', '保留的历史名 worker-exit 现在指「执行基质死亡」，不再代表 worker thread'],
  },
  {
    id: 'ssh-remote',
    side: '宿主（Node 进程）',
    layer: 'exec',
    name: 'ssh provider family',
    title: 'SSH 远程执行（取代 E2B）',
    doc: 'claude/14-远程执行与账号体系.md',
    oneLiner: '1 个 Service + 3 个互不依赖的 Provider：ctx.ssh 拥有连接与传输，fs/subprocess/sandbox 三者只靠 request() 与 connectStream() 工作。整个会话一起搬到远端；0.4.0 另有按次调用选主机的 exec-host，两者并存。',
    keyClasses: ['SshConnection', 'ctx.ssh.request()', 'ctx.ssh.connectStream()', 'SshSandboxProvider'],
    patterns: ['能力接缝三角色', '星形 provider 分层', '无 local/remote 标志'],
    deps: ['fs', 'shell-exec', 'sandbox'],
    tags: ['0.2.0 新增', '远程执行'],
    risks: ['未在任何出厂 profile 挂载，只能自定义组合使用', '要求两端都是 POSIX，本地是 Windows 直接抛错', '连接丢失不重连不重放，被中断操作的结果必须如实上报'],
  },
  {
    id: 'modality',
    side: '宿主（Node 进程）',
    layer: 'feature',
    name: 'browser-use / 语音 / 朗读 / office',
    title: '新交互模态与多提供者接缝',
    doc: 'claude/13-新交互模态与多提供者接缝.md',
    oneLiner: '浏览器操控、语音输入、朗读回复、文档转换几条模态通道。ctx.browserUse 只有 32 行——接缝可以小到只做「排他占坑」。0.4.0 新增朗读；语音输入默认改成有 DeepSeek 凭据就走云端。',
    keyClasses: ['BrowserUseRegistry', 'ComputerUseRegistry', 'ctx.speechToText', 'ctx.textToSpeech', 'ctx.readAloud', 'ctx.officeKit'],
    patterns: ['Name-Only Registry', '共享运行时库非 provider', '用看不见代替被拒绝'],
    deps: ['interaction', 'web-capability'],
    tags: ['0.2.0 新增', '接缝范本'],
    risks: ['语音输入开启后默认自动选云端，内网部署要显式设 defaultProvider: sensevoice-local', '浏览器工具未接 ctx.approval 审批接缝，靠结构性防御', '取消无法撤销已投递的浏览器/桌面动作'],
  },
  {
    id: 'account',
    side: '宿主（Node 进程）',
    layer: 'model',
    name: 'deepseek-account',
    title: '账号体系与双路由',
    doc: 'claude/14-远程执行与账号体系.md',
    oneLiner: 'deepseek-official（裸 key）与 deepseek-account（登录态）是两条并行路由，共享协议库但互不回退；llm-deepseek 因此从插件降级为协议库。',
    keyClasses: ['DeepSeekAccount', 'AccountController', 'registerDeepSeekProvider', 'GrantRecord'],
    patterns: ['能力接缝三角色', '凭据 Host-only'],
    deps: ['llm', 'storage-config'],
    tags: ['0.2.0 新增', '认证'],
    risks: ['账号 token 无过期/刷新流，失效只能被动触发', '登出的远程吊销最多重试 5 次且不持久化——已登出不等于远端已失效', '语音识别与合成是账号优先、API key 其次，费用记在用到的那份凭据上'],
  },
  {
    id: 'connector',
    side: '宿主（Node 进程）',
    layer: 'protocol',
    name: 'connector (9) + mcp-manager',
    title: 'Connector 体系与 MCP 管理器',
    doc: 'claude/20-Connector体系与MCP管理器.md',
    oneLiner: '不是新接缝，是产品分组：CLI 形态（飞书/企微/钉钉/腾讯会议）给 skill + CLI 绝对路径，MCP 形态（Notion/Linear/腾讯文档）给工具；一个注册表 + 两个适配器。0.4.0 插件页有了「连接器」分组，可安装官方连接器、管理自定义 MCP。',
    keyClasses: ['ctx.connectorAccounts', 'ctx.cliAccounts', 'ctx.mcpAccounts', 'ctx.upstreamSkills', 'ctx.mcpManager', 'ctx.mcpClientHost'],
    patterns: ['一个注册表+多个适配器', '对内容摘要而非对传输产物摘要', '按需加载工具目录'],
    deps: ['host-rpc', 'sdk-protocols'],
    tags: ['0.2.3 新增', '第三方集成'],
    risks: ['⚠️ CLI 连接器的凭据不在 DSH 体系内——在厂商 CLI 配置与系统钥匙串，与用户终端共用', '模型用普通 shell 跑厂商 CLI 时输出无脱敏层', '全组零速率/配额处理（grep 429/quota/Retry-After 零命中）', 'MCP OAuth 回调绑 127.0.0.1，远程 Web Host 无法完成授权'],
  },
  {
    id: 'forge-liveshare',
    side: '宿主（Node 进程）',
    layer: 'feature',
    name: 'experimental/forge + liveshare',
    title: 'Forge 与 Liveshare',
    doc: 'claude/19-Forge与Liveshare.md',
    oneLiner: 'Forge 读代码托管平台的变更请求（PR/MR 统一叫 change request），目前只给人看不给模型用；Liveshare 把 Session 单向分享出去。0.4.0：工作树从 forge 拆出独立成包；分享页可以上传附件；修掉「插件列表没就绪时默认全放行」的授权漏洞。',
    keyClasses: ['ctx.forge', 'ctx.forgePanel', 'ctx.forgeSession', 'ctx.liveshareShares', 'READ_ONLY_FORK_CEILING'],
    patterns: ['中立名词 + provider 字段决定叫法', '按 turn 而非按 Session 限制', '撤销/中断/读不到三分法'],
    deps: ['session', 'client-ui'],
    tags: ['0.2.3 新增', '可选 bundle'],
    risks: ['Forge 无任何授权概念，凭据=宿主机已登录的 CLI', '⚠️ Liveshare 的 run_code 不受 share 约束，可读写共享 workspace 之外的文件', 'viewer 的 stop 会停掉 owner 的轮次', '两者出厂都关闭，Liveshare 连插件页都不列'],
  },
  {
    id: 'action-cards',
    side: '宿主（Node 进程）',
    layer: 'feature',
    name: 'interaction/action-cards',
    title: '动作卡片：零 token 成本的提议原语',
    doc: 'claude/19-Forge与Liveshare.md',
    oneLiner: '把「模型提议一个动作」从「加一个 tool」降级成「回答末尾的一个围栏块」——无 tool 声明、无 tool result，KV cache 影响为 None，用户点了才跑。',
    keyClasses: ['ctx.actionCards', 'register(kind)', 'record(agent, decision)', 'skillProvider()'],
    patterns: ['提议即文本，执行靠点击', '一个 turn 只认第一个块'],
    deps: ['core-spine', 'client-ui'],
    tags: ['0.2.3 新增', '⭐ 默认开启'],
    risks: ['决定事件是 required-on-read：旧读取器会拒绝含它的日志'],
  },
  {
    id: 'plugin-market',
    side: '宿主（Node 进程）',
    layer: 'entry',
    name: 'boot/plugin-market + client/ui-plugin-market',
    title: '插件市场与第三方分发',
    doc: 'claude/16-插件市场与第三方分发.md',
    oneLiner: '官方只提供格式与读取器，不开官方市场（"DSH ships no index source"）。一个市场 = 一个静态 JSON；索引无签名无审核，防线只有安装前的来源确认框。',
    keyClasses: ['ctx.pluginMarket', 'MarketIndex(format:1)', 'evaluatePluginCompatibility()', 'plugin_market(只读工具)'],
    patterns: ['volatile 配置引用', '声明零容忍·未知宽容', '能力接缝三角色'],
    deps: ['plugin-lifecycle', 'client-ui'],
    tags: ['0.2.1 新增', '第三方生态'],
    risks: ['索引未签名：标题/作者/"官方"徽章全是市场方声明', 'Git 来源可声明任意包名（含官方前缀）', 'engines.dsh 现在独自裁决且 fail-closed，写错整包被拒'],
  },
  {
    id: 'experimental-layer',
    side: '宿主（Node 进程）',
    layer: 'support',
    name: 'packages/experimental (80)',
    title: '实验层与包分类治理',
    doc: 'claude/17-实验层与包分类治理.md',
    oneLiner: '"被安装 ≠ 被使用"：非实验包必须三选一（默认可达/可选可达/策略声明），否则门禁失败。0.4.0 实验层 59 → 80 个包，CUA 与 DeepSeek 会话导入毕业离开。',
    keyClasses: ['OPTIONAL_BUNDLES(18)', 'HIDDEN_BUNDLES', 'RETIRED_BUNDLES', 'checkExperimentalDependencyIsolation()', 'isExperimentalPackageName()'],
    patterns: ['双向豁免检查', '类别与目录绑死', '语料防护门禁'],
    deps: ['support', 'plugin-lifecycle'],
    tags: ['0.2.1 新增', '工程治理'],
    risks: ['新实验包一律不加 experimental- 前缀，靠包名判断实验状态双向都不可靠', '实验包的 plugin record 持久化保证更弱，迁移只尽力保留', '不是每个可选 bundle 插件页都看得到：exec-host 在隐藏名单里，IM 接入不在任何官方名单里'],
  },
  {
    id: 'working-dir',
    side: '宿主（Node 进程）',
    layer: 'data',
    name: 'session/working-directory + experimental/worktree',
    title: '会话工作目录与 worktree',
    doc: 'claude/12-会话格式版本化与持久化治理.md',
    oneLiner: '每 Session 一个日志化的有效目录，header.cwd 保持不可变身份；worktrees 建在它之上，离开只是普通的 cd——且永不自动清理。',
    keyClasses: ['ctx.workingDirectory', 'ctx.worktrees', 'working-directory/change', 'CreatedWorktree'],
    patterns: ['投影折叠事件', '不可变身份 vs 可变状态', 'user context 而非 system prompt'],
    deps: ['session', 'fs'],
    tags: ['0.2.1 新增'],
    risks: ['working-directory/change 非 ignorable：0.2.0 读取器会拒绝含它的日志', 'worktree 永不自动清理，分支与检出目录要自己管', '已有进程/终端保留各自进程局部目录，不跟随'],
  },
  {
    id: 'cua-translation',
    side: '宿主（Node 进程）',
    layer: 'feature',
    name: 'computer-use/cua + translator + claude-code-mods',
    title: '桌面操作·推理链翻译·Claude Code 兼容层',
    doc: 'claude/13-新交互模态与多提供者接缝.md',
    oneLiner: 'CUA 给的是跨调用存活的应用/窗口对象（AX 索引优先、坐标是退路），0.4.0 毕业到 packages/computer-use/，macOS 与 Windows 默认开启；译文进会话但永不进模型输入；mods 让 Claude Code 插件跑在 dsh 里。',
    keyClasses: ['cua.getApp()/getWindow()', 'ui-cua.enabled', 'app-cast', 'ctx.translator', 'ctx.cotTranslation', 'ctx.claudeCodeMods'],
    patterns: ['对象 API 而非坐标空间', '只承诺已分派不承诺已生效', '失败绝不自动换 provider'],
    deps: ['modality', 'session'],
    tags: ['0.4.0 默认开启', '⚠️ 无沙箱'],
    risks: ['CUA 源码中 sandbox 出现 0 次：有授权无隔离', 'CUA 拒绝的目标 shell/PTC 仍可能碰到，靠提示词约束', 'claude-code-mods 明文"不对模组施加沙箱"，拥有进程全部权限'],
  },
  {
    id: 'plugin-lifecycle',
    side: '宿主（Node 进程）',
    layer: 'entry',
    name: 'boot / plugin-manager / hmr',
    title: '插件生命周期与运行时管理',
    doc: 'claude/15-插件生命周期与可观测性.md',
    oneLiner: '运行时装插件、HMR、启动巡检与兼容性门禁。engines.dsh 独自裁决：0.x 阶段写 ^0.2.x 的插件，从 0.3 起整个被跳过而 dsh 照常启动。',
    keyClasses: ['PluginManager', 'ctx.hmr', 'ctx.configEditor', 'ctx.profileContext', 'auditStartupEntries()'],
    patterns: ['组合根', '分层配置补丁', 'volatile 配置引用'],
    deps: ['cli-boot', 'bundles'],
    tags: ['0.2.0 新增', '插件开发'],
    risks: ['fail-loud 已松动：只有 7 个必需条目能中止启动', 'Loader 非事务、失败不回滚', '替换已存在的依赖仍需重启（需要新的进程代）'],
  },
  {
    id: 'telemetry',
    side: '宿主（Node 进程）',
    layer: 'support',
    name: 'otel / product-telemetry',
    title: '可观测性与隐私面',
    doc: 'claude/15-插件生命周期与可观测性.md',
    oneLiner: 'ctx.otel 是无策略的传输工厂，只导出 logs（不是分布式追踪）；base bundle 默认挂 session 遥测，FEEDBACK_ONLY 触发式上传。',
    keyClasses: ['ctx.otel', 'createEventReporter()', 'createSessionLogReporter()', 'ctx.productTelemetry'],
    patterns: ['能力接缝三角色', '默认关闭靠依赖图'],
    deps: ['session', 'host-rpc'],
    tags: ['0.2.0 新增', '隐私'],
    risks: ['未配脱敏规则时导出可能包含消息文本、工具参数与结果、工作区路径', 'Desktop 产品分析默认开启且无面向用户的开关', '退出开关是 DSH_TELEMETRY_DISABLED（任意非空值）'],
  },
  {
    id: 'sidebar-right',
    side: '浏览器（Web 客户端）',
    layer: 'fe-ui',
    name: 'ui-sidebar-right',
    title: '右侧边栏与两阶段注册',
    doc: 'claude/07-Web客户端与外部协议.md',
    oneLiner: 'Stage 1 用专用注册表 ctx.sidebarRightTabs 注册 tab 类型，Stage 2 才用熟悉的 slot 注册 body——刻意不造第二套组件模型。',
    keyClasses: ['SidebarRightTabRegistry', 'ctx.sidebarRight', 'sidebar.right.pane.tab', 'useTabInfo()'],
    patterns: ['插槽与 keyed 注册', '优先级带覆盖'],
    deps: ['client-ui', 'client-kernel'],
    tags: ['0.2.0 新增', '客户端扩展点'],
    risks: ['ui-dockkit 是内部引擎，README 自述 not a stable API，不应直接依赖', 'Trajectory 标签页默认被开发者工具开关隐藏'],
  },
  {
    id: 'session-data',
    side: '宿主（Node 进程）',
    layer: 'data',
    name: 'core/session-data + session-data-persisted',
    title: '🆕 会话数据层（ctx.sessionData）',
    doc: 'claude/12-会话格式版本化与持久化治理.md',
    oneLiner: '一个会话的日志、写磁盘句柄和折叠状态变成独立服务，在任何 Session 对象出现之前就能创建、打开、fork。谁拿到可写的数据，谁负责关。',
    keyClasses: ['SessionDataService', 'SessionData', 'fork(childId, { at })', 'ctx.agents.createFromData()', 'PersistedSessionDataService'],
    patterns: ['所有权转移', '状态折叠'],
    deps: ['cordis-vendor'],
    tags: ['0.4.0 新增', '重构'],
    risks: ['自定义 profile 没挂 session-data-persisted，agent-loop 不激活，整个 dsh 起不来', 'sessions.fork() / Session.create() 已删除；fork 的 at 必填，且只能切在已落盘的事件上', 'Session 进入 store 之后别再调 data.flush()，可能写两遍'],
  },
  {
    id: 'exec-host',
    side: '宿主（Node 进程）',
    layer: 'exec',
    name: 'experimental/exec-host*',
    title: '🆕 exec-host：让工具在另一台机器上执行',
    doc: 'claude/21-exec-host远程执行主机.md',
    oneLiner: 'dsh、模型、日志都留在本机，只把工具的动作送到 ~/.ssh/config 里的主机。目标按每次调用确定，在所有策略之前定死；远端不用预装任何东西。随安装附带，默认关闭且插件页不显示。',
    keyClasses: ['ctx.execHosts', 'ctx.execHostPolicy', 'ToolDefinition.host', 'exec.host', 'change_host', 'confinedExec()'],
    patterns: ['按次绑定执行目标', '允许名单与当前选择分离', 'fail closed'],
    deps: ['core-spine', 'sandbox', 'fs'],
    tags: ['0.4.0 新增', '远程执行'],
    risks: ['名单只限制工具调用；run_code 程序自己的代码仍在本机跑', '换到没有策略插件的组合里恢复会话，工具会静默回到本机执行', 'MCP 工具、终端、LSP 在远端会话里全部不可用', '远端是 macOS / Windows 时，受限模式的 bash 用不了'],
  },
  {
    id: 'im',
    side: '宿主（Node 进程）',
    layer: 'protocol',
    name: 'experimental/im* + vendor/im',
    title: '🆕 IM 接入：在飞书和 QQ 里指挥 agent',
    doc: 'claude/22-IM接入.md',
    oneLiner: '聊天机器人接进 dsh：一个机器人对应一个会话，消息先落盘再向平台确认。agent 只有主动调用 im_reply 等工具才会在聊天里说话；审批仍在网页上处理。',
    keyClasses: ['ctx.im', 'ctx.imConnector', 'im/message', 'im_send / im_reply', 'ImOutputRenderer', 'vendor/im/core'],
    patterns: ['先落盘再确认', '四态发送回执', '来源标签决定权限'],
    deps: ['core-spine', 'storage-config'],
    tags: ['0.4.0 新增', '实验'],
    risks: ['接纳名单为空等于放行所有人；手填密钥建的机器人默认就是空', '同一机器人的所有聊天共用一份历史，要隔离就一个场景建一个机器人', 'im_send_file 能发出进程读得到的任何文件，且不走审批', '没人开着网页时审批会一直挂起，聊天里看上去像没反应'],
  },
  {
    id: 'shared-texture',
    side: '宿主（Node 进程）',
    layer: 'protocol',
    name: 'shared-texture + frame-forwarding',
    title: '🆕 共享纹理：GPU 画面直达界面',
    doc: 'official/subsystems/shared-texture.zh.md',
    oneLiner: '传 GPU 纹理句柄而不传像素。目前两个用处：操作桌面应用时的实时投屏（随 CUA 默认开）、Office 只读预览（可选）。只给人看，不进模型上下文。',
    keyClasses: ['ctx.sharedTexture', 'ctx.frameForwarding', 'released / invalidated', 'ctx.appCastOverlays'],
    patterns: ['借用与归还', '不确定不等于已完成'],
    deps: ['client-kernel'],
    tags: ['0.4.0 新增', '仅桌面版'],
    risks: ['仅 macOS 与 Windows 桌面版，且要求 GPU 合成', '接口独占一个席位，别自己去认领', '生产者 SDK 未公开，第三方接不了自己的渲染器'],
  },
];

export const RELATIONS = [
  { from: 'core-spine', to: 'session-data', type: 'calls', label: 'create / open / fork', desc: '创建、恢复、fork 三条路都先从 ctx.sessionData 取得可写数据，再构造 Session；拆除时由 agent-loop 关闭。' },
  { from: 'session-data', to: 'session', type: 'data-flow', label: '写句柄与检查点', desc: '数据层在调用时才去取存储后端；没有后端就是纯内存会话。投影注册表把状态折叠转交给它，自己只管视图。' },
  { from: 'exec-host', to: 'core-spine', type: 'calls', label: 'resolveHost', desc: '策略插件把自己放在工具根注册表之上，每次调用在 tools/pre-execute 之前解析目标主机。' },
  { from: 'exec-host', to: 'sandbox', type: 'calls', label: '沙箱模式随行', desc: '会话的沙箱模式原样带到远端执行，约束不了就拒绝。' },
  { from: 'im', to: 'core-spine', type: 'data-flow', label: 'steer / followup', desc: '聊天消息以 kind: im 的来源进入 agent 收件箱，默认插到下一步。' },
  { from: 'im', to: 'storage-config', type: 'calls', label: '密钥与回执', desc: '机器人密钥存凭据库，消息、去重、发送回执各有存储域。' },
  { from: 'cua-translation', to: 'shared-texture', type: 'data-flow', label: '投屏', desc: 'agent 操作某个窗口时自动开预览，画面经共享纹理送到界面。' },
  { from: 'cli-boot', to: 'bundles', type: 'calls', label: '叠补丁', desc: 'composeProfile 按 profile 声明顺序叠加各 bundle 的 cordis.patch.yml。' },
  { from: 'core-spine', to: 'llm', type: 'calls', label: 'llm.stream', desc: '循环经 agent/request → llm/stream waterfall 发起模型流。' },
  { from: 'compaction', to: 'core-spine', type: 'data-flow', label: 'surface replace', desc: '压缩以 surface replace 节点改写模型可见历史。' },
  { from: 'client-kernel', to: 'host-rpc', type: 'data-flow', label: '/api + WS', desc: '浏览器经 connection 的 HTTP POST 与两条下行 WebSocket 与宿主通信。' },
  { from: 'sdk-protocols', to: 'subagent', type: 'data-flow', label: 'ACP 双向', desc: 'dsh 既做 ACP 服务端，也经 subagent-acp 做 ACP 客户端驱动别的 agent。' },
  { from: 'interaction', to: 'core-spine', type: 'calls', label: 'tools/pre-execute', desc: '审批与 hook 桥挂在工具管线的 waterfall 扩展点上。' },
  { from: 'session', to: 'client-ui', type: 'data-flow', label: 'session/event', desc: 'UI 从持久事件流渲染，live 与回放同一条路径。' },
  { from: 'agent-team', to: 'subagent', type: 'calls', label: 'startContinuable', desc: 'Teams 不造第二套委托机制：创建/打断/排空全部委托回 subagent 接缝（rc.8 为此加了 childId 预留与精确排空）。' },
  { from: 'agent-team', to: 'session', type: 'data-flow', label: 'team/* 事件', desc: '花名册/信箱/任务板全部以四种 team/* 事件落 Lead 会话日志，恢复=对账重放。' },
  { from: 'webhook', to: 'core-spine', type: 'calls', label: 'agents.create + followup', desc: '验签投递 → 建普通根会话 → followup() 插入收件箱即提交点，之后运行时退出画面。' },
  { from: 'webhook', to: 'host-rpc', type: 'data-flow', label: '第二个 webServer 实例', desc: '同一个 node:http 载体，但在 isolate webServer 的 group 里——暴露 ingress 不必暴露 /api。' },
  { from: 'webworker', to: 'cordis-vendor', type: 'calls', label: 'loader.internal', desc: '浏览器 Worker 里复用同一个 Loader，模块表替换 node:* 内建，插件层零改动。' },
  { from: 'webworker', to: 'fs', type: 'data-flow', label: 'MemoryVfs', desc: 'fs-local 原样运行在 VFS 上；mtime 严格单增以骗过陈旧写入守卫。' },
  { from: 'inspector', to: 'extensions', type: 'data-flow', label: 'ctx.inspector 进 API 目录', desc: 'tool-cordis 把 ctx.inspector 教给模型：模型写的动态插件能发布观测、读它正在改的插件树。' },
  { from: 'ptc-runtime', to: 'sandbox', type: 'calls', label: '同一 provider', desc: 'PTC 用与 Bash 完全相同的 ctx.sandbox.confine 约束进程启动，约束不可用则 fail closed。' },
  { from: 'ssh-remote', to: 'sandbox', type: 'provides', label: '远程 provider', desc: 'sandbox-ssh 把 confine 请求转发到远端 helper，与 sandbox-local 是同层平行 provider。' },
  { from: 'session-format', to: 'session', type: 'calls', label: '读时迁移', desc: '恢复会话时按 v0→v4 链跑有状态 Stage，只读打开不写盘、写入打开才发布 generation。' },
  { from: 'plugin-lifecycle', to: 'bundles', type: 'calls', label: '运行时重组', desc: 'reconcileProfilePatches 把重新读取的 patch 列表打进正在跑的 Loader 树。' },
  { from: 'account', to: 'llm', type: 'provides', label: '双路由', desc: 'llm-deepseek-account 与 llm-deepseek-api-key 各注册一条路由，共享 llm-deepseek 协议库。' },
  { from: 'modality', to: 'interaction', type: 'calls', label: '审批兜底', desc: '浏览器/桌面工具未接 ctx.approval，审批走通用的 tools/pre-execute waterfall。' },
  { from: 'telemetry', to: 'session', type: 'observes', label: 'feedback 触发', desc: '只有用户显式提交 feedback 才释放一段有界的会话前缀。' },
  { from: 'sidebar-right', to: 'client-ui', type: 'calls', label: '两阶段注册', desc: 'Stage 2 的 body 注册复用既有 slot 机制，刻意不造第二套组件模型。' },
];

export const DATAFLOWS = [
  { id: 'remote-call', name: '🆕 一次工具调用怎么跑到另一台机器（0.4.0）', desc: '目标在所有策略之前定死；沙箱跟着走；断线后绝不重放。', steps: [
    { moduleId: 'exec-host', label: '用户在侧边栏选「其他机器上的文件夹」：允许名单里只写这一台', type: 'input' },
    { moduleId: 'core-spine', label: '模型调 bash；参数快照冻结后，resolveHost 读会话当前主机并核对名单', type: 'decision' },
    { moduleId: 'core-spine', label: '工具没声明 host，或主机不在名单 → 直接失败，不进审批', type: 'decision' },
    { moduleId: 'interaction', label: '审批、守卫看到的是同一个只读 exec.host，提示里写明哪台机器', type: 'process' },
    { moduleId: 'exec-host', label: '首次连接：核对主机密钥 → 装 Node 与守护进程 → 核对摘要后启动', type: 'process' },
    { moduleId: 'sandbox', label: '远端按会话的沙箱模式用 bwrap 包住命令；没有 bwrap 就拒绝', type: 'process' },
    { moduleId: 'exec-host', label: '结果回到本机；中途断线则报「结果未知」，已发出的绝不重放', type: 'output' },
  ]},
  { id: 'im-message', name: '🆕 聊天里的一句话怎么变成 agent 的工作（0.4.0）', desc: '先落盘再确认；回复要 agent 自己决定发。', steps: [
    { moduleId: 'im', label: '飞书 / QQ 经 WebSocket 长连接推来消息（dsh 主动外连，无需公网入口）', type: 'input' },
    { moduleId: 'im', label: '去重 → 匹配接纳规则 → 消息记录与去重记录都落盘，才向平台确认', type: 'storage' },
    { moduleId: 'im', label: '斜杠命令优先截走；没 @ 机器人的群消息只存不处理', type: 'decision' },
    { moduleId: 'core-spine', label: '投递进这个机器人唯一的会话，默认 steer：正忙就插到下一步', type: 'process' },
    { moduleId: 'core-spine', label: 'agent 干活；普通回复留在会话里，不发到聊天', type: 'process' },
    { moduleId: 'im', label: 'agent 调 im_reply → 核对聊天仍被接纳 → 发送，结果分确认 / 失败 / 不确定 / 部分', type: 'output' },
  ]},
  { id: 'turn', name: '一次对话 turn 的完整旅程', desc: '从浏览器输入到 UI 渲染：所有中间态都落 append-only 会话日志。', steps: [
    { moduleId: 'client-kernel', label: '用户输入 → connection RPC → agent.followup(msg)（入队+唤醒）', type: 'input' },
    { moduleId: 'host-rpc', label: 'Typert 网关解析 agentId → 派发给活 Agent 句柄', type: 'process' },
    { moduleId: 'core-spine', label: 'turn/start → inbox.claim → systemPrompt.assemble → agent/pre-step waterfall（可改写/拒绝）', type: 'process' },
    { moduleId: 'core-spine', label: 'step/start → user/message 落日志 → deriveMessages() 从日志派生历史', type: 'process' },
    { moduleId: 'llm', label: 'agent/request → llm/stream → assistant/chunk* 逐 token 落日志 → assistant/message', type: 'process' },
    { moduleId: 'core-spine', label: 'tool/call → 工具管线（见另一条流）→ tool/result', type: 'process' },
    { moduleId: 'session', label: 'turn/end 落日志；持久化/投影/标题/遥测各自订阅事件流', type: 'storage' },
    { moduleId: 'client-ui', label: 'session/event 折叠为 Chat 节点 → keyed slot 渲染（live 与回放同路径）', type: 'output' },
  ]},
  { id: 'toolpipe', name: '一次工具调用的守卫管线', desc: '策略与能力解耦：沙箱/权限/hook 横跨所有工具族，工具本体零感知。', steps: [
    { moduleId: 'core-spine', label: 'tool/call 先落日志；参数无损 JSON 快照 + deepFreeze（身份保护）', type: 'input' },
    { moduleId: 'interaction', label: 'tools/pre-execute waterfall：allow / deny / ask（ask → ctx.approval，一次性，fail-closed）', type: 'decision' },
    { moduleId: 'core-spine', label: '单调守卫 guards：只能否决或弃权，后来者不可推翻', type: 'decision' },
    { moduleId: 'sandbox', label: 'tools/execute 环绕派发（超时/重试/指标）；沙箱执行器包装 argv', type: 'process' },
    { moduleId: 'fs', label: '工具本体 execute()：fs 变更过 fs/write-intent 门；自有事件落日志', type: 'process' },
    { moduleId: 'core-spine', label: 'tools/post-execute（改写/拦截/附加上下文）→ 外层规范化（throw→isError）→ finalizeContent → tools/result', type: 'process' },
    { moduleId: 'session', label: 'tool/result 落日志（meta 承载 UI 卡片回放数据）', type: 'storage' },
  ]},
  { id: 'boot', name: '启动组合：从命令到插件树', desc: '整棵运行时树 = 空根 + 一摞补丁；任何一层都能用 id 替换任意行。', steps: [
    { moduleId: 'cli-boot', label: 'dsh web → 分层 .env → composeProfile（修复 node_modules 符号链接、重写空根）', type: 'input' },
    { moduleId: 'bundles', label: '按序叠补丁：base → web-app → profile patch → 家目录 patch → --patch 覆盖', type: 'process' },
    { moduleId: 'cordis-vendor', label: 'boot()：new Context → 挂 Loader → mountRootInclude（一个 include 根 + 全部补丁）', type: 'process' },
    { moduleId: 'cordis-vendor', label: 'Fiber 纪元机制按 inject 依赖自动排序激活 130+ 包', type: 'process' },
    { moduleId: 'cli-boot', label: 'loader.await() → auditStartupEntries：7 个必需条目失败才中止，其余只 warn（0.2.0 变更）', type: 'decision' },
    { moduleId: 'bundles', label: '会话创建时 agent-presets 再按 preset 组合 agent 面插件树（isolate 领域）', type: 'output' },
  ]},
  { id: 'browser-boot', name: '浏览器引导与 RPC 通路', desc: '浏览器里跑同一个 Loader；哪些插件进浏览器由宿主 yml 决定。', steps: [
    { moduleId: 'host-rpc', label: 'frontend-static 渲染 index 时注入 __DSH_BOOT__（宿主扫描 dsh.client 生成的图）', type: 'input' },
    { moduleId: 'client-kernel', label: 'AppWebEntry：构建模块表 → 挂 Loader → loader.internal = 模块表（关键一步）', type: 'process' },
    { moduleId: 'client-kernel', label: '每 graph 行 loader.create({name}) → fail-loud 巡检（缺服务的 PENDING 行报出确切缺口）', type: 'process' },
    { moduleId: 'host-rpc', label: 'connection：/api POST 一元调用 + events.mux/events.host 双下行 WS', type: 'process' },
    { moduleId: 'client-ui', label: 'Chat 节点定义折叠 session/event → keyed slot 渲染各业务行', type: 'output' },
  ]},
  { id: 'team', name: '🆕 Agent Team 一次协作回合（rc.8）', desc: '日志先于现实：provisioning 快照先落盘、子代理后启动；信箱两段式事务；等待靠状态边不靠轮询。', steps: [
    { moduleId: 'agent-team', label: 'Lead 调 spawn_teammate("researcher")：先 append+flush team/member{provisioning} 快照', type: 'input' },
    { moduleId: 'subagent', label: 'startContinuable({childId: 预留id}) 启动 continuable 子代理 → 回填 active/failed 终态', type: 'process' },
    { moduleId: 'agent-team', label: 'teammate 调 team_task_create/claim（CAS：expectedRevision 不符即拒）干活', type: 'process' },
    { moduleId: 'agent-team', label: 'send_message → team/message/queued 先落盘 → target 记录后补 delivered 回执（进程内重试+去重）', type: 'process' },
    { moduleId: 'agent-team', label: 'Lead wait_agent 等下一条 roster/mailbox/task/status 边（无活跃对端立即返回 no-progress）', type: 'decision' },
    { moduleId: 'session', label: '崩溃恢复：queued−delivered 重试投递；未终结 provisioning 与子会话对账（三证齐全才转 active）', type: 'storage' },
    { moduleId: 'agent-team', label: 'Lead 检查最终 diff + 跑测试后汇总作答（writeScopes 只警告，集成边界在 Lead）', type: 'output' },
  ]},
  { id: 'webhook-flow', name: '🆕 外部事件 → Agent 会话（0.1.2）', desc: '验签在解析之前；followup 插入收件箱就是提交点，之后运行时不再参与。', steps: [
    { moduleId: 'webhook', label: 'POST /github（独立端口/独立 webServer 实例，isolate 只隔离 webServer）', type: 'input' },
    { moduleId: 'webhook', label: '读有界原始 body → 逐请求解析密钥 → HMAC-SHA256 验签（**在 JSON.parse 之前**）', type: 'decision' },
    { moduleId: 'webhook', label: '才 JSON.parse + snapshotJsonValue → dispatch(delivery) 同步派发 → 立刻 202', type: 'process' },
    { moduleId: 'webhook', label: '规则 run() 返回请求 → workspaceRegistry.create → agents.create（挂 preset）', type: 'process' },
    { moduleId: 'core-spine', label: 'attachSession 先于任何 prompt → 设权限预设 → 改标题 → followup() 插入收件箱＝提交点', type: 'output' },
    { moduleId: 'client-ui', label: '会话像手工开的对话一样出现在 Web UI 的 Workspace 下（无第二套自动化 UI）', type: 'output' },
  ]},
  { id: 'browser-only', name: '🆕 整个 harness 跑进浏览器（0.1.2）', desc: '同一份 web profile 配置逐字节跑在 Web Worker 里；替换的是模块，不是插件。', steps: [
    { moduleId: 'webworker', label: '打包器构建期做 pack lowering（ESM→CJS + AsyncLocalStorage 协议），产出 gzip ustar 镜像', type: 'input' },
    { moduleId: 'webworker', label: 'createWorkerHost() 同步返回（先能收 postMessage）→ start() 边下边解镜像进 MemoryVfs', type: 'process' },
    { moduleId: 'webworker', label: '校验 LOWERING_VERSION（旧转换器降级的镜像直接拒）→ 装 process 全局 + 模块代理表', type: 'decision' },
    { moduleId: 'cordis-vendor', label: '用镜像里那份 app-boot 启动：hostCtx.loader.internal = loader.internal', type: 'process' },
    { moduleId: 'shell-exec', label: 'spawn 启子 Worker 当进程：SIGKILL 能中断死循环（协作式解释器做不到）', type: 'process' },
    { moduleId: 'sandbox', label: 'landlock-run 解析为虚拟可执行文件，逐调用授权——但明说是 VFS 边界不是内核 Landlock', type: 'decision' },
    { moduleId: 'webworker', label: 'postMessage 隧道说 HTTP：合成 Request 喂给假 node:http 捕获的真路由表', type: 'output' },
  ]},
  { id: 'delegate', name: '子代理委托与外部协议闭环', desc: '一个接缝六种传输；dsh 可以驱动另一个产品的 agent。', steps: [
    { moduleId: 'core-spine', label: '模型调 subagent 工具（tool-subagent 暴露一个配置好的 provider）', type: 'input' },
    { moduleId: 'subagent', label: 'ctx.subagents 选传输：spawn/fork 同进程 · acp/codex/claude-code 子进程 · dsh-sdk 远程', type: 'decision' },
    { moduleId: 'shell-exec', label: '外进程后端经 ctx.subprocess 生成子进程（进程树生命周期归它管）', type: 'process' },
    { moduleId: 'sdk-protocols', label: '子代理若是 ACP/SDK 对端：走协议桥，回执/事件流回传', type: 'process' },
    { moduleId: 'jobs', label: '委托注册进 ctx.jobs；tool-jobs 可读取/杀死；结果作为 tool/result 回主会话', type: 'output' },
  ]},
];

export const TECH = [
  { name: 'TypeScript (strict)', category: '语言', side: '全栈', desc: '全仓 strict + noImplicitAny；每文件 100% 覆盖率门禁；ESM everywhere。', tags: ['esm', 'strict'] },
  { name: 'Node.js ^22.19 || >=24', category: '语言', side: '宿主', desc: '运行时基线；node:sqlite、worker_threads、vm 均有使用。', tags: [] },
  { name: 'Python 3', category: '语言', side: 'SDK', desc: 'Python SDK（pydantic 线上模型）+ 捆绑单文件 Node 运行时；rc.8 起 Code Mode 也有 Python 通道（python3 -I + fd3 帧协议）。', tags: ['pydantic', 'code-mode'] },
  { name: 'Cordis (vendored)', category: '框架', side: '宿主', desc: '插件/服务/事件/效果框架，仓库的地基；钉版本源码拷贝并带本地修改清单。', tags: ['plugin', 'di', 'events'] },
  { name: 'React 19 + Vite', category: '框架', side: '浏览器', desc: 'Web 客户端 UI；但组合与生命周期由浏览器端 Cordis 树主导，React 只是渲染绑定。0.4.0 升到 React 19.3，由 ui-react 插件统一提供。', tags: ['spa'] },
  { name: 'schemastery', category: '框架', side: '宿主', desc: '插件 Config 声明+校验+默认值+表单元数据（schema 即 UI）。', tags: ['validation'] },
  { name: 'Zod (Typert 生成)', category: '框架', side: '宿主', desc: 'Typert 编译期反射生成的 RPC 编解码器；apiproxy 双层校验。', tags: ['rpc', 'codegen'] },
  { name: 'pnpm workspaces', category: '工程', side: '全栈', desc: '441 功能包 / 475 workspace 成员（0.4.0-alpha.1 主线 e018ed8）；@deepseek-ai/dsh-<name> 命名，新实验包不再加前缀；peerDependencies 表达运行时依赖。', tags: ['monorepo'] },
  { name: 'Lexical', category: '框架', side: '浏览器', desc: '0.1.2 起的 Web 输入框内核：每会话一个编辑器（在 React 外创建）；引用 chip 是原子 DecoratorNode，NodeKey 即 occurrence 身份——让"字符串 diff 猜位置"类 bug 结构上不可表达。刻意不用 @lexical/react。', tags: ['editor'] },
  { name: 'Chrome DevTools Protocol', category: '协议', side: '宿主', desc: 'Inspector 用 CDP 把宿主+客户端挂进 DevTools；Worker 是唯一 CDP 端点（宿主主线程暂停时无法投递 Debugger.resume）。', tags: ['cdp', 'experimental'] },
  { name: 'Web Worker + MemoryVfs', category: '框架', side: '浏览器', desc: '0.1.2 实验：整棵插件树跑在 Worker 里；node:* 内建由模块代理表替换（fs 走内存 VFS，child_process 启子 Worker 当真进程）。', tags: ['browser', 'experimental'] },
  { name: '@octokit/webhooks', category: '协议', side: '宿主', desc: 'webhook-github 用它做 HMAC-SHA256 验签——在 JSON.parse 之前、对未经改动的原始 body 验。', tags: ['webhook'] },
  { name: 'vitest + 快照回放', category: '工程', side: '全栈', desc: 'keyless snapshot：录一次真 API 之后离线回放（llm-replay/llm-mock-server）；e2e 无 key 自跳过。', tags: ['testing', 'replay'] },
  { name: 'tsdown / tsx', category: '工程', side: '宿主', desc: 'tsc 出类型、tsdown 打运行时；源码启动走 tsx ESM hook（全链路必须保持 ESM）。', tags: ['build'] },
  { name: 'JSONL + SQLite', category: '存储', side: '宿主', desc: '会话持久化：0.2.0 删掉 SQLite 只剩 JSONL，0.2.3 以全新实现回归为可选 provider，0.4.0 改成每事件一行、可直接用 SQL 查——出厂默认仍是 JSONL，选用后首次打开自动从 JSONL 导入且保留源字节，反向无迁移路径。', tags: ['persistence', 'zstd'] },
  { name: 'OpenTelemetry', category: '存储', side: '宿主', desc: 'session-telemetry-otel：捕获、脱敏、交给一个后端，输出离开进程。', tags: ['telemetry'] },
  { name: 'sandbox-exec / landlock / Windows ACL', category: '安全', side: '宿主', desc: '三平台进程沙箱；landlock-run 是自研 Node addon（native/）。', tags: ['sandbox'] },
  { name: 'SSH + 自举守护进程', category: '安全', side: '宿主', desc: '上远端的两条路：ssh provider 换掉整个会话的执行世界；exec-host 按次调用送函数过去，首次连接自动装 Node 与守护进程。', tags: ['remote'] },
  { name: 'Satori（改写）', category: '协议', side: '宿主', desc: 'vendor/im：飞书、QQ、Telegram 适配层，MIT，按 dsh 需要重写，不能靠重新拷贝同步上游。', tags: ['im'] },
  { name: '共享 GPU 纹理', category: '框架', side: '桌面端', desc: 'macOS 用 Mach 端口、Windows 用 DuplicateHandle 搬纹理句柄；两端都有原生代码，因为 Electron 只认本进程的句柄。', tags: ['desktop', 'gpu'] },
  { name: 'Agent Client Protocol', category: '协议', side: '宿主', desc: 'ACP 服务端（编辑器对接）+ subagent-acp 客户端（驱动别的 agent）。', tags: ['acp'] },
  { name: 'MCP', category: '协议', side: '宿主', desc: 'dsh-mcp-client：每服务器一插件，发现工具 → ctx.tools.register()。', tags: ['mcp'] },
];

export const PATTERNS = [
  { name: '没观察到，就不当作已发生', cat: 'behavioral', desc: '显存没确认用完就不再写、消息没确认送达就报「不确定」、断线后已发出的请求绝不重放。三处互不相干的代码用同一条原则：结果未知时如实上报，不替用户猜。', modules: ['shared-texture', 'im', 'exec-host'] },
  { name: '所有权转移后清空自己的引用', cat: 'structural', desc: '把可写数据交给别人之后立刻 data = undefined，finally 里就能用「手里还有没有」判断该不该由自己关，不用另设标志位。', modules: ['session-data', 'core-spine'] },
  { name: '规则放在拥有事实的那一方', cat: 'architectural', desc: '「工作树里不能选远端」原先由主机策略插件去日志里按字符串猜，记录一改名规则就静默失效；后来搬到工作树插件自己身上，在唯一的入口否决。', modules: ['exec-host', 'working-dir'] },
  { name: '删功能，不删词汇表', cat: 'process', desc: '工作流工具、团队信箱都删了，它们写进用户日志的事件类型却留着，标成历史。功能可以退役，写进数据里的词不能。', modules: ['session-format', 'jobs', 'agent-team'] },
  { name: '按消费进度付费', cat: 'behavioral', desc: '朗读把回复切成约 30 秒一段，快听完才买下一段。控速放在唯一知道进度的浏览器，切段和凭据放在 Host，每次请求重新核对区间。', modules: ['modality'] },
  { name: '微内核 + 一切皆插件', cat: 'architectural', desc: '没有特权核心：模型适配器、工具注册表、会话日志、agent 循环本身都是插件，全部可从配置替换。扩展 = 在旁边挂插件。', modules: ['cordis-vendor', 'core-spine', 'cli-boot'] },
  { name: '能力接缝三角色', cat: 'architectural', desc: 'Service Definition / Provider / Consumer 缺一不叫接缝；换一个 provider 整个产品跟着走（E2B 搬迁执行世界、六种子代理传输）。', modules: ['shell-exec', 'fs', 'sandbox', 'subagent', 'llm'] },
  { name: '事件溯源（log-first）', cat: 'architectural', desc: 'append-only 会话日志是唯一事实源；模型历史、UI、恢复、遥测全部派生；压缩用 surface replace 而非删除。rc.8 的 Agent Teams 把协作状态（花名册/信箱/任务板）也放进同一条日志。', modules: ['core-spine', 'session', 'compaction', 'agent-team'] },
  { name: '物理/逻辑表示分离', cat: 'structural', desc: 'SQLite schema 20：磁盘上 1 行打包 1024 个 chunk（字典 Zstd），但逻辑事件流、seq 引用、回放语义一字不变。0.1.2 把同一手法用到线上：历史页传 records 判别联合，41 万事件压成 696 条记录（浏览器折叠 4682ms→276ms），而 ChunkRowEvent 永不进 SessionEventMap。', modules: ['session', 'host-rpc'] },
  { name: '模块层替换而非插件层分叉', cat: 'architectural', desc: '把整个 harness 搬进浏览器时，替换的是 node:* 模块身份而不是能力插件——于是 fs-local/subprocess-local/bash-sandbox/chokidar/landlock-run 全部原样运行，平台差异被压进一张 MODULE_PROXIES 表。接缝设计的终极回报。', modules: ['webworker', 'cordis-vendor'] },
  { name: '拒绝发明身份', cat: 'structural', desc: 'Cordis 的 Context 没有 id，Inspector 就不给它造一个——改用嵌套结构表达父子关系。同理五种身份（Fiber uid / 对象引用 / BackendNodeId / NodeId / RemoteObjectId）刻意不统一，因为所有者与生命周期都不同。', modules: ['inspector'] },
  { name: '克制的接缝', cat: 'architectural', desc: 'webhook 运行时只有两个方法、唯一内建动作是建一个普通会话，并承诺"执行记录/重试定时器/去重表/完成事件"持续缺席（有源码审计守着）。诚实地不长成任务引擎，把幂等与完成通知留给部署。', modules: ['webhook'] },
  { name: '分层配置补丁', cat: 'architectural', desc: '产品 = 空根 + bundle/profile/home/--patch 逐层补丁；每行有稳定 id，任何层可替换任意行。', modules: ['cli-boot', 'bundles', 'examples'] },
  { name: '同构插件树', cat: 'architectural', desc: '浏览器复用同一个 vendored Loader（loader.internal=浏览器模块表）；前端壳零组合决策。', modules: ['client-kernel', 'cordis-vendor'] },
  { name: 'Waterfall 中间件', cat: 'behavioral', desc: '共享 args 数组 + 尾部 next 的环绕链；调 next 委托、不调短路。全部策略点（pre-step/pre-execute/llm-stream）的底层机制。', modules: ['cordis-vendor', 'core-spine', 'interaction'] },
  { name: '效果/析构器（RAII）', cat: 'behavioral', desc: '每个注册经 ctx.effect/ctx.on 且有 disposer；插件树=effect 树，任何子树可干净卸载——HMR 与自修改的安全前提。', modules: ['cordis-vendor', 'extensions'] },
  { name: '纪元驱动重载', cat: 'behavioral', desc: '依赖服务的提供者 fiber uid 拼成纪元串；提供者换人/消失=纪元变化=消费者自动 reload/unload，一个机制两种语义。', modules: ['cordis-vendor'] },
  { name: '单调守卫', cat: 'behavioral', desc: '守卫只能否决或弃权、后来者不可推翻；concludeTurn 同为单调标记。用于不可绕过的不变量（plan mode 禁写）。', modules: ['core-spine', 'goal-plan'] },
  { name: 'Fail-closed 审批', cat: 'behavioral', desc: 'approval/request 无应答者=拒绝；误配置在加载时炸响；未识别事件拒绝重建会话。系统性的"宁可拒绝不可读坏"。', modules: ['interaction', 'session', 'cli-boot'] },
  { name: '声明合并扩展', cat: 'structural', desc: 'SessionEventMap / ContentBlockMap / ChatNodeDataMap / SlotMap 全靠 TS declaration merging 开放扩展——类型安全的开放词汇表。', modules: ['core-spine', 'client-ui'] },
  { name: 'Branded 不透明 id', cat: 'structural', desc: '跨界 id（SessionId/CallId/WorkspaceId）一律 Branded<B>，编译期防串；零运行时成本。', modules: ['support', 'core-spine'] },
  { name: '值与话术分离', cat: 'structural', desc: '工具返回规范 JSON 值（Code Mode 的 API），output.render 才是给模型的话术；UI 卡片是纯函数展示，回放安全。', modules: ['core-spine', 'client-ui'] },
  { name: '引用-值分离（凭证）', cat: 'structural', desc: '配置携带 secret 引用、provider 持值、消费者按操作解析——轮换即时生效且值不进日志。', modules: ['storage-config'] },
  { name: '编译期反射 RPC（Typert）', cat: 'structural', desc: '@Remote 装饰器 + ts.Program 分析生成调用描述符与 Zod 编解码；复杂宿主对象经 Lookup 翻译（Agent→agentId），不过线。', modules: ['host-rpc'] },
  { name: 'CQRS 式投影', cat: 'structural', desc: '投影单元把事件流折成 UI 状态并缓存检查点；冷读=缓存行+尾部回放，会话列表不加载全日志。', modules: ['session', 'client-ui'] },
  { name: 'Name-Only Registry', cat: 'architectural', desc: '当有 N 个后端但还没有消费者需要在它们之间可替换时，接缝只做「排他占坑」，不定义共享操作 API。ctx.browserUse 全部只有 32 行。配套四条约定：同名也拒、返回 effect disposer、清理期间保留注册、用一个 grouped effect 保证先停工具再释放。', modules: ['modality'] },
  { name: '机器化兼容性治理', cat: 'process', desc: '把「这算不算破坏性变更」从人肉 review 变成机器分类 + 人工举证：每个持久化根一条链表（previous → after 摘要哈希），固定兼容性规则表推断最低决策，--decision 是受检查的断言而非声明。比较完全本地化，不依赖 Git 引用或网络。', modules: ['session-format'] },
  { name: '有状态流式 Stage 迁移', cat: 'structural', desc: '相邻版本迁移本来就有状态，就把它显式建模成 Stage：每次恢复新建、绝不跨会话共享，通过同步 emitEvent/emitRun 直连下一级。配合惰性 expand() 让打包 run 直达折叠边，把 116MB 日志从 OOM 救回 6.2 秒。', modules: ['session-format'] },
  { name: '默认关闭靠依赖图', cat: 'process', desc: '高风险能力的「默认不启用」不写在 README 里，而是变成依赖图上的机器可验证约束：正式包禁止在任何依赖字段点名 experimental 包，CI 连传递安装、运行时 import、已发布组合一起查。文档会腐烂，CI 不会。', modules: ['modality', 'plugin-lifecycle'] },
  { name: 'volatile 配置引用', cat: 'structural', desc: 'schema 可返回 Volatile<T>；Loader 对只涉及 volatile 字段的配置变更直接写进运行中的引用、不重启 fiber，并发 loader/volatile-update 通知宿主。普通字段变更仍走重挂生命周期。', modules: ['cordis-vendor', 'plugin-lifecycle'] },
  { name: '用看不见代替被拒绝', cat: 'behavioral', desc: '能力对某会话不可用时，不是调用后报错，而是三层组合：ctx.tools.restrict 摘掉目录项 + 拦 system-prompt/assemble 删掉段落 + tools/execute 兜底。对模型而言该能力从未存在，不浪费 token 重试。', modules: ['modality'] },
];

// 模块 id → 清单 JSON 名列表（文件数 = 各清单长度之和）。清单由 gen-inventory.mjs 生成。
export const FILE_MAP = {
  'cli-boot': ['apps-cli', 'boot'],
  'bundles': ['bundle', 'preset'],
  'cordis-vendor': ['vendor'],
  'core-spine': ['core'],
  'llm': ['llm'],
  'compaction': ['compaction', 'context'],
  'fs': ['fs'],
  'shell-exec': ['shell', 'subprocess', 'terminal'],
  'sandbox': ['sandbox', 'native'],
  'code-lsp': ['lsp'],
  'skill': ['skill'],
  'subagent': ['subagent'],
  'agent-team': ['team'],
  'webworker': ['experimental-webworker'],
  'inspector': ['experimental-inspector'],
  'webhook': ['experimental-webhook'],
  'exec-host': ['experimental-exec-host'],
  'im': ['experimental-im'],
  'shared-texture': ['shared-texture'],
  // experimental-layer 就是这一层本身。plugin-market / working-dir / session-data
  // 的包散落在 boot、client-ui、util、session 等既有分组内，映射过去会让同一批文件
  // 在两个模块下各算一次，所以刻意不给它们 FILE_MAP（文件数显示为空，而不是虚高）。
  'experimental-layer': ['experimental-rest'],
  'connector': ['connector', 'mcp'],
  'jobs': ['jobs'],
  'goal-plan': ['goal', 'plan', 'todo', 'schedule', 'guard'],
  'web-capability': ['web', 'spill'],
  'interaction': ['interaction', 'feedback', 'deliverables'],
  'session': ['session-pkg', 'session-query'],
  'storage-config': ['storage', 'settings', 'credentials', 'identity', 'attachment', 'workspace'],
  'host-rpc': ['host', 'api', 'typert'],
  'sdk-protocols': ['sdk', 'acp', 'mcp', 'python'],
  'extensions': ['extensions'],
  'examples': ['snapshots'],
  'support': ['util', 'test-support', 'benchmarks'],
  'client-kernel': ['client-kernel', 'apps-web'],
  'client-ui': ['client-ui'],
  'session-format': ['session-pkg'],
  'ptc-runtime': ['ptc-runtime'],
  'ssh-remote': ['ssh'],
  modality: ['browser-use', 'document'],
  'cua-translation': ['computer-use'],
  account: ['account'],
  'plugin-lifecycle': ['boot'],
  telemetry: ['telemetry'],
  'sidebar-right': ['client-ui'],
};

// 模块 id → 关键源码片段（真实文件、真实代码；供"关键源码"标签页渲染）。
export const SNIPPETS = {
  'exec-host': [
    { title: "一次调用落到哪台机器：根调用问策略，嵌套调用继承", file: 'packages/core/tools/src/pipeline.ts:283-294', lang: 'ts',
      note: "在所有策略和审批之前就定死，只算一次。没声明 host 的工具遇到远端目标直接失败，不会悄悄改在本机跑。",
      code: `private resolveCallHost(exec: ToolExecutionInput, definition: ToolDefinition): ToolHostTarget | undefined {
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
}` },
    { title: "远端的命令也要进沙箱，进不去就拒绝", file: 'packages/experimental/exec-host/src/sandbox.ts:206-217', lang: 'ts',
      note: "会话的沙箱模式原样带到远端。那台机器没有可用的 bwrap，就抛 SANDBOX_UNAVAILABLE，不会退化成无约束执行。",
      code: `export function confinedExec(argv: readonly string[], run: RunSandbox): ConfinedCommand | undefined {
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
}` },
  ],
  'im': [
    { title: "接纳规则：空名单等于放行所有人", file: 'packages/experimental/im/src/intake.ts:782-796', lang: 'ts',
      note: "整套授权就落在这两个小函数上。手填密钥建的机器人默认 users 为空，也就是所有能联系到它的人都能指挥 agent。",
      code: `export function admitsChat(source: ImSourceConfig, bot: string, chat: ChatRef): boolean {
  if (source.bot !== '*' && source.bot !== bot) return false
  if (allows(source.chats, chat.id)) return true
  return chat.type === 'thread' && chat.parent !== undefined && allows(source.chats, chat.parent.id)
}

/**
 * Whether one allowlist admits a platform id; an absent or empty list admits anything.
 * @param list - configured ids of a source's \`chats\` or \`users\`, or undefined when not configured.
 * @param value - the platform id to test (a chat id or a user id).
 * @returns true when the list admits the value.
 */
export function allows(list: readonly string[] | undefined, value: string): boolean {
  return list === undefined || list.length === 0 || list.includes(value)
}` },
    { title: "只有对机器人说的话才触发 agent，而且只投一次", file: 'packages/experimental/im/src/dispatcher.ts:107-117', lang: 'ts',
      note: "addressed 指私聊或 @ 了它。deliveredTo 是第二道去重：平台重发同一条消息，直接返回上次的结果。",
      code: `async handle(event: ImMessageEvent): Promise<ImOutcome> {
  const { message } = event
  if (message.sender.self || !message.addressed) return { kind: 'ignored' }
  const record = await this.ensure(event)
  const prior = this.sessions.deliveredTo(this.key, message.key)
  if (prior !== undefined) return { kind: 'handled', by: DISPATCHER_OWNER, sessions: [prior] }
  await event.deliver(record.sessionId, {
    mode: this.config.delivery, media: true, header: chatHeader(message.chat),
  })
  return { kind: 'handled', by: DISPATCHER_OWNER, sessions: [record.sessionId] }
}` },
  ],
  'session-data': [
    { title: "创建、恢复、fork 汇成一条路", file: 'packages/core/agent-loop/src/index.ts:460-482', lang: 'ts',
      note: "注意 data = undefined 那行：所有权交出去后立刻清掉自己的引用，finally 里就能用「手里还有没有」判断该不该由自己关。",
      code: `private async startAgent(ownerCtx: Context, request: AgentStartRequest): Promise<AgentHandle> {
  const { ctx } = this.runtime
  const { signal, setup, agentOptions = {} } = request
  const resume = request.kind === 'resume'
  let data: SessionData | undefined = request.kind === 'data' ? request.data : await this.acquireSessionData(ownerCtx, request)
  try {
    if (signal?.aborted) throw creationAborted(data.header.id, signal.reason)
    using preparation = SessionPreparation.create(ctx.sessions.prepare(data, { mode: resume ? 'restore' : 'create' }))
    if (resume) await data.flush()
    const owned = data
    data = undefined // initializeAgent owns rollback and teardown from here.
    return await this.initializeAgent(ownerCtx, {
      session: preparation.session,
      data: owned,
      agentOptions,
      setup,
      signal,
      source: resume ? 'resume' : 'startup',
    })
  } finally {
    if (data) await closeWriter(ctx, data)
  }
}` },
  ],
  'shared-texture': [
    { title: "能力是现查的，不缓存", file: 'apps/desktop/src/shared-texture/presenter.ts:151-158', lang: 'ts',
      note: "GPU 进程崩过几次后 Chromium 会改用软件合成，能力随时可能消失，所以每次都重新判断，并给出具体原因。",
      code: `private support(): { reason: string } | { bindings: SharedTextureIngressBindings } {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return { reason: 'unsupported-platform' }
  if (!app.getGPUFeatureStatus().gpu_compositing.startsWith('enabled')) return { reason: 'gpu-compositing-disabled' }
  if (typeof sharedTexture.subtle.importSharedTexture !== 'function') return { reason: 'electron-shared-texture-unavailable' }
  const bindings = this.loaded()
  if ('error' in bindings) return { reason: \`ingress-unavailable: \${bindings.error.message}\` }
  return { bindings: bindings.native }
}` },
  ],
  'session-format': [
    {
      title: '版本常量与「何时递增」的判据',
      file: 'packages/core/session/src/types.ts:74-89',
      lang: 'ts',
      note: '四条规则值得单独记：单调整数无 major/minor；判据挂在写入器而非读取器；「能解析不报错」不等于正确；拿不准就递增——因为代价不对称，漏一次递增会让旧 runtime 静默读错新日志。',
      code: `/**
 * The version is a single monotonic integer with no major/minor split. Whether
 * a bump is needed is decided by what the WRITER emits, never by what a newer
 * reader can accept: bump exactly when an older runtime could no longer handle
 * a new log with full semantic correctness ("parses without error" is not
 * correctness — silently skipping content that shapes reconstruction is a
 * wrong read). Only structural changes reach that bar: the header shape, the
 * SessionEvent envelope, core event semantics, or the surface mechanism.
 * Adding an ordinary event type does not bump — the per-event
 * ignorable guard covers vocabulary growth instead. When in doubt, bump.
 */
export const SESSION_FORMAT_VERSION = 4` },
    {
      title: '节奏数据搬家：dt 还在，只是换了位置',
      file: 'packages/llm/llm/src/assistant-stream.ts:20-47',
      lang: 'ts',
      note: 'time0/index/dt/texts/args 字段名一个没变，但从「顶层物理行 + data 子对象」搬进了 assistant/message.data.stream[]。第 4 个变体 chunk 承载 accumulator 从不打包的非 delta chunk。任何直接解析 session.jsonl 的工具都要按这个改读法。',
      code: `export type AssistantStreamRecord =
  | {
    readonly type: 'text-chunks'
    readonly time0: number
    readonly index: number
    readonly dt: readonly number[]
    readonly texts: readonly string[]
  }
  | { readonly type: 'reasoning-chunks'; /* 同上 */ }
  | {
    readonly type: 'tool-call-chunks'
    readonly time0: number
    readonly index: number
    readonly dt: readonly number[]
    readonly id: ToolCallId
    readonly name?: string
    readonly args: readonly string[]
  }
  | { readonly type: 'chunk'; readonly time: number; readonly chunk: StreamChunk }` },
  ],
  'plugin-lifecycle': [
    { title: "fail-loud 的边界：只有必需条目能中止启动", file: 'packages/boot/app-boot/src/index.ts:1055-1067, 1308-1323', lang: 'ts',
      note: "名单是「缺了它，进程活着也没有意义」的那些。0.4.0 起凭据库进了名单：凭据文件写坏会直接启动失败，而不是假装启动成功。其余条目失败只告警。",
      code: `const requiredStartupEntryIds = new Set<string>([
  'agent-loop',
  'credentials',
  'tool-registry-native',
  'tool-registry-ptc',
  'webserver',
  'web-runtime',
  'modules',
  'connection',
  'headless-runner',
  'acp',
  'sdk-jsonrpc-server',
])
// …
export async function auditStartupEntries(
  ctx: Context,
  binName: string,
  warn: (line: string) => void = line => void process.stderr.write(line),
): Promise<void> {
  const failures = await inactiveEntries(ctx)
  const required = new Set(failures.filter(failure => (failure.entry !== undefined && failure.entry === bootstrapIncludes.get(ctx))
    || requiredStartupEntryIds.has(failure.id)))
  if (required.size > 0) {
    throw new StartupError(startupDiagnostic(binName, failures, required), failures.map(failure => ({
      id: failure.id, module: failure.name, required: required.has(failure),
      fiberState: failure.entry?.fiber?.state, outcome: failure.outcome,
    })))
  }
  if (failures.length > 0) warn(activationDiagnostic(binName, failures))
}` },
  ],
  'ptc-runtime': [
    { title: "沙箱边界：与 Bash 同一个 provider，不可用则 fail closed", file: 'packages/ptc-runtime/ptc-runtime-node/src/worker.ts:306-316', lang: 'ts',
      note: "除非会话本来就是完全权限，否则启动命令必须先过 ctx.sandbox.confine。约束不了就抛错，不会退化成无约束执行。",
      code: `private async start(cwd: string): Promise<void> {
  const executable = await this.ctx.subprocess.resolveExecutable(this.config.launch.executable, undefined, this.controller.signal)
  if (this.closed) return
  const packaged = this.config.launch.kind === 'embedded'
  const heapFlag = \`--max-old-space-size=\${this.config.maxOldGenerationSizeMb}\`
  const argv = [executable, ...packaged ? [] : [heapFlag],
    ...bootstrapArgs(this.ctx.fs, this.config.launch, this.config.maxMessageBytes)]
  const policy = this.policy
  this.confined = policy.mode === 'danger-full-access' ? undefined : await this.ctx.sandbox.confine(argv, { ...policy, mode: policy.mode }, this.controller.signal)
  // oxlint-disable-next-line typescript/no-unnecessary-condition -- Confinement may yield while disposal closes the process.
  if (this.closed) return` },
  ],
  'ssh-remote': [
    {
      title: 'POSIX 不是「顺便只支持 Linux」，是设计前提',
      file: 'packages/ssh/ssh/src/index.ts:73-80',
      lang: 'ts',
      note: '这个设计刻意不引入 isRemote 这类元数据标志——「执行世界靠 provider 本身描述，路径规范化由文件真正所在的文件系统来做」。要让「无标志」成立，两端路径语义必须一致，所以连本地客户端都必须是 POSIX。',
      code: `constructor(ctx: Context, config: Config) {
  super(ctx, 'ssh')
  if (process.platform !== 'linux' && process.platform !== 'darwin') throw new Error('SSH runtime requires a POSIX client')
  this.config = z.object({
    host: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.@-]*$/),
    node: z.string().startsWith('/'), helper: z.string().startsWith('/'),
    helperHash: z.string().regex(/^[0-9a-f]{64}$/),
    workspace: z.string().startsWith('/'), ...
  })` },
  ],
  modality: [
    { title: "朗读：快听完了，才去买下一段", file: 'packages/experimental/client-ui-read-aloud/src/client/reader.ts:227-236', lang: 'ts',
      note: "合成按字符计费，控速放在浏览器，因为只有它知道播放到哪了。失败时 next 停在出错的那段，重试不重复付费。",
      code: `plan ??= await this.ports.plan(target, run.abort.signal)
if (plan.segments.length === 0) failure = 'no-text'
for (const segment of plan.segments.slice(next)) {
  await this.playedDownTo(run, plan.dispatchBelowMs)
  if (run !== this.current) return
  const request: SegmentRequest = { ...target, seq: plan.seq, voice: plan.voice, ...segment }
  if (!await this.receive(run, this.ports.synthesize(request, run.abort.signal), plan.sampleRate)) return
  // Counted only once the segment was received in full, so a failure leaves \`next\` at the failed segment.
  next++
}` },
    { title: "语音输入的自动选择：发生在录音之前", file: 'packages/experimental/speech-to-text/src/index.ts:155-163', lang: 'ts',
      note: "默认 auto，有 DeepSeek 凭据就选云端。选择在录音前完成，失败后绝不换另一家，所以不违反「本地失败不授权上传」。",
      code: `private selection(): SpeechSelection {
  const language = this.savedLanguage(), choice = this.config.defaultProvider.get()
  if (choice !== AUTO) return { mode: 'explicit', providerId: choice as SpeechProviderId, language }
  const registered = this.config.autoOrder.flatMap(id => this.providers.get(id as SpeechProviderId)?.provider ?? [])
  const phase = (provider: SpeechProvider) => provider.preparation?.snapshot().phase ?? 'ready'
  const chosen = registered.find(provider => RECORDABLE.has(phase(provider)))
    ?? registered.find(provider => !REFUSING.has(phase(provider))) ?? registered[0]
  return { mode: 'auto', providerId: chosen?.info.id ?? this.config.autoOrder[0] as SpeechProviderId, language }
}` },
    {
      title: '接缝可以只有 32 行：Name-Only Registry',
      file: 'packages/browser-use/browser-use/src/index.ts:15-46',
      lang: 'ts',
      note: '没有 Browser 对象、没有统一的 click()/navigate()、没有资源生命周期。因为当前没有消费者需要在 Playwright / DevTools / Stagehand 之间可替换，强行抽象只会把三种后端锁死。注意 providerName 的 JSDoc：「including while its resources are closing」——清理期间仍占坑，这是防并存的真正保险。',
      code: `/** Owns one optional provider registration in the shared browser-use service. */
export class BrowserUseRegistry extends Service {
  private registration: BrowserUseProviderName | undefined

  constructor(ctx: Context) { super(ctx, 'browserUse') }

  /** Name of the registered provider, including while its resources are closing. */
  get providerName(): BrowserUseProviderName | undefined { return this.registration }

  /**
   * Reserve the sole provider slot until the contribution is disposed.
   * A second registration fails even when it repeats the current name. Providers
   * must stop their tools and await owned work before releasing this registration.
   */
  register(name: BrowserUseProviderName): () => Promise<void> {
    if (this.registration !== undefined) {
      throw new Error(\`browser use provider "\${this.registration}" is already registered\`)
    }
    return this.ctx.effect(() => {
      this.registration = name
      return () => { this.registration = undefined }
    }, 'browserUse.register()')
  }
}` },
  ],
  'cordis-vendor': [
    { title: "waterfall：20 行看懂全部策略机制", file: 'vendor/cordis/src/events.ts:299-317', lang: 'ts',
      note: "调 next() 委托下游，不调就短路。每个监听器的 next 只能调一次。0.4.0 起会跳过派发途中被注销的监听器。",
      code: `waterfall(...args: any[]) {
  const [thisArg, hooks] = this._resolve('waterfall', args)
  const inner = args.pop()
  let index = 0
  const dispatch = () => {
    while (hooks[index]?.removed) index++
    const hook = hooks[index++]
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
` },
    { title: "emit：一个坏监听器不再拖垮后面的（0.4.0）", file: 'vendor/cordis/src/events.ts:242-258', lang: 'ts',
      note: "同步抛出的错误先收着，全部跑完再汇总成 AggregateError；返回的 promise 被拒绝，记到那个监听器自己的 logger。按错误类型 catch 的旧代码要改成读 error.errors。",
      code: `emit(...args: any[]) {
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
` },
    { title: 'mixin：ctx.on / ctx.plugin / ctx.effect 的来历', file: 'vendor/cordis/src/reflect.ts:219', lang: 'ts',
      note: 'ctx 上的"魔法方法"其实都是 mixin 出来的转发访问器——理解这四行，Context 的 API 表面就不神秘了。',
      code: `this.mixin('reflect', ['get', 'set', 'provide', 'accessor', 'mixin'])
this.mixin('fiber', ['runtime', 'effect'])
this.mixin('registry', ['inject', 'plugin'])
this.mixin('events', ['on', 'once', 'parallel', 'emit', 'serial', 'bail', 'waterfall'])` },
    { title: "!!js 表达式的求值：简单粗暴但被懒惰化约束", file: 'vendor/loader/src/config/utils.ts:3-23', lang: 'ts',
      note: "with + eval。安全性不靠表达式本身，靠求值时机：等这一行声明的注入都激活了才算，且配置来自用户自己的机器。",
      code: `// eslint-disable-next-line no-new-func
/** Evaluate a JavaScript expression against a loader context scope. */
export const evaluate = new Function('ctx', 'expr', \`
  with (ctx) {
    return eval(expr)
  }
\`) as ((ctx: object, expr: string) => any)

/** Recursively replace YAML \`!!js\` expression nodes with evaluated values. */
export function interpolate(ctx: object, value: any) {
  if (isJsExpr(value)) {
    return evaluate(ctx, value.__jsExpr)
  } else if (!value || typeof value !== 'object') {
    return value
  } else if (Array.isArray(value)) {
    return value.map(item => interpolate(ctx, item))
  } else {
    return valueMap(value, item => interpolate(ctx, item))
  }
}
` },
  ],
  'core-spine': [
    { title: '驱动器三相状态机', file: 'packages/core/agent-loop/src/agent.ts:38', lang: 'ts',
      note: '对外只有 running/idle 两态（maintenance 表现为 idle）。wakeRequested 是"闩存唤醒"：维护/中止期间到达的唤醒等收敛后重放。',
      code: `type Phase =
  | { kind: 'idle'; lastTurn: number }
  | { kind: 'maintenance'; abort: AbortController; lastTurn: number; wakeRequested: boolean }
  | { kind: 'running'; abort: AbortController; turn: number; step: number; wakeRequested: boolean }` },
    { title: '输入三通道：followup / steer / inject', file: 'packages/core/agent-loop/src/agent.ts:113', lang: 'ts',
      note: 'inject 不唤醒（空闲的 agent 保持空闲）——文件变更通知、技能内容、定时提醒都走它。唤醒消息不能加入已中止的活动：分类在插入收件箱之前捕获，防重入 cancel 重分类。',
      code: `send(message: UserMessage, target: InboxTarget, wakeup: boolean): void {
  const wakingAfterAbort = wakeup && this.phase.kind !== 'idle' && this.phase.abort.signal.aborted
  const resolvedTarget = wakingAfterAbort ? 'next-turn' : target
  this.inbox.splice(resolvedTarget, Infinity, 0, [message])
  if (wakeup) this.wakeDriver(wakingAfterAbort)
}
followup(input: UserMessage): void { this.send(input, 'next-turn', true) }
steer(input: UserMessage): void { this.send(input, 'next-step', true) }
inject(input: UserMessage): void { this.send(input, 'next-step', false) }` },
    { title: "一个 step：组请求 → 流式接收 → 请求结束决策", file: 'packages/core/agent-loop/src/agent.ts:466-466, 479-512', lang: 'ts',
      note: "0.4.0 起每次请求结束都会派发 agent/request-finish（以前只有失败才派发 request-error）。失败的尝试先落 assistant/attempt；成功的内容等这个事件返回之后才落日志。",
      code: `const request = this.buildRequest(config, preparedCall, assembly.tools, { turn, step }, startsRequestSeries, signal)
// …
  const stream = preparedCall?.stream(request) ?? this.loopCtx.llm.stream(request)
  signal.throwIfAborted()
  live.start()
  started = true
  for await (const chunk of stream) {
    signal.throwIfAborted()
    live.push(chunk)
  }
  const endTime = Math.max(startTime, Date.now())
  signal.throwIfAborted()
  const finish = live.finish
  if (finish.kind === 'error' || finish.kind === 'aborted') {
    live.settle(
      'assistant/attempt',
      () => this.session.append('assistant/attempt', { turn, step, stream: live.stream }).seq,
    )
  }
  action = await this.dispatch.waterfall(
    'agent/request-finish', {
      turn,
      step,
      attemptId: live.attemptId,
      config,
      reason: finish,
      ...live.usage === undefined ? {} : { usage: live.usage },
      startTime,
      endTime,
      retryPolicy: preparedCall?.retryPolicy,
      signal,
    },
    () => Promise.resolve<RequestFinishAction>(undefined),
  )
  signal.throwIfAborted()
} catch (error: unknown) {` },
    { title: "SessionEventMap：系统契约即事件词汇表", file: 'packages/core/session/src/types.ts:277-300', lang: 'ts',
      note: "声明合并可扩展。0.4.0 时仓库内共 66 种事件；格式版本仍是 4，但每多一种「读取时必需」的事件，旧版 dsh 就会拒绝打开含它的日志。",
      code: `/**
 * The merge-extensible, append-only source of truth for an agent interaction.
 * Message history is derived from this log. Every event is lossless JSON and
 * sequence numbers stay contiguous. Assistant attempt events embed their exact
 * compact raw streams so persistence stores one durable settlement per attempt.
 */
export interface SessionEventMap {
  /**
   * Opens turn \`turn\` before the loop claims queued input or runs pre-step.
   * Rejection, empty input, cancellation, or failure may close it with no
   * step; otherwise the following identified \`user/message\` event or batch
   * records the messages entering the step.
   */
  'turn/start': { turn: number }
  /**
   * Closes turn \`turn\` with the {@link TurnEndReason} that ended it. A turn
   * with no entered step has no \`step/start\` or \`step/end\`. The loop does not await a
   * flush at turn boundaries: \`dsh-session-checkpoint-policy\` owns the
   * per-request durability checkpoint, and consumers that read storage after
   * \`whenIdle()\` flush themselves. Success commits the turn; rejection is
   * reported live and does not prevent later work.
   */
  'turn/end': { turn: number; reason: TurnEndReason }
  /** Opens step \`step\` of turn \`turn\` — one model call plus the tool executions it requested. */` },
    { title: "工具执行的身份保护，以及目标主机", file: 'packages/core/tools/src/pipeline.ts:209-232', lang: 'ts',
      note: "参数先做无损 JSON 快照再深冻结，之后谁也改不了。0.4.0 起紧接着解析目标主机，在任何策略和审批之前定死，之后的审批、守卫、工具本体看到的是同一个值。",
      code: `try {
  const detached = snapshotJsonValue(exec.arguments)
  if (detached === undefined) {
    throw new TypeError('tool execution arguments must be losslessly JSON-serializable')
  }
  args = { value: deepFreeze(detached) }
} catch (error: unknown) {
  args = { error }
}
let host: ToolHostTarget | undefined
if (visible !== undefined && 'value' in args) {
  try {
    host = this.resolveCallHost({
      callId, rootCallId, name, signal, arguments: args.value,
      ...agent !== undefined ? { agent } : {},
      ...exec.toolStep !== undefined ? { toolStep: exec.toolStep } : {},
      ...parent !== undefined ? { parent } : {},
    }, visible)
  } catch (error: unknown) {
    refusal = { error }
    visible = undefined
    capturedFinalizer = undefined
  }
}` },
    { title: "被取消的流也要定稿已送达的前缀", file: 'packages/core/agent-loop/src/agent.ts:515-535', lang: 'ts',
      note: "用户点停止时，已经显示出来的文字不能凭空消失：落成一条带 interrupted 标记的 assistant/message，模型下一轮也看得到。",
      code: `if (signal.aborted) {
  const content = live.interruptedBlocks()
  if (content.length > 0) {
    live.settle('assistant/message', () => this.session.append('assistant/message', {
      turn,
      step,
      message: createAssistantMessage({
        content,
        source: {
          provider: request.provider,
          model: request.model,
          ...live.replayState === undefined ? {} : { replayState: live.replayState },
        },
      }),
      interrupted: true,
      ...live.usage === undefined ? {} : { usage: live.usage },
      stream: live.stream,
    }, { surfaceOp: 'append' }).seq)
  } else {
    live.settle(
      'assistant/attempt',` },
  ],
  'webworker': [
    { title: '唯一的平台分叉：一张模块代理表', file: 'packages/experimental/webworker-runtime/src/module-proxies.ts:18', lang: 'ts',
      note: '这段注释就是整个设计的宣言：替换的是模块身份，不是能力插件。所以 fs-local、subprocess-local、bash-sandbox、chokidar、landlock-run 全部原样运行——接缝设计的终极回报。',
      code: `/**
 * Module proxy table — the ONLY platform fork of the worker host. Every entry
 * replaces a Node builtin or an external npm package; workspace and vendored
 * modules are always mounted as-is. Keys are exact module specifiers.
 */
export const MODULE_PROXIES: Record<string, string> = {
  // VFS-backed real implementations.
  'node:fs': './node/builtin_modules/implemented/fs.ts',
  // …分类写在路径里：implemented/ = 真语义，mock/ = 结构占位
}` },
    { title: "用镜像里那份 app-boot 启动整棵树", file: 'packages/experimental/webworker-runtime/src/worker-host.ts:206-206, 220-229', lang: 'ts',
      note: "Worker 里没有另写一套启动器，直接 require 镜像里的 app-boot，跑的是和命令行同一段启动代码。",
      code: `const appBoot = require('@deepseek-ai/dsh-app-boot') as AppBootFace
// …
const { patches, profile, environment } = prepareProfile(appBoot, mounted, manifest, root, processShim.env)
const profileConfig = join(profile.dir, 'cordis.yml')
const ctx = await appBoot.boot(BIN_NAME, profileConfig, patches, async (hostCtx) => {
  hostCtx.provide('profileContext', profile)
  hostCtx.provide(DSH_LAUNCH_ENVIRONMENT_KEY, environment)
  installLogSink(hostCtx, require)
  // Package lookup without a runtime resolution: the Worker loader owns
  // module resolution, so only manifest lookup over the image applies.
  await hostCtx.plugin(appBoot.PluginPackages, {})
  cmdline.provideCmdline(hostCtx, {` },
    { title: '模拟到能骗过并发守卫：mtime 严格单增', file: 'packages/experimental/webworker-runtime/src/storage/memory.ts:457', lang: 'ts',
      note: 'dsh-fs-local 的陈旧写入守卫依赖 ino 与 mtimeMs，而内存写入常落在同一毫秒——时间戳相等就会让陈旧覆盖溜过去。这是"模拟一个平台"和"模拟到能骗过守卫"之间的差距。',
      code: `/** @returns A modification time strictly newer than one file node's current value. */
private touchNode(node?: FileNode): number {
  const previous = node?.mtimeMs
  const now = Date.now()
  return previous === undefined ? now : Math.max(now, previous + 1)
}` },
  ],
  'cua-translation': [
    { title: "桌面操作：0.4.0 起默认开启", file: 'packages/computer-use/cua/src/index.ts:678-683', lang: 'ts',
      note: "enabled 默认 true，系统鼠标键盘默认允许申请（仍要用户逐会话批准）。不打算用的机器，在 patch 里写 enabled: false。",
      code: `export const Config = Schema.object({
  enabled: Schema.boolean().default(true).volatile(),
  blockSystemInput: Schema.boolean().default(DEFAULT_BLOCK_SYSTEM_INPUT).volatile(),
  blockPreview: Schema.boolean().default(false).volatile(),
  blockAnimations: Schema.boolean().default(false).volatile(),
})` },
  ],
  'inspector': [
    { title: 'ctx.inspector 故意与 CDP 无关', file: 'packages/experimental/inspector/src/shared/service.ts:8', lang: 'ts',
      note: '只有两个成员，宿主与客户端两个面拿到同一个工厂产出的同一种服务。这个 CDP-无关的 reader 已进 tool-cordis 的 API 目录——模型写的动态插件能读它正在改的那棵插件树。',
      code: `/** Shared Host/Client service façade over the realm's source publisher. */
export interface InspectorService {
  /** Publish one JSON observation without waiting for Worker delivery. */
  publish(topic: string, payload: InspectorJsonValue, monotonicMs?: number): void

  /** Read-only Cordis topology queries independent of CDP sessions. */
  readonly cordis: CordisRuntimeTreeReader
}` },
    { title: 'Cordis 树的发现过程（一份内部结构教材）', file: 'packages/experimental/inspector/src/shared/cordis/collector.ts:149', lang: 'ts',
      note: '入口有三类：根、注册表里每个活 Fiber、每个事件钩子的 owner Context。同一份采集器编译进宿主与客户端两个面，各自对自己的 ctx.root 实例化——没有第二套分类实现。',
      code: `const rootInfo = ensure(root) as ContextInfo
for (const runtime of root.registry.values()) {
  for (const fiber of runtime.fibers) {
    if (fiber.uid === null) continue      // 跳过已释放
    ensure(fiber.parent); ensure(fiber.ctx)
  }
}
for (const key of Reflect.ownKeys(root.events._hooks)) {
  for (const hook of root.events._hooks[key] ?? []) ensure(hook.ctx)
}` },
  ],
  'webhook': [
    { title: "验签在解析之前", file: 'packages/experimental/webhook-github/src/handler.ts:93-108', lang: 'ts',
      note: "先对原始字节验签，通过了才 JSON.parse。密钥每次请求现取，轮换立即生效；验签库的错误详情不回给发送方。",
      code: `const body = await readBoundedUtf8Body(request, config.maxBodyBytes)
const signature = requiredHeader(request, 'x-hub-signature-256')
const deliveryId = requiredHeader(request, 'x-github-delivery')
const eventName = requiredHeader(request, 'x-github-event')
const credential = await ctx.credentials.resolve(config.secretEnv)
if (credential === undefined || credential.value === '') {
  throw new WebhookHttpError(503, 'GitHub webhook secret is unavailable')
}
let verified = false
try {
  verified = await new Webhooks({ secret: credential.value }).verify(body, signature)
} catch (_verificationFailed) {
  // Octokit verification errors carry no response detail safe or useful to the sender.
}
if (!verified) throw new WebhookHttpError(401, 'invalid webhook signature')
const payload = parsePayload(body)` },
    { title: '只隔离 webServer 的 isolate 实战', file: '（历史示例，已从仓库删除）apps/cli/config/examples/github-review/cordis.yml', lang: 'yaml',
      note: '01 篇 isolate 领域机制最好的实战范例：适配器仍从父领域继承 credentials 与 webhookRuntime，却拿到自己的监听端口——于是暴露 ingress 不必暴露 /api、WebSocket 和前端文件。',
      code: `- id: github-webhook-ingress
  name: cordis:group
  group: true
  isolate:
    webServer: true          # ← 只隔离 webServer 领域
  config:
    - id: github-webhook-server
      name: '@deepseek-ai/dsh-host-webserver'
      config:
        host: '127.0.0.1'
        port: !!js Number(process.env.DSH_GITHUB_WEBHOOK_PORT ?? 3081)
    - id: github-webhook-adapter
      name: '@deepseek-ai/dsh-webhook-github'
      config: { source: primary-github, path: /github, secretEnv: DSH_GITHUB_WEBHOOK_SECRET }` },
  ],
  'agent-team': [
    { title: "team/* 事件：三件套只剩任务板", file: 'packages/team/agent-team/src/types.ts:174-190', lang: 'ts',
      note: "花名册和信箱已退役，注释标着 Historical：类型留着，只为旧日志还能打开。删功能，不删词汇表。",
      code: `declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    /** User-selected Team mode; child Agents use the selection of their runtime root. */
    'team/mode': { enabled: boolean }
    /** Historical teammate lifecycle value; new teammates are continuable entries in the Lead's subagent catalog. */
    'team/member': { version: 2; teamId: TeamId; member: TeamMemberSnapshot }
    /** Whole shared-task value, stored only in the Team Lead Session. */
    'team/task': { version: 2; teamId: TeamId; task: TeamTaskSnapshot }
    /** Historical mailbox enqueue; new sends use the target Agent inbox. */
    'team/message/queued': { version: 2; teamId: TeamId; message: TeamMessageSnapshot }
    /** Historical acknowledgement that the target Session recorded a queued message. */
    'team/message/delivered': {
      version: 2
      teamId: TeamId
      messageId: TeamMessageId
      targetId: SessionId
    }` },

  ],
  'session': [
    { title: "SQLite 后端：每事件一行（库结构版本 3）", file: 'packages/session/session-persistence-sqlite/resources/sql/schema/v3.sql:69-84', lang: 'sql',
      note: "0.2.3 的打包帧布局在 0.4.0 被换掉。序号、类型、时间各占一列，能直接用 SQL 查；代价是体积变大约六成。默认后端仍是 JSONL。",
      code: `-- A rowid table: event payloads are large, and a clustered composite key would repeat through interior pages.
CREATE TABLE events (
  event_no INTEGER PRIMARY KEY,
  segment_id INTEGER NOT NULL REFERENCES segments(segment_id),
  -- The event's Session sequence, not an offset within its Segment.
  seq INTEGER NOT NULL CHECK(seq >= 0),
  type TEXT NOT NULL,
  time INTEGER NOT NULL,
  surface_op TEXT,
  source_seqs TEXT,
  ignorable INTEGER CHECK(ignorable IS NULL OR ignorable = 1),
  codec INTEGER NOT NULL CHECK(codec >= 0),
  data ANY NOT NULL,
  UNIQUE(segment_id, seq),
  CHECK((codec = 0 AND typeof(data) = 'text') OR (codec > 0 AND typeof(data) = 'blob'))
) STRICT;` },
    { title: "列级压缩：1024 字符起步，而且压得更小才算数", file: 'packages/session/session-persistence-sqlite/src/row.ts:58-70', lang: 'ts',
      note: "每一行自己记着用了哪种编码，读取方按行判断，所以阈值以后随便改，旧数据照样能读。",
      code: `export function encodeRow(event: StoredEnvelope, compression: EventCompression): EventRow {
  const text = JSON.stringify(event.data)
  let codec = EVENT_CODEC_JSON, data: string | Uint8Array = text
  if (compression === 'zstd' && text.length >= COMPRESS_MIN_LENGTH) {
    const utf8 = Buffer.from(text, 'utf8'), frame = zstdCompressSync(utf8, ZSTD_OPTIONS)
    if (frame.length < utf8.length) { codec = EVENT_CODEC_ZSTD; data = frame }
  }
  return {
    seq: event.seq, type: event.type, time: event.time, codec, data,
    surface_op: event.surfaceOp === undefined ? null : typeof event.surfaceOp === 'string' ? event.surfaceOp : JSON.stringify(event.surfaceOp),
    source_seqs: event.sourceEventSeqs === undefined ? null : JSON.stringify(event.sourceEventSeqs),
    ignorable: event.ignorable === true ? 1 : null,
  }` },
  ],
  'code-lsp': [
    { title: "注册要么全成，要么什么都不留", file: 'packages/lsp/lsp/src/index.ts:95-110', lang: 'ts',
      note: "先把所有冲突检查做完，再动任何状态。中途失败不会留下半个 provider。",
      code: `registerProvider(provider: LspProvider): () => void {
  // Validate and conflict-check everything BEFORE any mutation: an invalid or conflicting
  // registration must publish nothing (fail-loud, all-or-nothing).
  const id = provider.id
  if (id.trim() === '') {
    throw new LspError('an LSP provider id must be a non-empty string', 'LSP_INVALID_PROVIDER')
  }
  if (this.providerIds.has(id)) {
    throw new LspError(\`an LSP provider with id "\${id}" is already registered\`, 'LSP_CONFLICT')
  }

  const entries = Object.entries(provider.extensionToLanguage)
  if (entries.length === 0) {
    throw new LspError(\`LSP provider "\${id}" registers no file extensions\`, 'LSP_INVALID_PROVIDER')
  }
` },
  ],
  'shell-exec': [
    { title: 'rc.8 双方言：同一个 OSC 就绪协议', file: 'packages/terminal/terminal-bash/src/index.ts', lang: 'ts',
      note: 'bash 靠 PROMPT_COMMAND 每次提示前自修复 PS1（命令内覆盖活不过一个提示符）；pwsh 用 prompt 函数发同一个 133;D; 标记。sanitize.ts 的就绪检测零改动复用两方言。',
      code: `// bash：PROMPT_COMMAND 自修复 PS1
PROMPT_COMMAND: \`printf "\\\\033]133;D;%s\\\\007" "$?"; PS1='\${CONTROLLED_PROMPT}'\`

// pwsh：prompt 函数发同一个标记
export const PWSH_PROMPT_SETUP =
  "function prompt { [Console]::Write([char]27 + ']133;D;' + [int]$LASTEXITCODE + [char]7); '"
  + CONTROLLED_PROMPT + "' }"` },
  ],
  'cli-boot': [
    { title: "一个 profile 就是一串 bundle（启动的本质）", file: 'packages/util/official-bundles/src/bundles.ts:10-32', lang: 'ts',
      note: "按顺序把每个 bundle 的补丁叠到空根上，再叠用户自己的 cordis.patch.yml，最后叠 --patch。产品形态的差别全在这张表里。",
      code: `export const PROFILE_TEMPLATES = {
  acp: {
    bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-acp-app'],
  },
  web: {
    bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'],
  },
  headless: {
    bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-headless'],
  },
  sdk: {
    bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-sdk-app'],
  },
  'sdk-preset': {
    bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-sdk-app', '@deepseek-ai/dsh-sdk-preset'],
  },
  'sdk-minimal': {
    bundles: ['@deepseek-ai/dsh-sdk-minimal'],
  },
  'cua-mcp': {
    bundles: ['@deepseek-ai/dsh-cua-mcp'],
  },
} as const satisfies Record<string, ProfileTemplate>` },
    { title: "真实补丁行：原生与 PTC 两个工具根，二选一", file: 'packages/bundle/base/cordis.patch.yml:554-559', lang: 'yaml',
      note: "产品就是一列配置行。默认挂原生根，PTC 根写着但关掉；preset 想换，直接点名另一个。",
      code: `- id: tool-registry-native
  name: '@deepseek-ai/dsh-tool-registry-native'

- id: tool-registry-ptc
  name: '@deepseek-ai/dsh-tool-registry-ptc'
  disabled: true` },
  ],
  'bundles': [
    { title: 'bundle 自我声明：package.json 的 dsh 字段', file: 'packages/bundle/base/package.json', lang: 'json',
      note: 'profile 用 dsh.profile.bundles 列 bundle；bundle 用 dsh.bundle.patch 指补丁文件。web 模板 = [dsh-base, dsh-web-app]。',
      code: `"dsh": {
  "bundle": {
    "patch": "./cordis.patch.yml"
  }
}` },
    { title: "preset 组合：isolate 领域防服务泄漏", file: 'packages/bundle/web-app/presets/ptc.patch.yml:50-57', lang: 'yaml',
      note: "计划模式的服务只活在这个组里，不会漏到根领域影响别的会话。",
      code: `- id: planning
  name: cordis:group
  group: true
  isolate:
    planMode: true
  config:
    - id: plan-mode
      name: '@deepseek-ai/dsh-plan-mode'` },
  ],
  'client-kernel': [
    { title: "浏览器引导的关键一步：模块表冒充 ESM loader", file: 'packages/client/web/src/boot-client.ts:52-56', lang: 'ts',
      note: "浏览器里跑的是和宿主同一个 Loader，只把它的 internal 换成浏览器模块表。其余逻辑一行没改。",
      code: `export async function bootClient(options: ClientBootOptions): Promise<void> {
  const { ctx, manifest, onEntryState } = options
  await ctx.plugin(Loader)
  const loader = ctx.loader
  loader.internal = options.modules as never` },
    { title: "浏览器插件的自我声明", file: 'packages/client/ui-conversation/package.json:29-47', lang: 'json',
      note: "inject 写的是包名，决定加载先后；platform 决定它进不进浏览器。",
      code: `"dsh": {
  "client": {
    "inject": [
      "@deepseek-ai/dsh-api-session-controller",
      "@deepseek-ai/dsh-client-file-upload",
      "@deepseek-ai/dsh-client-locale",
      "@deepseek-ai/dsh-client-ui-layout",
      "@deepseek-ai/dsh-client-ui-renderer",
      "@deepseek-ai/dsh-client-ui-session",
      "@deepseek-ai/dsh-client-ui-session-status",
      "@deepseek-ai/dsh-client-ui-settings",
      "@deepseek-ai/dsh-client-ui-workspace",
      "@deepseek-ai/dsh-client-ui-context-menu",
      "@deepseek-ai/dsh-client-ui-responsive"
    ],
    "platform": "web"
  }
},
"scripts": {` },
  ],
  'client-ui': [
    { title: "Chat 节点的派发点：每节点一个 seat", file: 'packages/client/ui-chat/src/client/chat/ChatNodeSeat.tsx:46-61', lang: 'tsx',
      note: "每个节点单独订阅自己那份数据，一条回复在流式增长时，别的节点不重渲染。",
      code: `/**
 * Subscribe, apply Turn-process visibility, and dispatch one stable Context key.
 * Policy reads select this seat's own conclusion, so a mode change re-renders
 * only seats whose visibility actually changes.
 */
export const ChatNodeSeat = memo(function ChatNodeSeat({
  nodeKey, groupPart, useChatNode, useChatNodeProcess, usePresentation,
  cwd, openFile, inspectCall, inspectRequest, forkAt,
  loadImage, useStore, actions, renderSlot, t, useChatNodeBottom, deferCollapse, useGroupAction,
}: ChatNodeSeatProps) {
  const bottom = useChatNodeBottom(nodeKey)
  const node = useChatNode(nodeKey)
  const routedNode = node as ChatNode | undefined
  const turn = turnOf(routedNode)
  const processPresentation = useChatNodeProcess(nodeKey)
  const processSpec = processPresentation?.spec` },
    { title: "声明合并扩展 Chat 节点 payload", file: 'packages/client/ui-chat/src/client/conversation-nodes/compaction.ts:9-24', lang: 'ts',
      note: "新增一种聊天行：往 ChatNodeDataMap 里合并一个键，再注册对应的渲染器。不用改内建代码。",
      code: `declare module '../contract/chat-nodes.ts' {
  interface ChatNodeDataMap {
    /** Automatic compaction progress or committed checkpoint. */
    compaction: CompactionSummaryNode | CompactionProgress
  }
}

/** Progress without a committed summary; terminal states never animate. */
export type CompactionProgress = {
  readonly kind: 'compaction-progress'
} & (
  | { readonly status: 'running' }
  | { readonly status: 'interrupted' }
  | { readonly status: 'ended'; readonly error?: string }
)
` },
  ],
  'sdk-protocols': [
    { title: 'SDK 线上协议全貌：3 请求 + 4 通知', file: 'packages/sdk/protocol/src/types.ts', lang: 'ts',
      note: 'session/prompt 返回入队回执（messageId），不等 turn 结束——想要结果订阅 session.event 或用高层 run()（从回执到下一次整体 idle）。',
      code: `interface HarnessSdkRequestMap {
  'initialize':     { params: InitializeParams; result: InitializeResult }
  'session/prompt': { params: SessionPromptParams; result: SessionPromptResult }
  'shutdown':       { params: undefined; result: Record<string, never> }
}
interface HarnessSdkNotificationMap {
  'session.event': SessionEventNotification      // 完整 SessionEvent 信封
  'session.status': SessionStatusNotification    // 'idle' | 'running'
  'subagent.started': SubagentStartedNotification
  'subagent.finished': SubagentFinishedNotification
}` },
  ],
  'interaction': [
    { title: 'hook 插件骨架：权限门（waterfall 必须调 next）', file: 'docs/cookbook/extension-cookbook.md', lang: 'ts',
      note: '返回而不调 next() = 短路整条链。只观察不决策的监听器必须 return next()。这是新手第一坑。',
      code: `export function apply(ctx: Context) {
  ctx.on('tools/pre-execute', async (exec, next): Promise<PreToolDecision> => {
    if (!(await isAllowed(exec))) {
      return { kind: 'deny', reason: 'Denied by policy.' }
    }
    return next()   // ← 不调 next 就否决了下游和默认行为
  })
}` },
  ],
  'examples': [
    { title: "--patch 覆盖示例：打开一个默认关着的工具", file: 'apps/cli/config/examples/session-control.overlay.yml:1-6', lang: 'yaml',
      note: "按 id 找到目标行，只写要改的字段。目标行不存在时，Loader 告警并跳过，不会报错退出。",
      code: `# Enables the disabled tool-session-control row of the dsh-web-app bundle, so
# Agents in a Web profile can message ordinary Sessions in any Workspace or
# directory. Profiles without that bundle (headless, sdk, sdk-minimal, acp)
# have no such row; the Loader warns and skips this patch there.
- id: tool-session-control
  disabled: false` },
  ],
};
