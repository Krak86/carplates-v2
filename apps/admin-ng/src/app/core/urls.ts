import { isDevMode } from '@angular/core'

/** Every URL the admin talks to lives here (same origin; dev proxy in `proxy.conf.json`). */
export const API_BASE = '/api'
export const SESSION_URL = `${API_BASE}/auth/me`
export const LOGOUT_URL = `${API_BASE}/auth/logout`
export const GRAPHQL_URL = `${API_BASE}/graphql`
/** The public site, where sign-in happens (the session cookie is shared on the same origin). In dev the site runs on its own port (`pnpm dev`). */
const SITE_ORIGIN = isDevMode() ? 'http://localhost:5173' : ''
export const SITE_URL = `${SITE_ORIGIN}/`
export const SIGN_IN_URL = SITE_URL
/** The classic (React) admin inside the site: users, stats, server, logs, vectors, chat quality, dashboards. */
export const SITE_ADMIN_URL = `${SITE_ORIGIN}/admin`
/** The Vue content admin (drafts, content gaps), a static app at /admin-vue/ on the same origin. In dev the site's Vite proxy forwards it (`pnpm dev:vue`). */
export const VUE_ADMIN_URL = `${SITE_ORIGIN}/admin-vue/`
/** The Strapi CMS admin (articles, data stories, FAQ, landing blocks, media); another host behind Cloudflare Access. In dev: the local Strapi (`pnpm dev:cms`). */
/** The public Astro landing (Cloudflare Pages). In dev: `pnpm dev:landing`. */
export const LANDING_URL = isDevMode() ? 'http://localhost:4321/' : 'https://data.carsua.app/'
export const CMS_ADMIN_URL = isDevMode() ? 'http://localhost:1337/admin' : 'https://cms.carsua.app/admin'
