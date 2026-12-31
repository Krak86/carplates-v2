import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common'
import { nhtsaComplaintStats, nhtsaRecallModels, nhtsaRecalls } from '@carplates/db'
import { and, eq, sql } from 'drizzle-orm'
import {
  makeKey,
  modelKey,
  NHTSA_RECALLS_LIMIT,
  nhtsaComplaintsResponseSchema,
  nhtsaRecallsResponseSchema,
  type NhtsaComplaintsResponse,
  type NhtsaRecallsResponse
} from '@carplates/shared'

import { DbService } from '../db/db.service.js'
import { nhtsaModelCandidates } from '../safety/nhtsa-models.js'

type Keys = { make: string; model: string; candidate: string }

/**
 * US recall campaigns and owner complaints (NHTSA, public domain), served from the tables `pnpm ingest:nhtsa-odi` fills weekly
 * from NHTSA's bulk files; api.nhtsa.gov is not called (it answers slowly or with 502/504 for hours at a time). Model-level:
 * a US campaign says nothing about a particular Ukrainian car. A miss is a real "no match" and is answered empty; a table that
 * was never loaded is a 503, so the web block hides and nothing caches a false "no recalls".
 */
@Injectable()
export class NhtsaService {
  constructor(@Inject(DbService) private readonly dbService: DbService) {}

  async recalls(make: string, model: string, year: number): Promise<NhtsaRecallsResponse> {
    for (const keys of this.keys(make, model)) {
      const rows = await this.dbService.db
        .select({
          code: nhtsaRecalls.campaignNo,
          publishedAt: nhtsaRecalls.reportedAt,
          producer: nhtsaRecallModels.producer,
          component: nhtsaRecallModels.component,
          summary: nhtsaRecalls.summary,
          consequence: nhtsaRecalls.consequence,
          remedy: nhtsaRecalls.remedy,
          parkIt: nhtsaRecalls.parkIt,
          parkOutside: nhtsaRecalls.parkOutside,
          overTheAirUpdate: nhtsaRecalls.ota,
          total: sql<number>`count(*) over ()`.mapWith(Number)
        })
        .from(nhtsaRecallModels)
        .innerJoin(nhtsaRecalls, eq(nhtsaRecalls.campaignNo, nhtsaRecallModels.campaignNo))
        .where(
          and(
            eq(nhtsaRecallModels.makeKey, keys.make),
            eq(nhtsaRecallModels.modelKey, keys.model),
            eq(nhtsaRecallModels.modelYear, year)
          )
        )
        .orderBy(sql`${nhtsaRecalls.reportedAt} DESC NULLS LAST`, nhtsaRecalls.campaignNo)
        .limit(NHTSA_RECALLS_LIMIT)
      const total = rows[0]?.total
      if (total === undefined) continue
      return nhtsaRecallsResponseSchema.parse({
        make,
        model,
        year,
        matchedModel: keys.candidate,
        total,
        recalls: rows
      })
    }
    await this.assertLoaded(nhtsaRecalls)
    return { make, model, year, matchedModel: null, total: 0, recalls: [] }
  }

  async complaints(make: string, model: string, year: number): Promise<NhtsaComplaintsResponse> {
    for (const keys of this.keys(make, model)) {
      const [row] = await this.dbService.db
        .select()
        .from(nhtsaComplaintStats)
        .where(
          and(
            eq(nhtsaComplaintStats.makeKey, keys.make),
            eq(nhtsaComplaintStats.modelKey, keys.model),
            eq(nhtsaComplaintStats.modelYear, year)
          )
        )
        .limit(1)
      if (row) return nhtsaComplaintsResponseSchema.parse({ ...row, make, model, year, matchedModel: keys.candidate })
    }
    await this.assertLoaded(nhtsaComplaintStats)
    const none = { total: 0, crashes: 0, fires: 0, injuries: 0, deaths: 0, components: [], latestFiled: null }
    return { make, model, year, matchedModel: null, ...none }
  }

  /** The alias spellings of `nhtsaModelCandidates`, as the keys the ingest stored (`makeKey` / `modelKey`). */
  private keys(make: string, model: string): Keys[] {
    const brand = makeKey(make)
    if (!brand) return []
    return nhtsaModelCandidates(make, model).flatMap(candidate => {
      const key = modelKey(candidate)
      return key ? [{ make: brand, model: key, candidate }] : []
    })
  }

  private async assertLoaded(table: typeof nhtsaRecalls | typeof nhtsaComplaintStats): Promise<void> {
    const rows = await this.dbService.db
      .select({ one: sql<number>`1` })
      .from(table)
      .limit(1)
    if (rows.length === 0) throw new ServiceUnavailableException('NHTSA data is not loaded yet')
  }
}
