import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createPublishDispatcher,
  DEBOUNCE_MS,
  PUBLISH_EVENTS,
  readPublishHooksConfig,
  tagFor,
  type PublishHooksConfig
} from './publish-hooks'

describe('readPublishHooksConfig', () => {
  it('is off by default and reads nothing else', () => {
    expect(readPublishHooksConfig({})).toEqual({ enabled: false })
    expect(readPublishHooksConfig({ CMS_PUBLISH_HOOKS: 'false', CMS_HOOK_PAGES_URL: 'not a url' })).toEqual({
      enabled: false
    })
    expect(readPublishHooksConfig({ CMS_PUBLISH_HOOKS: '1', CMS_HOOK_PAGES_URL: 'not a url' })).toEqual({
      enabled: false
    })
  })

  it('needs at least one target once on', () => {
    expect(() => readPublishHooksConfig({ CMS_PUBLISH_HOOKS: 'true' })).toThrow(/CMS_HOOK_PAGES_URL/)
  })

  it('reads the Pages deploy hook alone', () => {
    const config = readPublishHooksConfig({
      CMS_PUBLISH_HOOKS: 'true',
      CMS_HOOK_PAGES_URL: ' https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/abc '
    })
    expect(config).toEqual({
      enabled: true,
      pagesUrl: 'https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/abc',
      next: undefined
    })
  })

  it('reads the Next endpoint with its secret', () => {
    const config = readPublishHooksConfig({
      CMS_PUBLISH_HOOKS: 'true',
      CMS_HOOK_NEXT_URL: 'https://carsua.app/api/revalidate',
      CMS_HOOK_NEXT_SECRET: 's3cret'
    })
    expect(config).toEqual({
      enabled: true,
      pagesUrl: undefined,
      next: { url: 'https://carsua.app/api/revalidate', secret: 's3cret' }
    })
  })

  it('refuses a Next URL without its secret and the other way round', () => {
    const base = { CMS_PUBLISH_HOOKS: 'true', CMS_HOOK_PAGES_URL: 'https://example.com/hook' }
    expect(() => readPublishHooksConfig({ ...base, CMS_HOOK_NEXT_URL: 'https://example.com/r' })).toThrow(/go together/)
    expect(() => readPublishHooksConfig({ ...base, CMS_HOOK_NEXT_SECRET: 'x' })).toThrow(/go together/)
  })

  it('refuses a non-https or malformed URL', () => {
    const on = { CMS_PUBLISH_HOOKS: 'true' }
    expect(() => readPublishHooksConfig({ ...on, CMS_HOOK_PAGES_URL: 'http://example.com/hook' })).toThrow(/https/)
    expect(() => readPublishHooksConfig({ ...on, CMS_HOOK_PAGES_URL: 'nope' })).toThrow(/CMS_HOOK_PAGES_URL/)
    expect(() => readPublishHooksConfig({ ...on, CMS_HOOK_NEXT_URL: 'ftp://x', CMS_HOOK_NEXT_SECRET: 's' })).toThrow(
      /CMS_HOOK_NEXT_URL/
    )
  })
})

describe('createPublishDispatcher', () => {
  const both: Extract<PublishHooksConfig, { enabled: true }> = {
    enabled: true,
    pagesUrl: 'https://example.com/pages-hook-secret',
    next: { url: 'https://example.com/revalidate', secret: 's3cret' }
  }
  const setup = (config = both, response: { ok: boolean; status: number } = { ok: true, status: 200 }) => {
    const fetch = vi.fn(async () => response)
    const log = { info: vi.fn(), warn: vi.fn() }
    return { fetch, log, dispatcher: createPublishDispatcher(config, { fetch, log }) }
  }

  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('has exactly the publish and unpublish events', () => {
    expect([...PUBLISH_EVENTS]).toEqual(['entry.publish', 'entry.unpublish'])
  })

  it('sends one call per target after the debounce, with the touched tags', async () => {
    const { fetch, dispatcher } = setup()
    dispatcher.handle({ uid: 'api::article.article' })
    dispatcher.handle({ uid: 'api::article.article' })
    dispatcher.handle({ uid: 'api::data-story.data-story' })
    expect(fetch).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
    expect(fetch).toHaveBeenCalledTimes(2)
    const calls = new Map(fetch.mock.calls.map(([url, init]) => [url as string, init as RequestInit]))
    expect(calls.get('https://example.com/pages-hook-secret')?.method).toBe('POST')
    const next = calls.get('https://example.com/revalidate')
    expect(next?.method).toBe('POST')
    expect(next?.headers).toEqual({ 'content-type': 'application/json', authorization: 'Bearer s3cret' })
    expect(JSON.parse(String(next?.body))).toEqual({ tags: [tagFor('article'), tagFor('data-story')] })
  })

  it('starts a new window after a flush', async () => {
    const { fetch, dispatcher } = setup({ ...both, next: undefined })
    dispatcher.handle({ uid: 'api::faq.faq' })
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
    dispatcher.handle({ uid: 'api::faq.faq' })
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('calls only the configured target', async () => {
    const { fetch, dispatcher } = setup({ ...both, pagesUrl: undefined })
    dispatcher.handle({ uid: 'api::landing-block.landing-block' })
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch.mock.calls[0]?.[0]).toBe('https://example.com/revalidate')
  })

  it('ignores content types outside the public four and payloads without a uid', async () => {
    const { fetch, dispatcher } = setup()
    dispatcher.handle({ uid: 'plugin::users-permissions.user' })
    dispatcher.handle({ uid: 'api::article.other' })
    dispatcher.handle({})
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS * 2)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('logs a failing target without the URL and never throws', async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError('fetch failed for https://example.com/pages-hook-secret')
    })
    const log = { info: vi.fn(), warn: vi.fn() }
    const dispatcher = createPublishDispatcher(both, { fetch, log })
    dispatcher.handle({ uid: 'api::article.article' })
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
    expect(log.warn).toHaveBeenCalledTimes(2)
    for (const [message] of log.warn.mock.calls) expect(String(message)).not.toContain('example.com')
  })

  it('logs a non-2xx answer as a warning', async () => {
    const { log, dispatcher } = setup(both, { ok: false, status: 500 })
    dispatcher.handle({ uid: 'api::article.article' })
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS)
    expect(log.warn).toHaveBeenCalledWith('publish hook pages: HTTP 500')
    expect(log.info).not.toHaveBeenCalled()
  })

  it('stop drops the pending call', async () => {
    const { fetch, dispatcher } = setup()
    dispatcher.handle({ uid: 'api::article.article' })
    dispatcher.stop()
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS * 2)
    expect(fetch).not.toHaveBeenCalled()
  })
})
