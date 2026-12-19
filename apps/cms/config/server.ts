import type { Core } from '@strapi/strapi'
import { buildMcpConfig, SERVER_TRANSFER } from '../src/utils/hardening-config'

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Server => ({
  host: env('HOST', '0.0.0.0'),
  port: env.int('PORT', 1337),
  // Prod (docker-compose.prod.yml): TLS ends at Cloudflare / Caddy, so Koa must trust X-Forwarded-Proto, otherwise `ctx.request.secure` is
  // false and the admin session cookies are issued without `Secure`. Off in dev (no proxy in front).
  proxy: { koa: env.bool('IS_PROXIED', false) },
  // Public origin (admin links, upload URLs); empty = derive from the request (dev).
  url: env('PUBLIC_URL', ''),
  app: {
    keys: env.array('APP_KEYS')!
  },
  // Remote data transfer off: the transfer token salt is set (admin requires it), which would otherwise switch the endpoint on.
  transfer: SERVER_TRANSFER,
  // Strapi's own MCP server (`/mcp`, admin API token): dev only, off by default, refuses to boot in prod (plan 3.9).
  mcp: buildMcpConfig(process.env),
  webhooks: {
    populateRelations: env.bool('WEBHOOKS_POPULATE_RELATIONS', false)
  }
})

export default config
