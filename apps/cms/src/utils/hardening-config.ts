// Production hardening of the Strapi config (plan 3.8b). Pure functions over an env-like record so they are unit-tested without booting
// Strapi; config/admin.ts, config/server.ts, config/middlewares.ts and config/plugins.ts only call them with `process.env`.
// Every key below was checked against the installed @strapi packages (5.67.0), not against the docs.

import type { EnvSource } from './upload-config'

const isProduction = (env: EnvSource): boolean => env.NODE_ENV === 'production'

const HOUR = 60 * 60
const DAY = 24 * HOUR

// --- CORS (strapi::cors) -----------------------------------------------------------------------------------------------------------
// Strapi's default is `origin: '*'` with `credentials: true`. The admin panel is same-origin and never needs CORS; the only browser
// consumers of /api are carsua.app (and the Vue admin served from it). Astro / Next fetch server-side, which CORS does not touch.
export const CORS_ORIGINS_PROD = ['https://carsua.app'] as const
// Dev: the Vite web app (:5173) and the Angular admin (:4200), see apps/web/vite.config.ts.
export const CORS_ORIGINS_DEV = ['http://localhost:5173', 'http://localhost:4200'] as const

export const buildCorsMiddleware = (env: EnvSource) => ({
  name: 'strapi::cors',
  config: {
    origin: isProduction(env) ? [...CORS_ORIGINS_PROD] : [...CORS_ORIGINS_PROD, ...CORS_ORIGINS_DEV],
    // The public API is read-only and anonymous: no cookies cross origins, no writes from a browser on another origin.
    credentials: false,
    methods: ['GET', 'HEAD', 'OPTIONS'],
    headers: ['Content-Type', 'Accept'],
    // Default is one year; a changed origin list should reach browsers within a day.
    maxAge: DAY
  }
})

// --- Admin sessions (config/admin.ts, `admin.auth.sessions`, seconds) ----------------------------------------------------------------
// Defaults: access token 30 min, idle refresh 14 d, max refresh 30 d, idle session 2 h, max session 30 d. One owner behind
// Cloudflare Access (24 h), so a stolen cookie should die much sooner than a month.
export const ADMIN_SESSIONS = {
  accessTokenLifespan: 15 * 60,
  idleSessionLifespan: 2 * HOUR,
  maxSessionLifespan: 12 * HOUR,
  idleRefreshTokenLifespan: 2 * DAY,
  maxRefreshTokenLifespan: 7 * DAY
} as const

// Admin UI flags: nps survey, Enterprise promos and doc links are noise (and extra outbound calls) on a single-owner prod admin.
// Dev keeps Strapi's defaults unless a FLAG_* variable says otherwise.
export const buildAdminFlags = (env: EnvSource) => {
  const flag = (name: string): boolean => (isProduction(env) ? false : env[name] !== 'false')
  return {
    nps: flag('FLAG_NPS'),
    promoteEE: flag('FLAG_PROMOTE_EE'),
    docLinks: flag('FLAG_DOC_LINKS')
  }
}

// --- Data transfer (config/server.ts) ------------------------------------------------------------------------------------------------
// `strapi transfer` over the network is enabled whenever a transfer token salt is set (it is: the salt is a secret in prod). The CMS has
// no remote to push to or pull from, so the endpoint answers 404 (@strapi/admin data-transfer middleware).
export const SERVER_TRANSFER = { remote: { enabled: false } } as const

// --- Strapi's own MCP server (config/server.ts `mcp`, plan 3.9) ---------------------------------------------------------------------
// POST /mcp is registered with `auth: false` and authenticates an admin API token itself, so it must never be reachable in production:
// off unless CMS_MCP_ENABLED=true, and `true` together with PUBLIC_URL (only the prod compose sets it) fails the boot. NODE_ENV cannot tell
// dev from prod here: the image sets NODE_ENV=production for the local container too. Local use: docs/deploy.md "Strapi MCP (dev only)".
export const buildMcpConfig = (env: EnvSource): { enabled: boolean } => {
  const enabled = env.CMS_MCP_ENABLED?.trim() === 'true'
  if (enabled && (env.PUBLIC_URL?.trim() ?? '') !== '') {
    throw new Error('CMS_MCP_ENABLED=true is dev only: remove it where PUBLIC_URL is set (production)')
  }
  return { enabled }
}

// --- Upload size (config/plugins.ts + strapi::body) ----------------------------------------------------------------------------------
// formidable writes the whole file to /tmp (a tmpfs inside the container's 768 MB mem_limit) before the upload plugin looks at it, and
// sharp then makes thumbnails in memory. Caddy allows 100 MB, so Strapi's own limits have to sit well under it: strapi::body's
// formidable.maxFileSize rejects early (413, before the disk), the plugin's sizeLimit is the same number for the media library's message.
export const UPLOAD_SIZE_LIMIT_BYTES = 25 * 1024 * 1024

export const buildBodyMiddleware = () => ({
  name: 'strapi::body',
  config: {
    formidable: { maxFileSize: UPLOAD_SIZE_LIMIT_BYTES }
  }
})
