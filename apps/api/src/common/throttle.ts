import type { ExecutionContext } from '@nestjs/common'
import type { ThrottlerModuleOptions, ThrottlerStorage } from '@nestjs/throttler'

import { loadEnv, throttleDisabled } from '@/env.js'

import { sharedThrottlerStorage } from './throttle-storage.js'

/** The shared Redis store (`REDIS_URL`), or `undefined` = Nest's per-process memory store. Same instance in every module. */
export const throttleStorage = (): ThrottlerStorage | undefined => sharedThrottlerStorage(loadEnv().REDIS_URL)

/** Counts only `/api/*`, and nothing when `THROTTLE_DISABLED` is set (local load tests). */
export const skipThrottle = (ctx: ExecutionContext): boolean => {
  if (throttleDisabled(loadEnv())) return true
  const req = ctx.switchToHttp().getRequest<{ url?: string }>()
  return !req.url?.startsWith('/api/')
}

/**
 * Global per-IP limits for `/api/*` (PLAN.md "Rate-limit policy"). Deliberately looser than a bare 10/s: one page
 * load fires a burst of lazy-section queries, and mobile carriers put many users behind one IP. Tune from PostHog.
 * Static assets, `/og`, `/healthz` and the SPA catch-all are not counted here (Caddy's edge limit owns those).
 */
export const GLOBAL_THROTTLE: ThrottlerModuleOptions = {
  throttlers: [
    { name: 'short', ttl: 1_000, limit: 30 },
    { name: 'medium', ttl: 60_000, limit: 150 },
    { name: 'long', ttl: 3_600_000, limit: 1_500 }
  ],
  skipIf: skipThrottle
}

