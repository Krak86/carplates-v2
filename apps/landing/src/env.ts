import { z } from 'zod'

const urlNoSlash = (fallback: string) =>
  z
    .url()
    .default(fallback)
    .transform(v => v.replace(/\/+$/, ''))

/**
 * Build-time settings, the one place they are read. Cloudflare Pages: project variables (the token as a Secret);
 * locally: a git-ignored `apps/landing/.env.local`. Nothing here ships to the browser.
 */
export const PROD_URLS = {
  site: 'https://data.carsua.app',
  app: 'https://carsua.app'
} as const

/** `astro dev`: links point at the other local dev servers (`pnpm dev` web on 5173), not at production. */
export const DEV_URLS = {
  site: 'http://localhost:4321',
  app: 'http://localhost:5173'
} as const

export const CONTENT_SOURCES = ['live', 'offline'] as const
export type ContentSource = (typeof CONTENT_SOURCES)[number]
export const DEFAULT_CONTENT_SOURCE: ContentSource = 'live'

const envSchemaFor = (urls: { site: string; app: string }) =>
  z.object({
    /**
     * `offline` makes every loader return an empty collection without a request. Only for GitHub CI (type-check, landing build):
     * Cloudflare Bot Fight Mode answers 403 to runner IPs, so CI cannot read production. Cloudflare Pages and local builds stay `live`.
     */
    CONTENT_SOURCE: z.enum(CONTENT_SOURCES).default(DEFAULT_CONTENT_SOURCE),
    /** Public origin of this site: canonical, hreflang, sitemap, OG urls. */
    SITE_URL: urlNoSlash(urls.site),
    /** The main app (apps/web): every link from the landing to it (nav, footer, "open in app", hero CTA). */
    APP_URL: urlNoSlash(urls.app),
    /** Strapi (apps/cms). Public read of published content works without a token. */
    CMS_URL: urlNoSlash('https://cms.carsua.app'),
    /**
     * The `builds` API token (find / findOne on the four types). Optional: without it the loaders use the public role.
     * It can read drafts, so every request still passes `status=published`.
     */
    CMS_API_TOKEN: z
      .string()
      .trim()
      .optional()
      .transform(v => (v ? v : undefined)),
    /** Our own public API (apps/api): brands and region stats. */
    CARSUA_API_URL: urlNoSlash('https://carsua.app'),
    /** How many of the biggest makes get a `/brands/<make>` page (one API call each). */
    BRANDS_LIMIT: z.coerce.number().int().min(1).max(200).default(30)
  })
export type Env = z.infer<ReturnType<typeof envSchemaFor>>

/** `dev` only changes the defaults of the two link origins; an explicit variable always wins. */
export function parseEnv(source: Record<string, unknown>, dev = false): Env {
  const result = envSchemaFor(dev ? DEV_URLS : PROD_URLS).safeParse(source)
  if (!result.success) {
    throw new Error(`Invalid landing build settings: ${z.prettifyError(result.error)}`)
  }
  return result.data
}

// `import.meta.env` carries `.env.local` (Vite), `process.env` the CI / Pages variables; the latter wins.
export const env: Env = parseEnv(
  { ...(import.meta.env as Record<string, unknown> | undefined), ...process.env },
  import.meta.env.DEV === true
)
