import { describe, expect, it, vi } from 'vitest'
import type { Database } from '@cordisjs/plugin-database'
import { claimLegacyWebQQStorage, createWebQQStorageScopeReader } from '../src/webqq/storage/legacy'
import { isLegacyWebQQStorageId } from '../src/webqq/storage/scope'

type Row = { id: string; payload: unknown; updatedAt: Date }

function createDatabase(initial: Row[]) {
  const rows = new Map(initial.map((row) => [row.id, row]))
  const matches = (query: { id?: string[] }, id: string) => !query.id || query.id.includes(id)
  const database = {
    get: vi.fn(async (_table: string, query: { id?: string[] }) => [...rows.values()].filter((row) => matches(query, row.id))),
    upsert: vi.fn(async (_table: string, next: Row[]) => {
      for (const row of next) rows.set(row.id, row)
    }),
    remove: vi.fn(async (_table: string, query: { id?: string[] }) => {
      for (const id of [...rows.keys()]) if (matches(query, id)) rows.delete(id)
    }),
  }
  return { rows, database: database as unknown as Database }
}

function row(id: string, payload: unknown = {}): Row {
  return { id, payload, updatedAt: new Date(0) }
}

describe('WebQQ 存储按机器人分区', () => {
  it('只把无 selfId 后缀的行识别为旧数据', () => {
    expect(isLegacyWebQQStorageId('state:webqq')).toBe(true)
    expect(isLegacyWebQQStorageId('messages:friend:1001')).toBe(true)
    expect(isLegacyWebQQStorageId('recalled-messages:group:2002')).toBe(true)
    expect(isLegacyWebQQStorageId('state:webqq:9000')).toBe(false)
    expect(isLegacyWebQQStorageId('messages:friend:1001:9000')).toBe(false)
  })

  it('旧行迁到首个机器人名下，已有分区行不被覆盖', async () => {
    const { rows, database } = createDatabase([
      row('state:webqq', { conversationSummaries: { 'friend:1001': { summary: '旧', time: 1 } } }),
      row('messages:friend:1001', { messages: ['旧'] }),
      row('messages:group:2002', { messages: ['旧'] }),
      row('messages:group:2002:9000', { messages: ['新'] }),
      row('state:webqq:8000'),
    ])
    await expect(claimLegacyWebQQStorage(database, '9000')).resolves.toBe(2)
    expect([...rows.keys()].sort()).toEqual([
      'messages:friend:1001:9000',
      'messages:group:2002:9000',
      'state:webqq:8000',
      'state:webqq:9000',
    ])
    expect(rows.get('messages:group:2002:9000')?.payload).toEqual({ messages: ['新'] })
  })

  it('没有机器人时不分配作用域，旧数据只认领一次', async () => {
    const { rows, database } = createDatabase([row('state:webqq')])
    let selfId: string | undefined
    const readScope = createWebQQStorageScopeReader({ database }, () => selfId)
    await expect(readScope()).resolves.toBeUndefined()
    expect(rows.has('state:webqq')).toBe(true)

    selfId = '9000'
    await expect(readScope()).resolves.toBe('9000')
    selfId = '8000'
    rows.set('state:webqq', row('state:webqq'))
    await expect(readScope()).resolves.toBe('8000')
    expect([...rows.keys()].sort()).toEqual(['state:webqq', 'state:webqq:9000'])
  })
})
