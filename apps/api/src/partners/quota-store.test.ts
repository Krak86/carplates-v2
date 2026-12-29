import { describe, expect, it, vi } from 'vitest'

import { QUOTA_COUNTER_TTL_MS, QuotaStore, quotaCounterKey } from './quota-store.js'

describe('QuotaStore', () => {
  it('asks Redis with the key, the quota and the counter lifetime', async () => {
    const evalFn = vi.fn().mockResolvedValueOnce([1, 1]).mockResolvedValueOnce([0, 5])
    const store = new QuotaStore({ eval: evalFn })

    expect(await store.take('k1', '2026-12-29', 5)).toBe(true)
    expect(await store.take('k1', '2026-12-29', 5)).toBe(false)
    expect(evalFn.mock.calls[0]?.slice(1)).toEqual([1, quotaCounterKey('k1', '2026-12-29'), 5, QUOTA_COUNTER_TTL_MS])
  })

  it('counts in memory without Redis, per key and per day', async () => {
    const store = new QuotaStore()
    expect(await store.take('k1', '2026-12-29', 2)).toBe(true)
    expect(await store.take('k1', '2026-12-29', 2)).toBe(true)
    expect(await store.take('k1', '2026-12-29', 2)).toBe(false)
    expect(await store.take('k2', '2026-12-29', 2)).toBe(true)
    expect(await store.take('k1', '2026-12-30', 2)).toBe(true)
  })

  it('still enforces a quota when Redis fails', async () => {
    const store = new QuotaStore({ eval: vi.fn().mockRejectedValue(new Error('down')) })
    expect(await store.take('k1', '2026-12-29', 1)).toBe(true)
    expect(await store.take('k1', '2026-12-29', 1)).toBe(false)
  })
})
