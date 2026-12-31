import { z } from 'zod'
import { CHAT_MODES } from '@carplates/shared'
import type { ChatMode } from '@carplates/shared'

const boolish = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform(v => v === 'true' || v === '1')

/** Like `boolish` but true when unset: only an explicit `false` / `0` turns it off. */
const onByDefault = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform(v => v !== 'false' && v !== '0')

const DEV_DB_CREDENTIALS = 'carplates:carplates@'

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  /** Dev default only; production refuses to boot with it (see `assertProductionEnv`). */
  DATABASE_URL: z.string().default(`postgres://${DEV_DB_CREDENTIALS}localhost:5432/carplates`),
  /** API pool and session limits (CWE-400); 0 disables a timeout. Ingest does not use these. */
  DB_POOL_MAX: z.coerce.number().int().positive().default(10),
  DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().nonnegative().default(5000),
  DB_IDLE_TIMEOUT_MS: z.coerce.number().int().nonnegative().default(30000),
  /** 30 s, not 15: a cold-cache advanced search (16M-row view, ~28k scattered pages) takes up to ~12 s right after an ingest refresh. */
  DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().nonnegative().default(30000),
  DB_IDLE_IN_TX_TIMEOUT_MS: z.coerce.number().int().nonnegative().default(30000),
  DB_LOCK_TIMEOUT_MS: z.coerce.number().int().nonnegative().default(5000),

  /** Absolute or relative path to the built web app; unset in dev (Vite serves it). */
  WEB_DIST_DIR: z.string().optional(),
  PUBLIC_SITE_URL: z.string().default('http://localhost:3000'),
  /** JSON written every minute by `infra/vps/container-status.sh` (admin Server tab); unset = no container list. */
  CONTAINER_STATUS_FILE: z.string().optional(),

  NHTSA_BASE_URL: z.string().default('https://vpic.nhtsa.dot.gov/api/vehicles'),
  /** Separate host from vPIC decoding above — NHTSA's 5-star crash test ratings API, US-market vehicles only. */
  NHTSA_SAFETY_RATINGS_BASE_URL: z.string().default('https://api.nhtsa.gov'),

  PLATE_RECOGNIZER_CLOUD_URL: z.string().default('https://api.platerecognizer.com/v1/plate-reader/'),
  /** Absent → the cloud recognize route answers 503. */
  PLATE_RECOGNIZER_CLOUD_TOKEN: z.string().optional(),
  /** Soft ceiling on cloud lookups per calendar month, to stay under the free-tier cap with headroom. */
  PLATE_RECOGNIZER_MONTHLY_BUDGET: z.coerce.number().int().positive().default(2000),
  /** Global opt-in for the paid cloud fallback — off by default even with a token set; must be explicitly enabled. */
  PLATE_RECOGNIZER_CLOUD_ENABLED: boolish,

  /** Own-model ALPR container (services/alpr, `pnpm alpr:up`). Absent → the local recognize route answers 503. */
  ALPR_LOCAL_URL: z.string().optional(),
  /** Speech-to-text container (services/asr, `pnpm asr:up`). Absent → voice input is off and `/api/speech/transcribe` answers 503. */
  ASR_LOCAL_URL: z.string().optional(),
  /** Where the embedder's ONNX weights live (semantic search): baked into the image at `/app/models` and set in the compose file, never downloaded
   *  at runtime. Unset in development = `scripts/.cache/models` (what `pnpm ai:index` fills); unset in production = the route answers 503. */
  AI_MODEL_CACHE_DIR: z.string().min(1).optional(),
  /** Shared secret the ALPR container requires in `x-alpr-key` (same `ALPR_API_KEY` on both sides). Unset → no header, ALPR open; required in production. */
  ALPR_API_KEY: z.string().optional(),
  /** Serves `GET|POST /api/graphql` (Apollo Server 6 + Pothos, docs/stack-expansion-plan.md Phase 1). Off by default: the route does not exist. */
  GRAPHQL_ENABLED: boolish,
  /** Shared secret the Next console sends in `x-service-token` (`GET /api/admin/check`, later GraphQL admin scope). Unset → those routes answer 401. */
  CONSOLE_SERVICE_TOKEN: z.string().min(32).optional(),
  /** Photo vs registry check: send the car's class and body colour (read by the ALPR) with a plate recognize response.
   *  Off by default until `services/alpr/scripts/eval-vehicle.mjs` shows < 2 % false mismatches (docs/features-reference.md). */
  PHOTO_VEHICLE_CHECK: boolish,
  /** Car make/model guess for a photo without a readable plate (`POST /api/recognize/model`, docs/photo-model-guess-plan.md). Off by default: the route answers 503. */
  PHOTO_MODEL_GUESS: boolish,

  /** Private R2 bucket for shared photo links (S3 API). All of endpoint + both keys needed (and ALPR_LOCAL_URL for the face blur),
   *  else `POST /api/shares` answers 503. The token is scoped to this bucket only, separate from the backup token. */
  SHARES_R2_ENDPOINT: z.string().optional(),
  SHARES_R2_BUCKET: z.string().default('carsua-shares'),
  SHARES_R2_ACCESS_KEY_ID: z.string().optional(),
  SHARES_R2_SECRET_ACCESS_KEY: z.string().optional(),

  /** AUTO.RIA's free "check a car" answer, the fallback for plates our registry lacks (pre-2013). Unofficial, undocumented
   *  endpoint capped at 5 calls / 90 s per IP, so it is opt-in: off unless explicitly enabled. */
  RIA_CHECK_ENABLED: boolish,
  RIA_CHECK_BASE_URL: z.string().default('https://auto.ria.com'),

  /** CarAPIS listings for the "Cars for sale" block (docs/market-plan.md). Absent → the feature is off. **Secret**: `.env` / the
   *  deploy secret only. Free tier = 100 requests/day, counted by the API itself. */
  CARAPIS_API_KEY: z.string().optional(),
  CARAPIS_BASE_URL: z.string().default('https://api.carapis.com/apix/api'),
  /** Kill switch for the Ukrainian (Auto.ria, delivered by CarAPIS) rows: on unless set to `false` / `0`. */
  MARKET_UA_ENABLED: onByDefault,
  /** Show "requests left today" in the section: on unless set to `false` / `0` (the admin Server tab always shows it). */
  MARKET_SHOW_BUDGET: onByDefault,

  /** Ukraine Alarm API key (docs/alarm-plan.md). **Secret**. Absent (and no mock) → `GET /api/alarms` answers 503 and no poller runs. */
  ALARM_API_KEY: z.string().optional(),
  ALARM_BASE_URL: z.string().default('https://api.ukrainealarm.com'),
  /**
   * Seconds between upstream polls. Stfalcon confirmed 2026-11-06: **2 requests/min per key**, so 30 s sits exactly on the limit
   * (a restart, the daily `/regions` call or a second instance trips a 429); 40 s leaves headroom. Min 30 keeps a misconfig under it.
   */
  ALARM_POLL_SECONDS: z.coerce.number().int().min(30).max(300).default(40),
  /** Dev only: serve a fixed fake alert list instead of calling upstream. Ignored in production. */
  ALARM_MOCK: boolish,

  /** Kill switch for the remote MCP endpoint `/api/mcp` (docs/mcp-plan.md): on unless set to `false` / `0`; off answers 404. */
  MCP_ENABLED: onByDefault,

  /** Dev only: answer the AI chat from a canned fake provider (no Gemini key needed). Ignored in production. */
  AI_CHAT_FAKE: boolish,
  /** Absent → the chat is off in production (and in dev unless AI_CHAT_FAKE). A secret: never log it. */
  GEMINI_API_KEY: z.string().min(1).optional(),
  /** Verified against models.list on 2026-12-10 (docs/ai-chat-plan.md "Phase B decisions"). */
  GEMINI_CHAT_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
  /** Who answers the chat (docs/local-llm-plan.md): `gemini` | `local` | `gemini_first` | `local_first`. A string, so a typo cannot stop the API (see `aiChatProvider`). */
  AI_CHAT_MODE: z.string().default('gemini'),
  /** Root of the local model server, without `/v1` (llama-server; LM Studio in dev). Used in every mode except `gemini`. */
  LOCAL_LLM_URL: z.string().url().default('http://localhost:1234'),
  /** `local_first`: how long to wait for the local model's first word before Gemini takes over. */
  AI_CHAT_LOCAL_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(15_000),
  /** Gemini calls per day (a tool question costs 2), counted per America/Los_Angeles day like Google's quota (free tier: 500 RPD). */
  AI_DAILY_BUDGET: z.coerce.number().int().min(1).max(100_000).default(400),

  PIXABAY_BASE_URL: z.string().default('https://pixabay.com/api/'),
  /** Absent → the photos route answers 503. */
  PIXABAY_API_KEY: z.string().optional(),

  /** Default hero-image strategy for /api/wiki (a request's `?source=` overrides it, for A/B comparison).
   *  `commons` = year-aware Wikimedia Commons file search, falling back to the article lead image;
   *  `wiki` = the article lead image only (always the newest generation). */
  WIKI_IMAGE_SOURCE: z.enum(['commons', 'wiki']).default('commons'),

  /** OAuth 2.0 Web client id from Google Cloud Console (Credentials). Absent → sign-in is unavailable
   *  (`GET /api/auth/config` answers `googleClientId: null`, `POST /api/auth/google` 503). Not a secret. */
  GOOGLE_CLIENT_ID: z.string().optional(),
  /** Telegram Login Widget: bot token from @BotFather (**secret**, verifies the signature) + the bot's public username
   *  (no `@`). Both needed, else Telegram sign-in is unavailable (`telegramBotUsername: null`, `POST /api/auth/telegram` 503).
   *  The site domain must be set with BotFather `/setdomain` (https only — test through a tunnel). */
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_BOT_USERNAME: z.string().optional(),
  /** Server secret (≥ 32 chars) keying the HMAC of email sign-in codes. Required in production; dev falls back to a fixed value. */
  AUTH_SECRET: z.string().min(32).optional(),
  /** Transactional mail transport: `log` (dev default, prints to the API log), `smtp` (Mailpit / any provider) or `resend`. */
  MAIL_TRANSPORT: z.enum(['log', 'smtp', 'resend']).default('log'),
  /** Sends code / notice / contact mails through a BullMQ queue on `REDIS_URL` (retries, failed set). Needs `REDIS_URL`; Redis
   *  down at enqueue time falls back to a direct send. The digest is always direct. Off = every mail is sent inline. */
  MAIL_QUEUE: boolish,
  RESEND_API_KEY: z.string().optional(),
  SMTP_URL: z.string().default('smtp://localhost:1025'),
  MAIL_FROM: z.string().default('carsua.app <no-reply@localhost>'),
  MAIL_REPLY_TO: z.string().optional(),
  /** Private inbox that receives `/contact` form messages; falls back to `MAIL_REPLY_TO`. Neither set → the form is disabled (`enabled: false`, POST 503). */
  CONTACT_TO: z.string().optional(),
  /** Sender of the monthly digest (a separate subdomain keeps its reputation apart from the sign-in codes); falls back to `MAIL_FROM`. */
  MAIL_FROM_NEWS: z.string().optional(),
  /** Monthly "what's new" digest to opted-in users: sent on the 1st for the previous month. Off by default (never mails from dev/stage data). */
  DIGEST_ENABLED: boolish,
  /** Cloudflare Turnstile on "send code". Site key is public; absent secret → the check is skipped (dev). */
  TURNSTILE_SITE_KEY: z.string().optional(),
  TURNSTILE_SECRET_KEY: z.string().optional(),
  /** Days a deleted account can still be restored by signing in before it is purged. */
  ACCOUNT_DELETION_GRACE_DAYS: z.coerce.number().int().min(1).max(90).default(14),
  /** Session cookie lifetime; each request in the second half of it extends the session again (sliding). */
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(30),

  /** Admin Statistics tab: live PostHog numbers via the HogQL query API. Needs a *personal* API key (scope: query:read),
   *  not the public project key the web app uses. Absent → the tab shows only first-party counts + dashboard links. */
  POSTHOG_PERSONAL_API_KEY: z.string().optional(),
  POSTHOG_PROJECT_ID: z.string().optional(),
  /** Use https://us.posthog.com for a US-cloud project. */
  POSTHOG_API_HOST: z.string().default('https://eu.posthog.com'),
  /** Admin Statistics tab: Cloudflare edge traffic (GraphQL Analytics). A token with only "Zone > Analytics > Read" on the
   *  zone, plus the zone id. Absent → the card shows a "not connected" hint. */
  CLOUDFLARE_API_TOKEN: z.string().optional(),
  CLOUDFLARE_ZONE_ID: z.string().optional(),
  /** Sentry organization slug — only used to build the dashboard link on the admin Statistics tab. */
  SENTRY_ORG_SLUG: z.string().optional(),

  /** Set when running behind a reverse proxy (Caddy/Cloudflare) so per-IP rate limits see the client IP from
   *  X-Forwarded-For, not the proxy's. Leave off when the API is exposed directly — the header would be spoofable. */
  TRUST_PROXY: boolish,

  /** Turns the global per-IP throttle off for local load tests (`pnpm load-test`). Ignored when NODE_ENV=production. */
  THROTTLE_DISABLED: boolish,

  /** `redis://[:password@]host:port` of the shared Redis (throttler counters, the BullMQ mail queue). Unset = counters stay
   *  in each process's memory (dev, tests). Redis down at runtime degrades to that memory store, never to a 5xx. */
  REDIS_URL: z.string().min(1).optional(),

  /** Racer multiplayer limits (docs/race-multiplayer-plan.md section 5). Unset = the default in `DEFAULT_RACE_LIMITS` (packages/shared/src/race.ts). */
  RACE_LOBBY_MAX: z.coerce.number().int().min(2).max(5000).optional(),
  RACE_ROOMS_MAX: z.coerce.number().int().min(1).max(2500).optional(),
  RACE_PER_IP_MAX: z.coerce.number().int().min(1).max(100).optional(),
  RACE_CONNECTS_PER_MINUTE: z.coerce.number().int().min(1).max(600).optional(),
  RACE_IDLE_SECONDS: z.coerce.number().int().min(10).max(3600).optional(),
  RACE_IDLE_GRACE_SECONDS: z.coerce.number().int().min(5).max(600).optional(),
  RACE_RACE_IDLE_SECONDS: z.coerce.number().int().min(10).max(600).optional(),
  RACE_RACE_MAX_SECONDS: z.coerce.number().int().min(60).max(3600).optional(),
  RACE_CHALLENGE_SECONDS: z.coerce.number().int().min(5).max(300).optional(),
  RACE_DECLINE_COOLDOWN_SECONDS: z.coerce.number().int().min(0).max(3600).optional(),
  RACE_INCOMING_MAX: z.coerce.number().int().min(1).max(50).optional(),
  /** The race finish in km (default 10): only the e2e / a test server shortens it. */
  RACE_FINISH_KM: z.coerce.number().min(0.01).max(10).optional(),
  RACE_REROLL_SECONDS: z.coerce.number().int().min(0).max(600).optional(),

  /** Base URL of the internal Loki (`http://loki:3100`) behind the admin Logs tab. Unset = the tab shows "logs are not configured". Loki
   *  down at runtime = a typed "unavailable" answer, never a 5xx. */
  LOKI_URL: z.string().url().optional(),

  /** Base URL of the internal Strapi (`http://cms:1337` in production, `http://localhost:1337` in dev) behind the Vue admin's drafts
   *  proxy (`GET /api/admin/cms/:type`). Needs `CMS_DRAFTS_TOKEN` too; either unset = a typed 503. */
  CMS_URL: z.string().url().optional(),
  /** A **read-only** Strapi content API token (find on the four content types, nothing else); Strapi serves drafts only to a token.
   *  Server-side only: never the `builds` token and never sent to a browser. */
  CMS_DRAFTS_TOKEN: z.string().min(1).optional(),
  /** A Strapi **Custom** token with only `create` on Data stories (no find / update / delete / publish), behind the Vue admin's story
   *  quick-create (`POST /api/admin/cms/data-stories`). Needs `CMS_URL` too; either unset = a typed 503. Never the read-only drafts token. */
  CMS_STORY_CREATE_TOKEN: z.string().min(1).optional(),

  /** Swagger UI at /api/docs — off in production unless explicitly enabled. */
  ENABLE_SWAGGER: boolish,

  /** Telemetry is inert unless BOTH the flag is set AND the DSN is present. */
  ENABLE_TELEMETRY: boolish,
  SENTRY_DSN: z.string().optional(),
  SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0.1),
  GIT_SHA: z.string().optional()
})

