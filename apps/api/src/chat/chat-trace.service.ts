import { Inject, Injectable, Logger } from '@nestjs/common'
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { sql } from 'drizzle-orm'

import { DbService } from '../db/db.service.js'
import { loadEnv } from '../env.js'
import type { ChatTrace, ChatTraceSink } from './chat-trace.js'

export const CHAT_TRACE_RETENTION_DAYS = 90
const PURGE_INTERVAL_MS = 24 * 60 * 60 * 1000

/** Stores one trace row per answer (`app.chat_traces`, ids and counters only) and deletes rows past the retention. */
@Injectable()
export class ChatTraceService implements ChatTraceSink, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ChatTraceService.name)
  private timer: NodeJS.Timeout | null = null

  constructor(@Inject(DbService) private readonly dbService: DbService) {}

  onModuleInit(): void {
    if (loadEnv().NODE_ENV === 'test') return
    void this.purge()
    this.timer = setInterval(() => void this.purge(), PURGE_INTERVAL_MS)
    this.timer.unref()
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer)
  }

  /** Never throws: a failed trace must not break an answer. */
  async save(id: string, t: ChatTrace): Promise<void> {
    try {
      await this.dbService.db.execute(
        sql`INSERT INTO app.chat_traces (id, lang, chunk_ids, distances, tools, gemini_calls, tokens_in, tokens_out,
              error_code, ms_first_token, ms_done)
            VALUES (${id}, ${t.lang}, ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(t.chunkIds)}::jsonb)),
              ARRAY(SELECT x::real FROM jsonb_array_elements_text(${JSON.stringify(t.distances)}::jsonb) x),
              ${JSON.stringify(t.tools)}::jsonb, ${t.geminiCalls}, ${t.tokensIn}, ${t.tokensOut},
              ${t.errorCode}, ${t.msFirstToken}, ${t.msDone})`
      )
    } catch (error) {
      this.logger.warn(`chat trace failed: ${error instanceof Error ? error.message : 'unknown'}`)
    }
  }

  /** Deletes traces older than the retention; returns the row count (0 on failure). */
  async purge(): Promise<number> {
    try {
      const { rowCount } = await this.dbService.db.execute(
        sql`DELETE FROM app.chat_traces WHERE created_at < now() - make_interval(days => ${CHAT_TRACE_RETENTION_DAYS})`
      )
      return rowCount ?? 0
    } catch (error) {
      this.logger.warn(`chat trace purge failed: ${error instanceof Error ? error.message : 'unknown'}`)
      return 0
    }
  }
}
