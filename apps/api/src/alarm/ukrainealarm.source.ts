import { Injectable, Logger } from '@nestjs/common'
import { upstreamAlertsResponseSchema, upstreamRegionsResponseSchema } from '@carplates/shared'
import type { UpstreamRegionAlerts, UpstreamRegionNode } from '@carplates/shared'
import type { z } from 'zod'

import { FetchJsonError, fetchJson, DEFAULT_JSON_MAX_BYTES } from '../common/fetch-json.js'
import { loadEnv } from '../env.js'
import { AlarmRateLimitedError } from './alarm-source.js'
import type { AlarmSource } from './alarm-source.js'

const TIMEOUT_MS = 10_000
const DEFAULT_RETRY_AFTER_S = 60

/** Ukraine Alarm API (Stfalcon): one request per call. The key goes in `Authorization` and nowhere else (never logged). */
@Injectable()
export class UkraineAlarmSource implements AlarmSource {
  private readonly log = new Logger(UkraineAlarmSource.name)
  private readonly env = loadEnv()

  get enabled(): boolean {
    return !!this.env.ALARM_API_KEY
  }

  async fetchAlerts(): Promise<UpstreamRegionAlerts[]> {
    return this.get('/api/v3/alerts', upstreamAlertsResponseSchema)
  }

  async fetchRegions(): Promise<UpstreamRegionNode[]> {
    return (await this.get('/api/v3/regions', upstreamRegionsResponseSchema)).states
  }

  private async get<S extends z.ZodType>(path: string, schema: S): Promise<z.infer<S>> {
    const key = this.env.ALARM_API_KEY
    if (!key) throw new Error('alarm source is not configured')
    try {
      return await fetchJson(`${this.env.ALARM_BASE_URL}${path}`, schema, {
        timeoutMs: TIMEOUT_MS,
        maxBytes: DEFAULT_JSON_MAX_BYTES,
        init: { headers: { Authorization: key, accept: 'application/json' } }
      })
    } catch (err) {
      if (err instanceof FetchJsonError && err.kind === 'status') {
        if (err.status === 429) {
          const wait = Number(err.headers?.get('retry-after'))
          throw new AlarmRateLimitedError(Number.isFinite(wait) && wait > 0 ? wait : DEFAULT_RETRY_AFTER_S)
        }
        this.log.warn(`Ukraine Alarm ${path} answered ${err.status}`)
      }
      throw err
    }
  }
}