export type Env = z.infer<typeof envSchema>

let cached: Env | undefined

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  if (cached) return cached
  const parsed = envSchema.safeParse(source)
  if (!parsed.success) {
    const issues = parsed.error.issues.map(i => `  ${i.path.join('.')}: ${i.message}`).join('\n')
    throw new Error(`Invalid environment:\n${issues}`)
  }
  assertProductionEnv(parsed.data)
  cached = parsed.data
  return cached
}

/** Refuses to boot a misconfigured production: dev CORS reflects any origin, and email codes need a real HMAC key. */
function assertProductionEnv(env: Env): void {
  if (env.NODE_ENV !== 'production') return
  const problems: string[] = []
  if (!env.AUTH_SECRET) problems.push('AUTH_SECRET is required')
  if (env.DATABASE_URL.includes(DEV_DB_CREDENTIALS))
    problems.push('DATABASE_URL is required and must not use the dev credentials')
  if (/localhost|127\.0\.0\.1/.test(env.PUBLIC_SITE_URL))
    problems.push('PUBLIC_SITE_URL must be the public https origin')
  if (env.MAIL_TRANSPORT === 'log') problems.push('MAIL_TRANSPORT must be smtp or resend')
  if (env.MAIL_QUEUE && !env.REDIS_URL) problems.push('REDIS_URL is required for MAIL_QUEUE')
  if (env.MAIL_TRANSPORT === 'resend' && !env.RESEND_API_KEY) problems.push('RESEND_API_KEY is required for resend')
  // Fail closed: an unset Turnstile secret passes every token, an unset ALPR key leaves the container open.
  if (!env.TURNSTILE_SECRET_KEY) problems.push('TURNSTILE_SECRET_KEY is required')
  if (!env.ALPR_API_KEY) problems.push('ALPR_API_KEY is required')
  if (problems.length) throw new Error(`Invalid production environment:\n${problems.map(p => `  ${p}`).join('\n')}`)
}

