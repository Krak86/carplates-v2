import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { init, capture, sentryInit } = vi.hoisted(() => ({ init: vi.fn(), capture: vi.fn(), sentryInit: vi.fn() }))

vi.mock(import('posthog-js'), () => ({ default: { init, capture } }) as never)
vi.mock(import('@sentry/react'), () => ({ init: sentryInit, addBreadcrumb: vi.fn() }))

async function load(): Promise<typeof import('./telemetry')> {
  vi.resetModules()
  return import('./telemetry')
}

describe('telemetry', () => {
  beforeEach(() => {
    init.mockClear()
    sentryInit.mockClear()
    capture.mockClear()
    vi.stubEnv('VITE_ENABLE_TELEMETRY', 'true')
    vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test')
    vi.stubEnv('VITE_SENTRY_DSN', '')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('does not start Sentry on a local host (CARSUA-3: dev HMR errors)', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://k@o0.ingest.sentry.io/1')
    const { initTelemetry } = await load()
    const started = initTelemetry()
    window.dispatchEvent(new Event('pointerdown'))
    await started

    expect(sentryInit).not.toHaveBeenCalled()
  })

  it('starts PostHog cookieless with no autocapture, replay or surveys', async () => {
    const { initTelemetry } = await load()
    const started = initTelemetry()
    window.dispatchEvent(new Event('pointerdown'))
    await started

    expect(init).toHaveBeenCalledTimes(1)
    const [key, options] = init.mock.calls[0] ?? []
    expect(key).toBe('phc_test')
    expect(options).toMatchObject({
      cookieless_mode: 'always',
      persistence: 'memory',
      autocapture: false,
      disable_session_recording: true,
      disable_surveys: true,
      capture_dead_clicks: false,
      capture_heatmaps: false,
      capture_performance: false,
      person_profiles: 'identified_only',
      capture_pageview: 'history_change'
    })
  })

  it('captures the landing $pageview itself and drops an immediate duplicate', async () => {
    const { initTelemetry } = await load()
    const started = initTelemetry()
    window.dispatchEvent(new Event('pointerdown'))
    await started

    expect(capture).toHaveBeenCalledWith('$pageview')
    const beforeSend = (init.mock.calls[0]?.[1] as { before_send: (e: unknown) => unknown }).before_send
    const view = { event: '$pageview', properties: { $current_url: 'https://carsua.app/' } }
    expect(beforeSend(view)).toBe(view)
    expect(beforeSend(view)).toBeNull()
    const other = { event: 'plate_searched', properties: {} }
    expect(beforeSend(other)).toBe(other)
  })

  it('addBreadcrumb never throws before Sentry has started, nor when telemetry is off', async () => {
    const on = await load()
    expect(() => {
      for (let i = 0; i < 30; i++) on.addBreadcrumb('i18n', `missing key k${i}`, { slice: 'stats' })
    }).not.toThrow()
    vi.stubEnv('VITE_ENABLE_TELEMETRY', 'false')
    const off = await load()
    expect(() => off.addBreadcrumb('i18n', 'missing key x')).not.toThrow()
  })

  it('does not load PostHog when telemetry is off', async () => {
    vi.stubEnv('VITE_ENABLE_TELEMETRY', 'false')
    const { initTelemetry } = await load()
    await initTelemetry()
    expect(init).not.toHaveBeenCalled()
  })

  it('flushes events captured before init', async () => {
    const { initTelemetry, capture: track } = await load()
    track('early', { a: 1 })
    const started = initTelemetry()
    window.dispatchEvent(new Event('pointerdown'))
    await started
    expect(capture).toHaveBeenCalledWith('early', { a: 1 })
  })
})
