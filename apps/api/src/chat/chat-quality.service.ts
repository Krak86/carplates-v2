import { Inject, Injectable } from '@nestjs/common'
import { sql } from 'drizzle-orm'
import {
  MAX_DOWNVOTED_TRACES,
  adminChatDownvotedSchema,
  adminChatQualityDaySchema,
  adminChatQualityErrorSchema,
  adminChatQualityFallbackSchema,
  adminChatQualityProviderSchema,
  adminChatQualityTotalsSchema
} from '@carplates/shared'
import type { AdminChatQualityQuery, AdminChatQualityResponse } from '@carplates/shared'

import { DbService } from '../db/db.service.js'
import { aiChatProvider, loadEnv } from '../env.js'

type Row = Record<string, unknown>

/** Percentiles come back as double precision (or null with no rows); round to whole ms. */
const roundMs = (value: unknown): number | null =>
  value === null || value === undefined ? null : Math.round(Number(value))

/** Aggregates over `app.chat_traces` for the admin "Chat quality" tab. Ids and counters only, no message text exists to read. */
@Injectable()
export class ChatQualityService {
  constructor(@Inject(DbService) private readonly dbService: DbService) {}

  async quality(query: AdminChatQualityQuery): Promise<AdminChatQualityResponse> {
    const { db } = this.dbService
    // `days` = today plus the previous days - 1, so 7 shows a calendar week of rows.
    const since = sql`CURRENT_DATE - (${query.days}::int - 1)`

    const [totals, byDay, errors, downvoted, tools, providers, fallbacks] = await Promise.all([
      db.execute<Row>(sql`
        SELECT count(*)::int AS answers,
          count(rating)::int AS rated,
          (count(*) FILTER (WHERE rating = 'up'))::int AS up,
          (count(*) FILTER (WHERE rating = 'down'))::int AS down,
          (count(*) FILTER (WHERE error_code IS NOT NULL))::int AS errors,
          (count(*) FILTER (WHERE cardinality(chunk_ids) > 0))::int AS "withSources",
          (count(*) FILTER (WHERE cited_click))::int AS "citedClicks",
          percentile_cont(0.5) WITHIN GROUP (ORDER BY ms_first_token) AS "p50FirstToken",
          percentile_cont(0.95) WITHIN GROUP (ORDER BY ms_first_token) AS "p95FirstToken",
          percentile_cont(0.5) WITHIN GROUP (ORDER BY ms_done) AS "p50Done",
          percentile_cont(0.95) WITHIN GROUP (ORDER BY ms_done) AS "p95Done"
        FROM app.chat_traces WHERE day >= ${since}`),
      db.execute<Row>(sql`
        SELECT to_char(day, 'YYYY-MM-DD') AS day, count(*)::int AS answers,
          (count(*) FILTER (WHERE rating = 'up'))::int AS up,
          (count(*) FILTER (WHERE rating = 'down'))::int AS down,
          (count(*) FILTER (WHERE error_code IS NOT NULL))::int AS errors,
          (count(*) FILTER (WHERE cited_click))::int AS "citedClicks"
        FROM app.chat_traces WHERE day >= ${since} GROUP BY day ORDER BY day DESC`),
      db.execute<Row>(sql`
        SELECT to_char(day, 'YYYY-MM-DD') AS day, error_code AS code, count(*)::int AS count
        FROM app.chat_traces WHERE day >= ${since} AND error_code IS NOT NULL
        GROUP BY day, error_code ORDER BY day DESC, count DESC, error_code`),
      db.execute<Row>(sql`
        SELECT id::text AS id, to_char(day, 'YYYY-MM-DD') AS day, lang, reason, chunk_ids AS "chunkIds", tools,
          ms_first_token AS "msFirstToken", ms_done AS "msDone"
        FROM app.chat_traces WHERE day >= ${since} AND rating = 'down'
        ORDER BY created_at DESC LIMIT ${MAX_DOWNVOTED_TRACES}`),
      // `tools` is [{name, ms, ok}]; an answer with no tool call adds no row.
      db.execute<Row>(sql`
        SELECT count(*)::int AS calls, (count(*) FILTER (WHERE (tool ->> 'ok') = 'false'))::int AS errors
        FROM app.chat_traces t CROSS JOIN LATERAL jsonb_array_elements(t.tools) AS tool
        WHERE t.day >= ${since}`),
      db.execute<Row>(sql`
        SELECT provider, count(*)::int AS answers,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY ms_first_token) AS "p50FirstToken"
        FROM app.chat_traces WHERE day >= ${since}
        GROUP BY provider ORDER BY answers DESC, provider`),
      db.execute<Row>(sql`
        SELECT fallback_reason AS reason, count(*)::int AS count
        FROM app.chat_traces WHERE day >= ${since} AND fallback_reason IS NOT NULL
        GROUP BY fallback_reason ORDER BY count DESC, fallback_reason`)
    ])

    const total = totals.rows[0] ?? {}
    const tool = tools.rows[0] ?? {}
    return {
      days: query.days,
      mode: aiChatProvider(loadEnv()),
      totals: adminChatQualityTotalsSchema.parse({
        answers: total.answers ?? 0,
        rated: total.rated ?? 0,
        up: total.up ?? 0,
        down: total.down ?? 0,
        errors: total.errors ?? 0,
        withSources: total.withSources ?? 0,
        citedClicks: total.citedClicks ?? 0,
        toolCalls: tool.calls ?? 0,
        toolErrors: tool.errors ?? 0,
        p50FirstToken: roundMs(total.p50FirstToken),
        p95FirstToken: roundMs(total.p95FirstToken),
        p50Done: roundMs(total.p50Done),
        p95Done: roundMs(total.p95Done)
      }),
      byDay: byDay.rows.map(row => adminChatQualityDaySchema.parse(row)),
      errorsByDay: errors.rows.map(row => adminChatQualityErrorSchema.parse(row)),
      downvoted: downvoted.rows.map(row => adminChatDownvotedSchema.parse(row)),
      byProvider: providers.rows.map(row =>
        adminChatQualityProviderSchema.parse({ ...row, p50FirstToken: roundMs(row.p50FirstToken) })
      ),
      fallbacks: fallbacks.rows.map(row => adminChatQualityFallbackSchema.parse(row))
    }
  }
}
