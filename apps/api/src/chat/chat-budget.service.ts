import { Inject, Injectable, Logger } from '@nestjs/common'
import { sql } from 'drizzle-orm'
import type { ChatErrorCode } from '@carplates/shared'

import { DbService } from '../db/db.service.js'
import { loadEnv } from '../env.js'

/** The day Google's quota resets on (midnight Pacific), computed in SQL so the API and the DB can never disagree. */
const TODAY = sql`(now() AT TIME ZONE 'America/Los_Angeles')::date`

export type ChatUsage = { messages?: number; toolCalls?: number; inputTokens?: number; outputTokens?: number }

/** Global daily budget of Gemini calls (`app.ai_usage`) plus the day's counters. Counters only, never message text. */
@Injectable()
export class ChatBudgetService {
  private readonly logger = new Logger(ChatBudgetService.name)
  /** Overridable in tests. */
  limit = loadEnv().AI_DAILY_BUDGET

  constructor(@Inject(DbService) private readonly dbService: DbService) {}

  /** Takes one Gemini call from today's budget, atomically; false when the day is used up. */
  async take(): Promise<boolean> {
    const { rows } = await this.dbService.db.execute<{ requests: number }>(
      sql`INSERT INTO app.ai_usage AS u (day, requests) VALUES (${TODAY}, 1)
          ON CONFLICT (day) DO UPDATE SET requests = u.requests + 1 WHERE u.requests < ${this.limit}
          RETURNING requests`
    )
    return rows.length > 0
  }

  /** Adds to today's counters. Never throws: a failed counter must not break an answer. */
  async record(usage: ChatUsage): Promise<void> {
    const { messages = 0, toolCalls = 0, inputTokens = 0, outputTokens = 0 } = usage
    try {
      await this.dbService.db.execute(
        sql`INSERT INTO app.ai_usage AS u (day, messages, tool_calls, input_tokens, output_tokens, tokens)
            VALUES (${TODAY}, ${messages}, ${toolCalls}, ${inputTokens}, ${outputTokens}, ${inputTokens + outputTokens})
            ON CONFLICT (day) DO UPDATE SET messages = u.messages + EXCLUDED.messages,
              tool_calls = u.tool_calls + EXCLUDED.tool_calls, input_tokens = u.input_tokens + EXCLUDED.input_tokens,
              output_tokens = u.output_tokens + EXCLUDED.output_tokens, tokens = u.tokens + EXCLUDED.tokens`
      )
    } catch (error) {
      this.logger.warn(`usage counter failed: ${error instanceof Error ? error.message : 'unknown'}`)
    }
  }

  /** Counts one error by code. Never throws. */
  async recordError(code: ChatErrorCode): Promise<void> {
    try {
      await this.dbService.db.execute(
        sql`INSERT INTO app.ai_usage AS u (day, errors) VALUES (${TODAY}, jsonb_build_object(${code}::text, 1))
            ON CONFLICT (day) DO UPDATE SET errors = jsonb_set(u.errors, ARRAY[${code}::text],
              to_jsonb(COALESCE((u.errors ->> ${code}::text)::int, 0) + 1))`
      )
    } catch (error) {
      this.logger.warn(`error counter failed: ${error instanceof Error ? error.message : 'unknown'}`)
    }
  }
}
