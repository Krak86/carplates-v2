import { Controller, Get, Header, Inject, ServiceUnavailableException } from '@nestjs/common'
import { ApiExcludeEndpoint } from '@nestjs/swagger'
import { sql } from 'drizzle-orm'

import { DbService } from '@/db/db.service.js'

/** A hung database must answer the monitor before the monitor gives up. */
export const READY_TIMEOUT_MS = 3000

@Controller()
export class HealthController {
  constructor(@Inject(DbService) private readonly dbService: DbService) {}

  /** Liveness (Docker, Caddy, deploy): 200 even with the database down, so the SPA stays up through a Postgres blip. */
  @Get('healthz')
  @ApiExcludeEndpoint()
  async health(): Promise<{ status: 'ok'; db: 'up' | 'down' }> {
    return { status: 'ok', db: await this.pingDb() }
  }

  /** Readiness, for the uptime monitor: 503 while the database does not answer. */
  @Get('readyz')
  @Header('Cache-Control', 'no-store')
  @ApiExcludeEndpoint()
  async ready(): Promise<{ db: 'up' }> {
    let timer: NodeJS.Timeout | undefined
    const timeout = new Promise<'down'>(resolve => {
      timer = setTimeout(resolve, READY_TIMEOUT_MS, 'down')
    })
    const db = await Promise.race([this.pingDb(), timeout])
    clearTimeout(timer)
    if (db === 'down') throw new ServiceUnavailableException('database down')
    return { db }
  }

  private pingDb(): Promise<'up' | 'down'> {
    return this.dbService.db
      .execute(sql`select 1`)
      .then((): 'up' | 'down' => 'up')
      .catch((): 'up' | 'down' => 'down')
  }
}
