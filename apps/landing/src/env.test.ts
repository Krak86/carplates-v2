import { describe, expect, it } from 'vitest'

import { parseEnv } from './env.ts'

describe('parseEnv', () => {
  it('has production defaults and no token', () => {
    expect(parseEnv({})).toEqual({
      SITE_URL: 'https://data.carsua.app',
      APP_URL: 'https://carsua.app',
      CMS_URL: 'https://cms.carsua.app',
      CMS_API_TOKEN: undefined,
      CARSUA_API_URL: 'https://carsua.app',
      BRANDS_LIMIT: 30,
      CONTENT_SOURCE: 'live'
    })
  })

  it('accepts the offline content source (CI) and rejects an unknown one', () => {
    expect(parseEnv({ CONTENT_SOURCE: 'offline' }).CONTENT_SOURCE).toBe('offline')
    expect(() => parseEnv({ CONTENT_SOURCE: 'cache' })).toThrow(/Invalid landing build settings/)
  })

  it('drops trailing slashes and treats an empty token as none', () => {
    const env = parseEnv({ CMS_URL: 'http://localhost:1337/', CMS_API_TOKEN: '  ', BRANDS_LIMIT: '5' })
    expect(env.CMS_URL).toBe('http://localhost:1337')
    expect(env.CMS_API_TOKEN).toBeUndefined()
    expect(env.BRANDS_LIMIT).toBe(5)
  })

  it('rejects a malformed url or limit with a readable message', () => {
    expect(() => parseEnv({ CMS_URL: 'not a url' })).toThrow(/Invalid landing build settings/)
    expect(() => parseEnv({ BRANDS_LIMIT: '0' })).toThrow(/Invalid landing build settings/)
  })
})
