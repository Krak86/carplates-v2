import { afterEach, describe, expect, it, vi } from 'vitest'

import { FetchJsonError } from '../common/fetch-json.js'
import { AlarmRateLimitedError } from './alarm-source.js'
import { UkraineAlarmSource } from './ukrainealarm.source.js'

vi.stubEnv('ALARM_API_KEY', 'test-key')

const stub = (res: Response) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue(res))

afterEach(() => vi.unstubAllGlobals())

describe('UkraineAlarmSource', () => {
  it('sends the key in Authorization and parses the alerts', async () => {
    stub(new Response('[]'))
    await expect(new UkraineAlarmSource().fetchAlerts()).resolves.toEqual([])
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? []
    expect(String(url)).toBe('https://api.ukrainealarm.com/api/v3/alerts')
    expect((init?.headers as Record<string, string>).Authorization).toBe('test-key')
  })

  it('maps a 429 to AlarmRateLimitedError with the Retry-After seconds, or the default', async () => {
    stub(new Response('{}', { status: 429, headers: { 'retry-after': '42' } }))
    await expect(new UkraineAlarmSource().fetchAlerts()).rejects.toMatchObject({
      constructor: AlarmRateLimitedError,
      retryAfterSeconds: 42
    })
    stub(new Response('{}', { status: 429 }))
    await expect(new UkraineAlarmSource().fetchAlerts()).rejects.toMatchObject({ retryAfterSeconds: 60 })
  })

  it('lets any other failure through as a FetchJsonError', async () => {
    stub(new Response('{}', { status: 503 }))
    await expect(new UkraineAlarmSource().fetchAlerts()).rejects.toBeInstanceOf(FetchJsonError)
    stub(new Response('{"not":"alerts"}'))
    await expect(new UkraineAlarmSource().fetchAlerts()).rejects.toMatchObject({ kind: 'schema' })
  })
})
