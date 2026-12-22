import { afterEach, describe, expect, it, vi } from 'vitest'

// `DEV` is read when the module loads, so each case imports a fresh copy with the flag stubbed (a cold import of the shared package can
// take longer than Vitest's 5 s default on a loaded machine).
async function loadUrls(dev: boolean) {
  vi.resetModules()
  vi.stubEnv('DEV', dev)
  return import('@/lib/urls')
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('urls', { timeout: 20_000 }, () => {
  it('uses same-origin api paths whatever the mode', async () => {
    for (const dev of [true, false]) {
      const urls = await loadUrls(dev)
      expect(urls.SESSION_URL).toBe('/api/auth/me')
      expect(urls.GRAPHQL_URL).toBe('/api/graphql')
      expect(urls.CMS_LIST_URL).toBe('/api/admin/cms')
      expect(urls.CMS_STORY_DRAFT_URL).toBe('/api/admin/cms/data-stories')
    }
  })

  it('points at the dev servers of the other apps in dev', async () => {
    const urls = await loadUrls(true)
    expect(urls.SITE_URL).toBe('http://localhost:5173/')
    expect(urls.SIGN_IN_URL).toBe('http://localhost:5173/')
    expect(urls.SITE_ADMIN_URL).toBe('http://localhost:5173/admin')
    expect(urls.CMS_ADMIN_URL).toBe('http://localhost:1337/admin')
    expect(urls.LANDING_URL).toBe('http://localhost:4321/')
  })

  it('uses the same origin for the site and the real hosts for the CMS and the landing in production', async () => {
    const urls = await loadUrls(false)
    expect(urls.SITE_URL).toBe('/')
    expect(urls.SIGN_IN_URL).toBe('/')
    expect(urls.SITE_ADMIN_URL).toBe('/admin')
    expect(urls.CMS_ADMIN_URL).toBe('https://cms.carsua.app/admin')
    expect(urls.LANDING_URL).toBe('https://data.carsua.app/')
  })
})