/** Tighter per-route caps for the endpoints a registry scraper would enumerate (overrides `medium`). */
export const PLATE_LOOKUP_THROTTLE = { medium: { limit: 100, ttl: 60_000 } }
/** `/api/graphql`: one request can fan out (plate lookups, recall reads), so it sits between the plate and the global cap. */
export const GRAPHQL_THROTTLE = { medium: { limit: 60, ttl: 60_000 } }
export const VIN_DECODE_THROTTLE = { medium: { limit: 30, ttl: 60_000 } }
/** Pixabay photo search: every cache miss spends the free tier (100 requests per 60 s for the whole app). */
export const PHOTOS_THROTTLE = { medium: { limit: 30, ttl: 60_000 } }
/** NHTSA crash-test video: a cache miss downloads a file and runs ffmpeg for up to a minute, so a handful per minute per IP. */
export const SAFETY_VIDEO_THROTTLE = { medium: { limit: 6, ttl: 60_000 }, long: { limit: 60, ttl: 3_600_000 } }
/** Semantic search: every uncached `q` runs a local embedding (CPU, ~20-60 ms), so a tight per-IP cap (the edge absorbs repeats). 40/min because one home search makes 2 calls (default + `source=mot`). */
export const SEMANTIC_SEARCH_THROTTLE = { medium: { limit: 40, ttl: 60_000 }, long: { limit: 300, ttl: 3_600_000 } }
/** MCP endpoint for external agents: no looser than semantic search, because `search_knowledge` runs a local embedding per uncached query. */
export const MCP_THROTTLE = SEMANTIC_SEARCH_THROTTLE
/** AI chat: every message is 1-3 Gemini calls and the free tier is 15 RPM for the whole project, so one visitor must not take it all. */
export const CHAT_THROTTLE = { medium: { limit: 4, ttl: 60_000 }, long: { limit: 10, ttl: 600_000 } }
/** Voice input: every clip is up to a second of CPU, and the speech service runs two at once. */
export const SPEECH_THROTTLE = { medium: { limit: 10, ttl: 60_000 }, long: { limit: 60, ttl: 3_600_000 } }
/** Chat feedback: one tiny UPDATE per call (thumb, reason, citation click = 3 per answer), no model call, so looser than the chat itself. */
export const CHAT_FEEDBACK_THROTTLE = { medium: { limit: 20, ttl: 60_000 }, long: { limit: 120, ttl: 3_600_000 } }
/** Similar models: no embedding (the stored vector of the model page is the query), but make x model is enumerable. */
export const SIMILAR_MODELS_THROTTLE = { medium: { limit: 60, ttl: 60_000 }, long: { limit: 600, ttl: 3_600_000 } }
/** Admin Vectors tab: each query runs a local embedding plus an ILIKE scan; only admins, so a modest cap. */
export const ADMIN_VECTORS_THROTTLE = { medium: { limit: 30, ttl: 60_000 } }
/** Brand origin: the brand list is enumerable, though each answer is small. */
export const ORIGIN_THROTTLE = { medium: { limit: 60, ttl: 60_000 } }
/** 3DTuning link-out: a make x model x year set, one tiny cached answer. */
export const TUNING_THROTTLE = { medium: { limit: 60, ttl: 60_000 } }
/** `/api/showroom`: a search box fires a request per pause, so a little looser than a single lookup. */
export const SHOWROOM_THROTTLE = { medium: { limit: 90, ttl: 60_000 } }
/** Catalog pages: an enumerable set (make x model), though the answer is one precomputed row. */
export const CATALOG_THROTTLE = { medium: { limit: 60, ttl: 60_000 } }
/** Market listings: a make x model set plus detail / redirect clicks; answers come from our cache, misses spend a 100-a-day upstream quota. */
export const MARKET_THROTTLE = { medium: { limit: 40, ttl: 60_000 } }
/** Road-safety rollups and the hazard list (filterable by region and kind): small precomputed answers, edge-cached. */
export const ROAD_SAFETY_THROTTLE = { medium: { limit: 60, ttl: 60_000 } }
/** Air-raid alert history by year: a small precomputed rollup, edge-cached. */
export const ALARM_HISTORY_THROTTLE = { medium: { limit: 60, ttl: 60_000 } }
/** Token-checked unsubscribe endpoints: a forged-token guesser gets few tries (a real user needs one). */
export const UNSUBSCRIBE_THROTTLE = { medium: { limit: 20, ttl: 60_000 } }
/** Contact form (code request and send, each its own counter): a real email goes out, so a dozen per IP per hour is plenty. */
export const CONTACT_THROTTLE = { default: { ttl: 3_600_000, limit: 12 } }
/** Partner API key creation: a person makes a handful, so a runaway client cannot pile up revoked rows. */
export const PARTNER_KEY_CREATE_THROTTLE = { medium: { limit: 10, ttl: 60_000 }, long: { limit: 30, ttl: 3_600_000 } }
/** War-loss figures: one small daily row and a per-category history, edge-cached. */
export const LOSSES_THROTTLE = { medium: { limit: 60, ttl: 60_000 } }
/** DREAM recovery summary: one small aggregate, edge-cached. */
export const DREAM_THROTTLE = { medium: { limit: 60, ttl: 60_000 } }

/** Colour-filter lookup + mask for the hero photo: per-model, edge-cached, one of each per result view. */
export const WIKI_RECOLOR_THROTTLE = { medium: { limit: 120, ttl: 60_000 } }
/** CSP violation sink: open unauthenticated POST, but one page load can legitimately fire a handful of reports. */
export const CSP_REPORT_THROTTLE = { medium: { limit: 60, ttl: 60_000 } }
/** Admin Logs tab: the live view polls every 5 s (12 a minute) plus filter changes; each call is one Loki query. */
export const LOGS_ADMIN_THROTTLE = { medium: { limit: 60, ttl: 60_000 } }
/** Admin CMS drafts proxy: the dashboard fires a few count queries per page view (2 per content type); each is one Strapi call. */
export const CMS_ADMIN_THROTTLE = { medium: { limit: 60, ttl: 60_000 } }
/** Admin story quick-create: one Strapi write per click, so a low ceiling (a runaway client cannot flood the CMS with drafts). */
export const CMS_STORY_CREATE_THROTTLE = { medium: { limit: 10, ttl: 60_000 } }
