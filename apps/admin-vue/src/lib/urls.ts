import { ADMIN_CMS_PATH, ADMIN_STORY_DRAFT_PATH } from '@carplates/shared'

// Every URL the admin talks to lives here (same origin; the dev proxies are in `vite.config.ts`).
export const API_BASE = '/api'
export const SESSION_URL = `${API_BASE}/auth/me`
export const LOGOUT_URL = `${API_BASE}/auth/logout`
/** Read-only Strapi lists (drafts included) through the admin-only api proxy. The Strapi token stays on the server (Phase 4 step 3). */
export const CMS_LIST_URL = ADMIN_CMS_PATH
/** The one write: create an unpublished data story (4.6). A separate api route and a separate Strapi token (create only). */
export const CMS_STORY_DRAFT_URL = ADMIN_STORY_DRAFT_PATH

// The public site, where sign-in happens (the session cookie is shared on the same origin). In dev it runs on its own port (`pnpm dev`).
const SITE_ORIGIN = import.meta.env.DEV ? 'http://localhost:5173' : ''
export const SITE_URL = `${SITE_ORIGIN}/`
export const SIGN_IN_URL = SITE_URL
/** The classic (React) admin inside the site: users, stats, server, logs, vectors, chat quality, dashboards. */
export const SITE_ADMIN_URL = `${SITE_ORIGIN}/admin`
/** The Strapi CMS admin (another host behind Cloudflare Access). In dev: the local Strapi (`pnpm cms:up`). */
export const CMS_ADMIN_URL = import.meta.env.DEV ? 'http://localhost:1337/admin' : 'https://cms.carsua.app/admin'
/** The public Astro landing (Cloudflare Pages). In dev: `pnpm dev:landing`. */
export const LANDING_URL = import.meta.env.DEV ? 'http://localhost:4321/' : 'https://data.carsua.app/'
/** The public GraphQL endpoint (`makes` is public; the admin-only fields need the session cookie, which rides along on the same origin). */
export const GRAPHQL_URL = `${API_BASE}/graphql`
