import type { Core } from '@strapi/strapi'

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
  webhooks: {
    populateRelations: env.bool('WEBHOOKS_POPULATE_RELATIONS', false)
  }
})

export default config
