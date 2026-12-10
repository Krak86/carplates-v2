import { describe, expect, it, vi } from 'vitest'

import type { DbService } from '../db/db.service.js'
import { ChatBudgetService } from './chat-budget.service.js'

function make(rows: unknown[] | Error) {
  const execute = vi.fn(async () => {
    if (rows instanceof Error) throw rows
    return { rows }
  })
  const service = new ChatBudgetService({ db: { execute } } as unknown as DbService)
  service.limit = 5
  return { service, execute }
}

describe('ChatBudgetService', () => {
  it('take() is true while the upsert returns a row and false once the day is used up', async () => {
    expect(await make([{ requests: 1 }]).service.take()).toBe(true)
    expect(await make([]).service.take()).toBe(false)
  })

  it('take() lets a database failure through, so the stream answers `unavailable`', async () => {
    await expect(make(new Error('down')).service.take()).rejects.toThrow('down')
  })

  it('record() and recordError() swallow failures', async () => {
    const { service, execute } = make(new Error('down'))
    await expect(service.record({ messages: 1, inputTokens: 10 })).resolves.toBeUndefined()
    await expect(service.recordError('rate')).resolves.toBeUndefined()
    expect(execute).toHaveBeenCalledTimes(2)
  })
})
