import { describe, expect, it, vi } from 'vitest'

import type { DbService } from '../db/db.service.js'
import { ChatUsageService } from './chat-usage.service.js'

/** The SQL itself runs in `chat-usage.int.test.ts`; here only the mapping of rows into the contract. */
function serviceWith(rows: Array<Record<string, unknown>>, today = '2026-12-11'): ChatUsageService {
  const execute = vi.fn()
  execute.mockResolvedValueOnce({ rows }).mockResolvedValueOnce({ rows: [{ day: today }] })
  const service = new ChatUsageService({ db: { execute } } as unknown as DbService)
  service.budget = 400
  return service
}

describe('ChatUsageService', () => {
  it('maps an empty window to zero totals and no days', async () => {
    const res = await serviceWith([]).usage({ days: 30 })
    expect(res).toEqual({
      days: 30,
      budget: 400,
      today: '2026-12-11',
      totals: { requests: 0, messages: 0, toolCalls: 0, inputTokens: 0, outputTokens: 0, errors: 0 },
      byDay: []
    })
  })

  it('sums the days and the errors by code', async () => {
    const res = await serviceWith([
      {
        day: '2026-12-11',
        requests: 2,
        messages: 1,
        toolCalls: 1,
        inputTokens: 1000,
        outputTokens: 200,
        errors: { rate: 2, budget: 1 }
      },
      { day: '2026-12-10', requests: 8, messages: 8, toolCalls: 0, inputTokens: 5000, outputTokens: 800, errors: {} }
    ]).usage({ days: 7 })
    expect(res.byDay[0]).toMatchObject({ day: '2026-12-11', errors: 3, errorsByCode: { rate: 2, budget: 1 } })
    expect(res.byDay[1]).toMatchObject({ errors: 0, errorsByCode: {} })
    expect(res.totals).toEqual({
      requests: 10,
      messages: 9,
      toolCalls: 1,
      inputTokens: 6000,
      outputTokens: 1000,
      errors: 3
    })
  })
})
