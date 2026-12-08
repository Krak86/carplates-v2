import type { CallHandler, ExecutionContext, NestInterceptor, Type } from '@nestjs/common'
import type { Observable } from 'rxjs'
import { tap } from 'rxjs'

/** Global rollups rebuilt by cron (Tue + Fri), the same for everyone: browser + Cloudflare edge may reuse them for 5 min. */
export const ROLLUP_CACHE = 'public, max-age=300'

/**
 * `/api/stats/*` rollups only change on the cron / ingest, so Cloudflare keeps them 6 h and serves a stale copy for 1 h more while
 * it revalidates (the cold MISS is the slow query). Every api deploy purges them (`deploy-api.yml`), so a contract change never meets a stale body.
 */
export const STATS_CACHE = 'public, max-age=300, s-maxage=21600, stale-while-revalidate=3600'

/** Air-raid alerts: our own poller refreshes every ~30 s, so the browser and the edge may reuse a copy for 30 s (never longer: stale = wrong). */
/** War-loss figures: change once a day, but the new day should show within ~half an hour of the upstream publishing it. */
export const LOSSES_CACHE = 'public, max-age=300, s-maxage=1800, stale-while-revalidate=600'
export const ALARM_CACHE = 'public, max-age=30, s-maxage=30'

/** Per-model lookups (vdb, rdw, wiki): browser 1 h, Cloudflare edge 1 day (`s-maxage`); the data only changes on ingest or re-scrape. */
export const LOOKUP_CACHE = 'public, max-age=3600, s-maxage=86400'
/**
 * Semantic search answers change only when `pnpm ai:index` runs (or the api deploys, which purges the path), and one answer is a
 * CPU-bound embedding, so the edge keeps each `q` + `lang` URL for 1 h. A cache hit never reaches the api, so `app.search_misses`
 * counts a repeated miss once per edge window (the table is a gap list, not a counter).
 */
export const SEMANTIC_CACHE = 'public, max-age=300, s-maxage=3600, stale-while-revalidate=600'
/** RDW recalls are updated by the authority itself, so keep the edge copy short. */
export const RECALLS_CACHE = 'public, max-age=900, s-maxage=3600'

/**
 * Sets `Cache-Control` on a successful response, except when the query asks for `refresh=true` (that writes to the
 * store and must never be cached). Errors are not cached because the header is only set once the handler resolved.
 */
export const lookupCacheInterceptor = (value: string): Type<NestInterceptor> => {
  class LookupCacheInterceptor implements NestInterceptor {
    intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
      const http = context.switchToHttp()
      const refresh = (http.getRequest<{ query?: { refresh?: string } }>().query ?? {}).refresh === 'true'
      return next.handle().pipe(
        tap(() => {
          http
            .getResponse<{ header: (name: string, value: string) => void }>()
            .header('cache-control', refresh ? 'no-store' : value)
        })
      )
    }
  }
  return LookupCacheInterceptor
}
