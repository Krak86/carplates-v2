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
export const envSchema = z.object({
  /** Public origin of this site: canonical, hreflang, sitemap, OG urls. */
  SITE_URL: urlNoSlash('https://data.carsua.app'),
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
export type Env = z.infer<typeof envSchema>

export function parseEnv(source: Record<string, unknown>): Env {
  const result = envSchema.safeParse(source)
  if (!result.success) {
    throw new Error(`Invalid landing build settings: ${z.prettifyError(result.error)}`)
  }
  return result.data
}

// `import.meta.env` carries `.env.local` (Vite), `process.env` the CI / Pages variables; the latter wins.
export const env: Env = parseEnv({ ...(import.meta.env as Record<string, unknown> | undefined), ...process.env })
