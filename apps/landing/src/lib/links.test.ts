import { describe, expect, it } from 'vitest'

import { DEV_URLS, PROD_URLS, parseEnv } from '../env.ts'

import { appUrl, localizeAppLink } from './links.ts'

describe('appUrl', () => {
  it('joins the app origin and a path with exactly one slash', () => {
    expect(appUrl('https://carsua.app', '/cars/toyota')).toBe('https://carsua.app/cars/toyota')
    expect(appUrl('https://carsua.app/', 'stats')).toBe('https://carsua.app/stats')
    expect(appUrl('http://localhost:5173')).toBe('http://localhost:5173/')
  })
})

describe('localizeAppLink', () => {
  it('points the production app origin at the dev app', () => {
    expect(localizeAppLink(DEV_URLS.app, 'https://carsua.app/')).toBe('http://localhost:5173/')
    expect(localizeAppLink(DEV_URLS.app, 'https://carsua.app/cars/bmw?x=1')).toBe('http://localhost:5173/cars/bmw?x=1')
    expect(localizeAppLink(DEV_URLS.app, 'https://carsua.app')).toBe('http://localhost:5173/')
  })

  it('is the identity in production', () => {
    expect(localizeAppLink(PROD_URLS.app, 'https://carsua.app/stats')).toBe('https://carsua.app/stats')
  })

  it('keeps other hosts, relative paths and look-alike hosts', () => {
    expect(localizeAppLink(DEV_URLS.app, 'https://example.com/')).toBe('https://example.com/')
    expect(localizeAppLink(DEV_URLS.app, '/stories/x/')).toBe('/stories/x/')
    expect(localizeAppLink(DEV_URLS.app, 'https://carsua.app.evil.test/')).toBe('https://carsua.app.evil.test/')
  })
})

describe('dev defaults', () => {
  it('uses the local servers for the link origins only in dev', () => {
    const dev = parseEnv({}, true)
    expect(dev.SITE_URL).toBe('http://localhost:4321')
    expect(dev.APP_URL).toBe('http://localhost:5173')
    expect(dev.CMS_URL).toBe('https://cms.carsua.app')
    expect(dev.CARSUA_API_URL).toBe('https://carsua.app')
    expect(parseEnv({}).APP_URL).toBe('https://carsua.app')
  })

  it('lets an explicit variable win in dev', () => {
    expect(parseEnv({ APP_URL: 'http://localhost:4173/' }, true).APP_URL).toBe('http://localhost:4173')
  })
})
