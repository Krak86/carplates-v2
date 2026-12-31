import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DbService } from '@/db/db.service.js'

import { HealthController, READY_TIMEOUT_MS } from './health.controller.js'

const setup = (execute: () => Promise<unknown>) => new HealthController({ db: { execute } } as unknown as DbService)

const up = () => Promise.resolve()
const down = () => Promise.reject(new Error('refused'))

describe('HealthController', () => {
  afterEach(() => vi.useRealTimers())

  it('keeps /healthz ok with the database down', async () => {
    expect(await setup(down).health()).toEqual({ status: 'ok', db: 'down' })
  })

  it('is ready when the database answers', async () => {
    expect(await setup(up).ready()).toEqual({ db: 'up' })
  })

  it('answers 503 when the database refuses', async () => {
    await expect(setup(down).ready()).rejects.toMatchObject({ status: 503 })
  })

  it('answers 503 when the database hangs', async () => {
    vi.useFakeTimers()
    const result = expect(setup(() => new Promise(() => {})).ready()).rejects.toMatchObject({ status: 503 })
    await vi.advanceTimersByTimeAsync(READY_TIMEOUT_MS)
    await result
  })
})
