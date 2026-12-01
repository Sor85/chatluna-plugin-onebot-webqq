import type { Database } from '@cordisjs/plugin-database'
import { chatCapsuleStorageTable, type WebQQStorageContext } from './schema'
import { getScopedStorageId, isLegacyWebQQStorageId } from './scope'

/**
 * 把无作用域的旧行整体迁到首个使用存储的机器人名下，再删除旧行。
 * 旧行不记录所属账号，只能整体认领；分区行已存在时以分区行为准。
 */
export async function claimLegacyWebQQStorage(database: Database, scopeId: string) {
  const ids = (await database.get(chatCapsuleStorageTable, {}, ['id'])).map((row) => row.id)
  const legacyIds = ids.filter(isLegacyWebQQStorageId)
  if (!legacyIds.length) return 0
  const existing = new Set(ids)
  const rows = await database.get(chatCapsuleStorageTable, { id: legacyIds })
  const moved = rows
    .filter((row) => !existing.has(getScopedStorageId(row.id, scopeId)))
    .map((row) => ({ ...row, id: getScopedStorageId(row.id, scopeId) }))
  if (moved.length) await database.upsert(chatCapsuleStorageTable, moved)
  await database.remove(chatCapsuleStorageTable, { id: legacyIds })
  return moved.length
}

/**
 * 存储作用域始终是当前选中机器人的 selfId；没有机器人时返回空，调用方据此不读不写。
 * 首次取得作用域前先认领旧行，失败时下次再试。
 */
export function createWebQQStorageScopeReader(
  storage: WebQQStorageContext,
  readSelfId: () => string | undefined,
  log?: (message: string) => void,
) {
  let claimed = false
  let pending: Promise<void> | undefined
  return async () => {
    const scopeId = readSelfId()
    if (!scopeId) return
    const database = storage.database
    if (!claimed && database) {
      pending ??= claimLegacyWebQQStorage(database, scopeId).then((count) => {
        claimed = true
        if (count) log?.(`webqq legacy storage claimed by ${scopeId}: ${count} rows`)
      }, (error) => {
        log?.(`webqq legacy storage claim failed: ${error instanceof Error ? error.message : String(error)}`)
      }).finally(() => {
        pending = undefined
      })
      await pending
    }
    return scopeId
  }
}
