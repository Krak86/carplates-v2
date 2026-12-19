import { describe, expect, it } from 'vitest'
import adminConfig from '../../config/admin'
import middlewares from '../../config/middlewares'
import pluginsConfig from '../../config/plugins'
import serverConfig from '../../config/server'
import {
  ADMIN_SESSIONS,
  buildAdminFlags,
  buildBodyMiddleware,
  buildCorsMiddleware,
  buildMcpConfig,
  CORS_ORIGINS_DEV,
  CORS_ORIGINS_PROD,
  SERVER_TRANSFER,
  UPLOAD_SIZE_LIMIT_BYTES
} from './hardening-config'

const prod = { NODE_ENV: 'production' }

// config/admin.ts and config/server.ts take Strapi's `env` helper; a stub that returns the fallback is enough for the keys under test.
type Env = {
  (key: string, fallback?: unknown): unknown
  bool: (key: string, fallback?: boolean) => boolean | undefined
  int: (key: string, fallback?: number) => number | undefined
  array: (key: string) => string[]
}
const stubEnv = Object.assign((key: string, fallback?: unknown) => fallback ?? `value-of-${key}`, {
  bool: (_key: string, fallback?: boolean) => fallback,
  int: (_key: string, fallback?: number) => fallback,
  array: (key: string) => [`value-of-${key}`]
}) as Env
const configParams = { env: stubEnv } as unknown as Parameters<typeof adminConfig>[0]

describe('buildCorsMiddleware', () => {
  it('lists explicit origins, never a wildcard, in production', () => {
    const { name, config } = buildCorsMiddleware(prod)
    expect(name).toBe('strapi::cors')
    expect(config.origin).toEqual(['https://carsua.app'])
    expect(config.origin).not.toContain('*')
  })

  it('adds the local dev servers outside production only', () => {
    expect(buildCorsMiddleware({}).config.origin).toEqual([...CORS_ORIGINS_PROD, ...CORS_ORIGINS_DEV])
    for (const origin of CORS_ORIGINS_DEV) expect(CORS_ORIGINS_PROD).not.toContain(origin)
  })

  it('is read-only and cookie-less (the public API is anonymous, the admin is same-origin)', () => {
    const { config } = buildCorsMiddleware(prod)
    expect(config.credentials).toBe(false)
    expect(config.methods).toEqual(['GET', 'HEAD', 'OPTIONS'])
    expect(config.maxAge).toBeLessThanOrEqual(24 * 60 * 60)
  })
})

describe('config/middlewares.ts', () => {
  const names = middlewares.map(entry => (typeof entry === 'string' ? entry : entry.name))

  it('drops strapi::poweredBy and keeps the rest of the chain in order', () => {
    expect(names).not.toContain('strapi::poweredBy')
    expect(names).toEqual([
      'strapi::logger',
      'strapi::errors',
      'strapi::security',
      'strapi::cors',
      'strapi::query',
      'strapi::body',
      'strapi::session',
      'strapi::favicon',
      'strapi::public'
    ])
  })

  it('configures cors and body explicitly', () => {
    const cors = middlewares.find(entry => typeof entry !== 'string' && entry.name === 'strapi::cors')
    const body = middlewares.find(entry => typeof entry !== 'string' && entry.name === 'strapi::body')
    expect(cors).toMatchObject({ config: { credentials: false } })
    expect(body).toEqual(buildBodyMiddleware())
  })
})

describe('upload size limit', () => {
  it('stays well under Caddy (100 MB) and the 64 MB / 128 MB tmpfs mounts, and the middleware and plugin agree', () => {
    expect(UPLOAD_SIZE_LIMIT_BYTES).toBeLessThanOrEqual(32 * 1024 * 1024)
    expect(buildBodyMiddleware().config.formidable.maxFileSize).toBe(UPLOAD_SIZE_LIMIT_BYTES)
    expect(pluginsConfig().upload?.config?.sizeLimit).toBe(UPLOAD_SIZE_LIMIT_BYTES)
  })

  it('keeps the type allow-list next to the limit', () => {
    expect(pluginsConfig().upload?.config?.security?.allowedTypes).toContain('image/*')
  })
})

