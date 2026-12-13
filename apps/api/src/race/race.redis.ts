import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common'
import { Redis } from 'ioredis'

import { loadEnv } from '../env.js'

/** The race's Redis connection (`REDIS_URL`), or none: the lobby then lives in this process's memory (dev, tests). */
@Injectable()
export class RaceRedisService implements OnApplicationShutdown {
  private readonly logger = new Logger('RaceRedis')
  readonly client: Redis | null

  constructor() {
    const url = loadEnv().REDIS_URL
    this.client = url ? this.connect(url) : null
  }

  private connect(url: string): Redis {
    let lastWarnAt = 0
    const redis = new Redis(url, {
      connectionName: 'carsua-api-race',
      maxRetriesPerRequest: 2,
      commandTimeout: 2_000,
      connectTimeout: 2_000,
      retryStrategy: (attempt: number): number => Math.min(attempt * 200, 5_000)
    })
    // ioredis emits `error` on every failed reconnect; unhandled it would crash the process.
    redis.on('error', (error: Error) => {
      const now = Date.now()
      if (now - lastWarnAt < 60_000) return
      lastWarnAt = now
      this.logger.warn(`Redis: ${error.message}`)
    })
    return redis
  }

  async onApplicationShutdown(): Promise<void> {
    await this.client?.quit().catch(() => undefined)
  }
}
