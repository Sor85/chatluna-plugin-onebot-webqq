# 服务端约定

适用范围：`src/`。同时遵守根 `AGENTS.md`；界面规则见 `client/AGENTS.md`。

- 入口 `index.ts` 只声明 Config、inject、类型扩展与 apply；装配在 `runtime.ts`。服务通过当前 Cordis fiber 注入，监听器、路由、定时器都随 fiber 回收。
- 使用 Satori `Session`，不再依赖旧 Koishi Console 或 ChatLuna v1 事件。
- `config/spec.ts` 与 `shared/console-contract.ts` 是跨端契约，不引入服务端运行时依赖。配置默认值与镜像键在 spec 维护；增删键同步 schema。
- OneBot `_request` 返回完整信封，业务失败不一定 reject。所有动作统一经过 `onebot/actions.ts`，禁止把失败信封视为操作成功。
- `onebotProtocol` 默认 `auto`：按每个机器人 `get_version_info` 的 `app_name` 识别实现（`onebot/protocol.ts` 的 `detectWebQQProtocol`），按真实 selfId 缓存，读取失败按 NapCat 处理并在冷却后重试。实现相关分支一律经 `service.ts` 的 `resolveBotProtocol` / `resolveProtocol` 按当前机器人取值，不直接读配置：多个机器人可能是不同实现。
- NapCat / LLBot 以 `message_seq` 分页；SnowLuma 以有符号 `message_id` 为锚点，`sequence` 字段在此模式下表示分页游标，不是原始 QQ 序号。不要把私聊消息 ID 当作递增序号。
- 私聊的会话对象优先从 `private:<userId>` 解析。Satori 发出的消息中 `session.userId` 是机器人，不能据此把私聊回显归到机器人自己。
- ChatLuna 联动使用 `chat/receive`、`chatluna/agent-status`、`chatluna/agent-step`；保留 busy 先于 receive、回复晚于 idle 的情况。输入用量取最后一步的普通输入加缓存读写，输出累加；内心活动只读 `<think>`，不混入模型原生 reasoning。
- 好感度从角色引擎 `people()` 的 `favor` 读取，按当前会话绑定的预设匹配。旧版 relationship、scopeId 与日程活动没有等价接口，不提供空占位。
- 会话摘要、未读、隐藏项与消息/撤回缓存始终按当前选中机器人的 selfId 分区（服务端 `storage/legacy.ts` 的 `createWebQQStorageScopeReader`，客户端 `controller.ts` 的 `storageScope`），没有机器人时不读不写。不能只在多机器人时分区：换号后旧号离线，新号会读到旧号的最近会话。早期无后缀的旧行由首个机器人整体认领后删除，浏览器存储同理。
- 媒体代理在已排除 SPA 回退的路径下，显式校验登录 cookie。保留远程地址、重定向与媒体文件标识的校验，不能改成匿名任意 URL 代理。
