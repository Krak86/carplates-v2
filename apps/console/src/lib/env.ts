import { z } from 'zod'

const noTrailingSlash = (url: string): string => url.replace(/\/+$/, '')

/** Every server env var of the console. Nothing here is `NEXT_PUBLIC_`: no value reaches a client component. */
export const envSchema = z.object({
  /** Origin the console is served from (Google redirect URI = `<origin>/api/auth/callback/google`). */
  BETTER_AUTH_URL: z.url().transform(noTrailingSlash),
  /** Signs and encrypts the session cookie; rotating it signs everyone out. */
  BETTER_AUTH_SECRET: z.string().min(32),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  /** Origin of apps/api (`https://carsua.app` in production). */
  API_URL: z.url().transform(noTrailingSlash),
  /** Same value as `CONSOLE_SERVICE_TOKEN` in apps/api (sent as `x-service-token`). */
  CONSOLE_SERVICE_TOKEN: z.string().min(32),
  /** Origin of the Strapi CMS (`https://cms.carsua.app`). Optional with the token: unset = the story preview page says it is not configured. */
  CMS_URL: z.url().transform(noTrailingSlash).optional(),
  /** A read-only Strapi content API token (find on data-stories), used only server-side by `lib/strapi.ts` to read drafts. */
  CMS_PREVIEW_TOKEN: z.string().min(1).optional()
})

export type Env = z.infer<typeof envSchema>

/** Parses a raw env; the error names the failing variables, never their values. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = envSchema.safeParse(source)
  if (parsed.success) return parsed.data
  const problems = parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`)
  throw new Error(`Invalid console environment (${problems.join('; ')})`)
}

let cached: Env | undefined

/** The one place `process.env` is read: parsed on first use (not at import, so `next build` needs no secrets), then reused. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env)
  return cached
}
