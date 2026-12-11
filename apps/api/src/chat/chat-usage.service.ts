import { Inject, Injectable } from '@nestjs/common'
import { sql } from 'drizzle-orm'
import { adminAiUsageDaySchema } from '@carplates/shared'
import type { AdminAiUsageCounters, AdminAiUsageQuery, AdminAiUsageResponse } from '@carplates/shared'

import { DbService } from '../db/db.service.js'
import { loadEnv } from '../env.js'

type Row = Record<string, unknown>

/** The budget day, the same expression `ChatBudgetService` writes with (resets with Google's own quota). */
const TODAY = sql`(now() AT TIME ZONE 'America/Los_Angeles')::date`

const sumCounts = (errors: Record<string, number>): number => Object.values(errors).reduce((a, b) => a + b, 0)

/** Reads `app.ai_usage` for the admin "AI usage" section. Counters only; Google's remaining quota is visible in AI Studio only. */
@Injectable()
export class ChatUsageService {
  /** Overridable in tests. */
  budget = loadEnv().AI_DAILY_BUDGET

  constructor(@Inject(DbService) private readonly dbService: DbService) {}

  async usage(query: AdminAiUsageQuery): Promise<AdminAiUsageResponse> {
    const { db } = this.dbService
    const [rows, today] = await Promise.all([
      db.execute<Row>(sql`
        SELECT to_char(day, 'YYYY-MM-DD') AS day, requests, messages, tool_calls AS "toolCalls",
          input_tokens AS "inputTokens", output_tokens AS "outputTokens", errors
        FROM app.ai_usage WHERE day >= ${TODAY} - (${query.days}::int - 1) ORDER BY day DESC`),
      db.execute<Row>(sql`SELECT to_char(${TODAY}, 'YYYY-MM-DD') AS day`)
    ])

    const byDay = rows.rows.map(row => {
      const errorsByCode = (row.errors ?? {}) as Record<string, number>
      return adminAiUsageDaySchema.parse({ ...row, errorsByCode, errors: sumCounts(errorsByCode) })
    })
    const totals: AdminAiUsageCounters = {
      requests: 0,
      messages: 0,
      toolCalls: 0,
      inputTokens: 0,
      outputTokens: 0,
      errors: 0
    }
    for (const day of byDay) {
      totals.requests += day.requests
      totals.messages += day.messages
      totals.toolCalls += day.toolCalls
      totals.inputTokens += day.inputTokens
      totals.outputTokens += day.outputTokens
      totals.errors += day.errors
    }
    return { days: query.days, budget: this.budget, today: String(today.rows[0]?.day ?? ''), totals, byDay }
  }
}