/** Dev/test fallback so email sign-in works without configuration; never reachable in production (asserted above). */
export const authSecret = (env: Env): string => env.AUTH_SECRET ?? 'dev-only-auth-secret-not-for-production!!'
export const turnstileEnabled = (env: Env): boolean => Boolean(env.TURNSTILE_SECRET_KEY && env.TURNSTILE_SITE_KEY)

export const throttleDisabled = (env: Env): boolean => env.THROTTLE_DISABLED && env.NODE_ENV !== 'production'
/** Sentry runs in production only: `pnpm dev` and test servers never report, even with the flag and a DSN in the local env. */
export const telemetryEnabled = (env: Env): boolean =>
  env.NODE_ENV === 'production' && env.ENABLE_TELEMETRY && Boolean(env.SENTRY_DSN)
export const swaggerEnabled = (env: Env): boolean => env.ENABLE_SWAGGER || env.NODE_ENV !== 'production'
export const plateRecognizerCloudEnabled = (env: Env): boolean =>
  env.PLATE_RECOGNIZER_CLOUD_ENABLED && Boolean(env.PLATE_RECOGNIZER_CLOUD_TOKEN)
export const posthogQueryEnabled = (env: Env): boolean =>
  Boolean(env.POSTHOG_PERSONAL_API_KEY) && Boolean(env.POSTHOG_PROJECT_ID)
