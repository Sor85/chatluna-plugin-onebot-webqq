type WebQQMessageStorageQuery = {
  type: string
  peerId: string
}

const webQQStateStorageId = 'state:webqq'
// 早期版本只在多个机器人可用时才分区，单机器人写入的行没有 selfId 后缀。
const legacyWebQQMessageStorageIdPattern = /^(?:recalled-)?messages:(?:friend|group):[^:]+$/

export function getScopedStorageId(id: string, scopeId: string) {
  return `${id}:${scopeId}`
}

export function getWebQQStateStorageId(scopeId: string) {
  return getScopedStorageId(webQQStateStorageId, scopeId)
}

export function getWebQQMessageStorageId(query: WebQQMessageStorageQuery, scopeId: string) {
  return getScopedStorageId(`messages:${query.type}:${query.peerId}`, scopeId)
}

export function getWebQQRecalledMessageStorageId(query: WebQQMessageStorageQuery, scopeId: string) {
  return getScopedStorageId(`recalled-messages:${query.type}:${query.peerId}`, scopeId)
}

export function isLegacyWebQQStorageId(id: string) {
  return id === webQQStateStorageId || legacyWebQQMessageStorageIdPattern.test(id)
}
