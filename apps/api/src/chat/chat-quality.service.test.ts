import { describe, expect, it, vi } from 'vitest'

import type { DbService } from '../db/db.service.js'
import { ChatQualityService } from './chat-quality.service.js'

/** The SQL itself runs in `chat-quality.int.test.ts`; here only the mapping of rows into the contract. */
function serviceWith(results: Array<Array<Record<string, unknown>>>): ChatQualityService {
  const execute = vi.fn()
  for (const rows of results) execute.mockResolvedValueOnce({ rows })
  return new ChatQualityService({ db: { execute } } as unknown as DbService)
}

describe('ChatQualityService', () => {
  it('maps an empty window to zeros and null percentiles', async () => {
    const res = await serviceWith([[{}], [], [], [], [{}], [], []]).quality({ days: 30 })
    expect(res.days).toBe(30)
    expect(res.totals).toMatchObject({
      answers: 0,
      rated: 0,
      toolCalls: 0,
      toolErrors: 0,
      p50FirstToken: null,
      p95Done: null
    })
    expect(res.byDay).toEqual([])
    expect(res.downvoted).toEqual([])
  })

  it('rounds percentiles and keeps the rows', async () => {
    const res = await serviceWith([
      [
        {
          answers: 4,
          rated: 2,
          up: 1,
          down: 1,
          errors: 1,
          withSources: 3,
          citedClicks: 1,
          p50FirstToken: 412.5,
          p95FirstToken: 1999.4,
          p50Done: 3000,
          p95Done: 9000.6
        }
      ],
      [{ day: '2026-12-11', answers: 4, up: 1, down: 1, errors: 1, citedClicks: 1 }],
      [{ day: '2026-12-11', code: 'unavailable', count: 1 }],
      [
        {
          id: 'a',
          day: '2026-12-11',
          lang: 'ua',
          reason: null,
          chunkIds: ['help/x'],
          tools: [{ name: 'plate', ms: 10, ok: false }],
          msFirstToken: null,
          msDone: 5
        }
      ],
      [{ calls: 5, errors: 2 }],
      [{ provider: 'local', answers: 3, p50FirstToken: 3500.5 }],
      [{ reason: 'live_data', count: 1 }]
    ]).quality({ days: 7 })
    expect(res.totals).toMatchObject({
      p50FirstToken: 413,
      p95FirstToken: 1999,
      p95Done: 9001,
      toolCalls: 5,
      toolErrors: 2,
      withSources: 3
    })
    expect(res.byProvider).toEqual([{ provider: 'local', answers: 3, p50FirstToken: 3501 }])
    expect(res.fallbacks).toEqual([{ reason: 'live_data', count: 1 }])
    expect(res.errorsByDay).toEqual([{ day: '2026-12-11', code: 'unavailable', count: 1 }])
    expect(res.downvoted[0]).toMatchObject({ id: 'a', reason: null, tools: [{ name: 'plate', ms: 10, ok: false }] })
  })
})