export const cloudflareAnalyticsEnabled = (env: Env): boolean =>
  Boolean(env.CLOUDFLARE_API_TOKEN) && Boolean(env.CLOUDFLARE_ZONE_ID)
export const alprLocalEnabled = (env: Env): boolean => Boolean(env.ALPR_LOCAL_URL)
export const asrEnabled = (env: Env): boolean => Boolean(env.ASR_LOCAL_URL)
export const sharesStorageConfigured = (env: Env): boolean =>
  Boolean(env.SHARES_R2_ENDPOINT && env.SHARES_R2_ACCESS_KEY_ID && env.SHARES_R2_SECRET_ACCESS_KEY)
export const sharesEnabled = (env: Env): boolean => sharesStorageConfigured(env) && alprLocalEnabled(env)
export const lokiEnabled = (env: Env): boolean => Boolean(env.LOKI_URL)
export const cmsDraftsEnabled = (env: Env): boolean => Boolean(env.CMS_URL && env.CMS_DRAFTS_TOKEN)
export const cmsStoryCreateEnabled = (env: Env): boolean => Boolean(env.CMS_URL && env.CMS_STORY_CREATE_TOKEN)
export const marketEnabled = (env: Env): boolean => Boolean(env.CARAPIS_API_KEY)
export const DEFAULT_CHAT_MODE: ChatMode = 'gemini'

