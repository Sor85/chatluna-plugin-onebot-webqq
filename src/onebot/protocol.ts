// WebQQ 支持的 OneBot 实现协议。
export type WebQQProtocol = 'napcat' | 'llbot' | 'snowluma'

/** 配置项取值：`auto` 按每个机器人 `get_version_info` 的 `app_name` 识别，其余为手动指定。 */
export type WebQQProtocolSetting = WebQQProtocol | 'auto'

/** 识别不出实现时沿用的协议：NapCat 的分页参数也是 LLBot 的基础写法。 */
export const WEBQQ_FALLBACK_PROTOCOL: WebQQProtocol = 'napcat'

// 按包含关系匹配，不区分大小写：同一实现的 app_name 在不同版本里带有不同前后缀。
const PROTOCOL_APP_NAME_PATTERNS: readonly (readonly [WebQQProtocol, RegExp])[] = [
  ['snowluma', /snowluma/i],
  ['napcat', /napcat/i],
  ['llbot', /llonebot|lucky\s*lillia|llbot/i],
]

/** 由 `get_version_info` 的 `app_name` 判断 OneBot 实现，识别不出时返回 undefined。 */
export function detectWebQQProtocol(appName: string): WebQQProtocol | undefined {
  return PROTOCOL_APP_NAME_PATTERNS.find(([, pattern]) => pattern.test(appName))?.[0]
}
