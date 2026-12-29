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

  it('reads the recent days from memory and drops what Redis would have expired', async () => {
    const store = new QuotaStore()
    const days = ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30']
    for (const day of days) await store.take('k1', day, 5)
    expect(await store.read(days.map(day => ({ keyId: 'k1', day })))).toEqual([0, 1, 1, 1])
  })

  it('reads the higher of Redis and memory, 0 for a missing counter', async () => {
    const evalFn = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce([null, '7'])
    const store = new QuotaStore({ eval: evalFn })
    await store.take('k1', '2026-12-29', 5)

    const counters = [
      { keyId: 'k1', day: '2026-12-29' },
      { keyId: 'k2', day: '2026-12-29' }
    ]
    expect(await store.read(counters)).toEqual([1, 7])
    expect(evalFn.mock.calls[1]?.slice(1)).toEqual([2, ...counters.map(c => quotaCounterKey(c.keyId, c.day))])
  })

  it('reads from memory when Redis fails', async () => {
    const store = new QuotaStore({ eval: vi.fn().mockRejectedValue(new Error('down')) })
    await store.take('k1', '2026-12-29', 5)
    expect(await store.read([{ keyId: 'k1', day: '2026-12-29' }])).toEqual([1])
  })

  it('still enforces a quota when Redis fails', async () => {
    const store = new QuotaStore({ eval: vi.fn().mockRejectedValue(new Error('down')) })
    expect(await store.take('k1', '2026-12-29', 1)).toBe(true)
    expect(await store.take('k1', '2026-12-29', 1)).toBe(false)
  })
})