const knownChatMode = (value: string): ChatMode | undefined => CHAT_MODES.find(m => m === value.trim())

/**
 * Who answers the chat: the dev fake wins when `AI_CHAT_FAKE` is set (never in production), else `AI_CHAT_MODE`.
 * Without a Gemini key, `gemini` means the chat is off (null) and the other modes act as `local`.
 */
export const aiChatProvider = (env: Env): 'fake' | ChatMode | null => {
  if (env.AI_CHAT_FAKE && env.NODE_ENV !== 'production') return 'fake'
  const mode = knownChatMode(env.AI_CHAT_MODE) ?? DEFAULT_CHAT_MODE
  if (env.GEMINI_API_KEY) return mode
  return mode === 'gemini' ? null : 'local'
}

/** What to log at boot when `AI_CHAT_MODE` is not followed as written. */
export const aiChatModeWarning = (env: Env): string | null => {
  if (!env.AI_CHAT_MODE.trim()) return null
  const mode = knownChatMode(env.AI_CHAT_MODE)
  if (!mode) return `unknown AI_CHAT_MODE, using ${DEFAULT_CHAT_MODE}`
  if ((mode === 'gemini_first' || mode === 'local_first') && !env.GEMINI_API_KEY)
    return `AI_CHAT_MODE=${mode} without GEMINI_API_KEY acts as local`
  return null
}
export const pixabayEnabled = (env: Env): boolean => Boolean(env.PIXABAY_API_KEY)
