import { describe, expect, it } from 'vitest'

import { parseEnv } from '@/lib/env'

const valid = {
  BETTER_AUTH_URL: 'http://localhost:3200/',
  BETTER_AUTH_SECRET: 'a'.repeat(32),
  GOOGLE_CLIENT_ID: 'client-id',
  GOOGLE_CLIENT_SECRET: 'client-secret',
  API_URL: 'https://carsua.app/',
  CONSOLE_SERVICE_TOKEN: 'b'.repeat(32)
}

describe('parseEnv', () => {
  it('parses a complete env and strips trailing slashes from the two URLs', () => {
    const env = parseEnv(valid)
    expect(env.BETTER_AUTH_URL).toBe('http://localhost:3200')
    expect(env.API_URL).toBe('https://carsua.app')
    expect(env.GOOGLE_CLIENT_ID).toBe('client-id')
  })

  it('ignores unrelated variables', () => {
    expect(parseEnv({ ...valid, PATH: '/usr/bin' })).not.toHaveProperty('PATH')
  })

  it('names the missing variables and never prints a value', () => {
    const { GOOGLE_CLIENT_SECRET: _drop, ...rest } = valid
    const attempt = () => parseEnv({ ...rest, BETTER_AUTH_SECRET: 'too-short-secret' })
    expect(attempt).toThrow(/GOOGLE_CLIENT_SECRET/)
    expect(attempt).toThrow(/BETTER_AUTH_SECRET/)
    expect(attempt).not.toThrow(/too-short-secret/)
  })

  it('treats the CMS preview variables as optional and trims the CMS url', () => {
    const without = parseEnv(valid)
    expect(without.CMS_URL).toBeUndefined()
    expect(without.CMS_PREVIEW_TOKEN).toBeUndefined()
    const withCms = parseEnv({ ...valid, CMS_URL: 'https://cms.carsua.app/', CMS_PREVIEW_TOKEN: 'token' })
    expect(withCms.CMS_URL).toBe('https://cms.carsua.app')
    expect(withCms.CMS_PREVIEW_TOKEN).toBe('token')
    expect(() => parseEnv({ ...valid, CMS_URL: 'cms.carsua.app' })).toThrow(/CMS_URL/)
  })

  it('rejects a token or secret under 32 characters and a non-URL origin', () => {
    expect(() => parseEnv({ ...valid, CONSOLE_SERVICE_TOKEN: 'short' })).toThrow(/CONSOLE_SERVICE_TOKEN/)
    expect(() => parseEnv({ ...valid, API_URL: 'carsua.app' })).toThrow(/API_URL/)
  })
})