describe('admin sessions and flags', () => {
  it('has explicit lifespans, all shorter than Strapi defaults (30 min / 14 d idle / 30 d max)', () => {
    expect(ADMIN_SESSIONS.accessTokenLifespan).toBeLessThanOrEqual(30 * 60)
    expect(ADMIN_SESSIONS.idleRefreshTokenLifespan).toBeLessThan(14 * 24 * 60 * 60)
    expect(ADMIN_SESSIONS.maxRefreshTokenLifespan).toBeLessThan(30 * 24 * 60 * 60)
    expect(ADMIN_SESSIONS.maxSessionLifespan).toBeLessThan(30 * 24 * 60 * 60)
    expect(ADMIN_SESSIONS.idleSessionLifespan).toBeLessThanOrEqual(2 * 60 * 60)
    // An idle limit above its max would never trigger.
    expect(ADMIN_SESSIONS.idleRefreshTokenLifespan).toBeLessThanOrEqual(ADMIN_SESSIONS.maxRefreshTokenLifespan)
    expect(ADMIN_SESSIONS.idleSessionLifespan).toBeLessThanOrEqual(ADMIN_SESSIONS.maxSessionLifespan)
    expect(ADMIN_SESSIONS.accessTokenLifespan).toBeLessThanOrEqual(ADMIN_SESSIONS.idleSessionLifespan)
  })

  it('config/admin.ts passes the sessions through next to the secrets', () => {
    const config = adminConfig(configParams)
    expect(config.auth.sessions).toEqual(ADMIN_SESSIONS)
    expect(config.auth.secret).toBe('value-of-ADMIN_JWT_SECRET')
  })

  it('turns nps, promoteEE and docLinks off in production, even when a FLAG_* variable asks for them', () => {
    expect(buildAdminFlags(prod)).toEqual({ nps: false, promoteEE: false, docLinks: false })
    expect(buildAdminFlags({ ...prod, FLAG_NPS: 'true', FLAG_DOC_LINKS: 'true' })).toEqual({
      nps: false,
      promoteEE: false,
      docLinks: false
    })
  })

  it('keeps the old dev behaviour: on by default, switchable with FLAG_*', () => {
    expect(buildAdminFlags({})).toEqual({ nps: true, promoteEE: true, docLinks: true })
    expect(buildAdminFlags({ FLAG_NPS: 'false' })).toEqual({ nps: false, promoteEE: true, docLinks: true })
  })
})

describe('server transfer', () => {
  it('disables remote data transfer (key read by the @strapi/admin data-transfer middleware)', () => {
    expect(SERVER_TRANSFER).toEqual({ remote: { enabled: false } })
    expect(serverConfig(configParams).transfer).toEqual(SERVER_TRANSFER)
  })
})

describe('Strapi MCP server (dev only)', () => {
  it('is off by default and in the server config', () => {
    expect(buildMcpConfig({})).toEqual({ enabled: false })
    expect(buildMcpConfig({ CMS_MCP_ENABLED: 'false' })).toEqual({ enabled: false })
    expect(buildMcpConfig({ CMS_MCP_ENABLED: '1' })).toEqual({ enabled: false })
    expect(serverConfig(configParams).mcp).toEqual({ enabled: false })
  })

  it('switches on only with the exact flag and no PUBLIC_URL', () => {
    expect(buildMcpConfig({ CMS_MCP_ENABLED: 'true' })).toEqual({ enabled: true })
    expect(buildMcpConfig({ CMS_MCP_ENABLED: 'true', PUBLIC_URL: '' })).toEqual({ enabled: true })
  })

  it('fails the boot when the flag meets the production PUBLIC_URL', () => {
    expect(() => buildMcpConfig({ CMS_MCP_ENABLED: 'true', PUBLIC_URL: 'https://cms.carsua.app' })).toThrow(/dev only/)
    expect(() => buildMcpConfig({ ...prod, CMS_MCP_ENABLED: 'true', PUBLIC_URL: 'https://cms.carsua.app' })).toThrow(
      /dev only/
    )
    // Not enabled: PUBLIC_URL alone is the normal production setting.
    expect(buildMcpConfig({ PUBLIC_URL: 'https://cms.carsua.app' })).toEqual({ enabled: false })
  })
})
