import type { WebQQMessage } from '../types'

const webQQMessageCacheStoreName = 'messages'
// 早期版本单机器人时不分区，键里没有 selfId。
const legacyWebQQMessageCacheKeyPattern = /^(?:friend|group):[^:]+$/
let webQQMessageCacheDatabase: IDBDatabase | undefined
let legacyWebQQMessageCacheClaim: Promise<void> | undefined

function createWebQQMessageCacheKey(type: string, peerId: string, scopeId: string) {
  return `${type}:${peerId}:${scopeId}`
}

function openWebQQMessageCacheDatabase(): Promise<IDBDatabase> {
  if (webQQMessageCacheDatabase) return Promise.resolve(webQQMessageCacheDatabase)
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB unavailable'))
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('onebot-webqq-webqq', 1)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      webQQMessageCacheDatabase = request.result
      resolve(request.result)
    }
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(webQQMessageCacheStoreName)) {
        database.createObjectStore('messages', { keyPath: 'id' })
      }
    }
  })
}

// 首个读写缓存的机器人认领无作用域的旧消息；已有分区缓存时以分区缓存为准。
function claimLegacyWebQQMessageCache(database: IDBDatabase, scopeId: string) {
  legacyWebQQMessageCacheClaim ??= new Promise<void>((resolve) => {
    const transaction = database.transaction(webQQMessageCacheStoreName, 'readwrite')
    const store = transaction.objectStore(webQQMessageCacheStoreName)
    const request = store.getAllKeys()
    request.onsuccess = () => {
      const keys = new Set(request.result.map(String))
      for (const key of keys) {
        if (!legacyWebQQMessageCacheKeyPattern.test(key)) continue
        const scopedKey = `${key}:${scopeId}`
        if (!keys.has(scopedKey)) {
          const legacy = store.get(key)
          legacy.onsuccess = () => {
            if (legacy.result && typeof legacy.result === 'object') store.put({ ...legacy.result, id: scopedKey })
          }
        }
        store.delete(key)
      }
    }
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => resolve()
    transaction.onabort = () => resolve()
  })
  return legacyWebQQMessageCacheClaim
}

function readCachedMessages(value: unknown) {
  if (!value || typeof value !== 'object') return []
  const messages = Reflect.get(value, 'messages')
  return Array.isArray(messages) ? messages.filter((message) => message && typeof message === 'object') as WebQQMessage[] : []
}

// 读取当前浏览器里指定 WebQQ 会话的消息缓存。
export async function loadBrowserWebQQMessages(type: string, peerId: string, scopeId?: string): Promise<WebQQMessage[]> {
  if (!scopeId) return []
  try {
    const database = await openWebQQMessageCacheDatabase()
    await claimLegacyWebQQMessageCache(database, scopeId)
    return await new Promise((resolve) => {
      const transaction = database.transaction(webQQMessageCacheStoreName, 'readonly')
      const store = transaction.objectStore(webQQMessageCacheStoreName)
      const request = store.get(createWebQQMessageCacheKey(type, peerId, scopeId))
      request.onsuccess = () => resolve(readCachedMessages(request.result))
      request.onerror = () => resolve([])
    })
  } catch {
    return []
  }
}

// 保存当前浏览器里指定 WebQQ 会话的最近消息缓存。
export async function saveBrowserWebQQMessages(type: string, peerId: string, messages: WebQQMessage[], limit: number, scopeId?: string): Promise<void> {
  if (!scopeId) return
  try {
    const database = await openWebQQMessageCacheDatabase()
    await claimLegacyWebQQMessageCache(database, scopeId)
    const cachedMessages = messages.slice(-limit)
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(webQQMessageCacheStoreName, 'readwrite')
      const store = transaction.objectStore(webQQMessageCacheStoreName)
      const request = store.put({
        id: createWebQQMessageCacheKey(type, peerId, scopeId),
        messages: cachedMessages,
        updatedAt: Date.now(),
      })
      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error)
    })
  } catch {}
}
