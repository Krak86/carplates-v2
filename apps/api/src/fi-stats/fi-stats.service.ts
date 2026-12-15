import { Inject, Injectable } from '@nestjs/common'
import { fiVehicleStats } from '@carplates/db'
import type { FiTally, FiVehicleStatsRow } from '@carplates/db'
import {
  FI_MIN_DISPLAY_N,
  isFiKmReliable,
  isSmallFiSample,
  makeKey,
  matchFiModel,
  selectFiRows,
  vdbRelatedMakeKeys,
  vdbVehicleClass
} from '@carplates/shared'
import type { FiMatch, FiReferenceRow, FiSpecs, FiStatsResponse } from '@carplates/shared'
import { and, eq, inArray, sql } from 'drizzle-orm'

import { DbService } from '../db/db.service.js'

/** [code, count] pairs -> shares of the cars that have the attribute; hidden when too few have it. */
const shares = (tally: FiTally | null, n: number | null): FiMatch['colours'] =>
  tally && (n ?? 0) >= FI_MIN_DISPLAY_N
    ? tally.map(([key, count]) => ({ key, share: Math.min(1, count / (n ?? 1)) }))
    : null

/** A median measured on fewer than `FI_MIN_DISPLAY_N` cars is not shown. */
const median = (value: number | null, n: number | null): number | null =>
  value != null && (n ?? 0) >= FI_MIN_DISPLAY_N ? value : null

const toSpecs = (r: FiVehicleStatsRow): FiSpecs | null => {
  const specs: FiSpecs = {
    powerKw: median(r.powerKwMedian, r.powerKwN),
    displacementCc: median(r.displacementCcMedian, r.displacementCcN),
    // mass and seats are present on every ingested row
    massKg: median(r.massKgMedian, r.n),
    seats: median(r.seatsMedian, r.n),
    lengthCm: median(r.lengthCmMedian, r.lengthCmN),
    widthCm: median(r.widthCmMedian, r.widthCmN),
    heightCm: median(r.heightCmMedian, r.heightCmN),
    co2GKm: median(r.co2GKmMedian, r.co2N)
  }
  return Object.values(specs).some(v => v != null) ? specs : null
}

@Injectable()
export class FiStatsService {
  constructor(@Inject(DbService) private readonly dbService: DbService) {}

  /** Persisted aggregates (pnpm ingest:traficom); matching lives in `@carplates/shared` (`matchFiModel`, `selectFiRows`). */
  async lookup(
    brand: string,
    model: string,
    year: number,
    opts: { fuel?: string; kind?: string } = {}
  ): Promise<FiStatsResponse> {
    const none: FiStatsResponse = { brand, model, year, match: null }
    const mk = makeKey(brand)
    if (!mk) return none

    // Only passenger cars were ingested; a kind the Finnish file does not hold (motorcycles, trucks, trailers) is a miss.
    if (opts.kind && vdbVehicleClass(opts.kind) !== 'car') return none

    const { db } = this.dbService
    const models: (FiReferenceRow & { maxN: number })[] = (
      await db
        .select({
          kind: fiVehicleStats.kind,
          makeKey: fiVehicleStats.makeKey,
          modelKey: fiVehicleStats.modelKey,
          make: sql<string>`max(${fiVehicleStats.make})`,
          model: sql<string>`max(${fiVehicleStats.model})`,
          maxN: sql<number>`max(${fiVehicleStats.n})`
        })
        .from(fiVehicleStats)
        .where(inArray(fiVehicleStats.makeKey, vdbRelatedMakeKeys(mk, model)))
        .groupBy(fiVehicleStats.kind, fiVehicleStats.makeKey, fiVehicleStats.modelKey)
    ).map(r => ({ ...r, maxN: Number(r.maxN), aliases: [] }))

    // A well-sampled spelling wins over a stray thin one, as for RDW specs.
    const found =
      matchFiModel(
        models.filter(m => !isSmallFiSample(m.maxN)),
        mk,
        model
      ) ?? matchFiModel(models, mk, model)
    if (!found) return none

    const { row, how } = found
    const rows = await db
      .select()
      .from(fiVehicleStats)
      .where(
        and(
          eq(fiVehicleStats.kind, row.kind),
          eq(fiVehicleStats.makeKey, row.makeKey),
          eq(fiVehicleStats.modelKey, row.modelKey)
        )
      )
    const chosen = selectFiRows(rows, { year, fuel: opts.fuel })
    if (!chosen) return none

    const { picked } = chosen
    const sourceDate = picked.sourceDate
    const sourceYear = Number(sourceDate.slice(0, 4))
    const kmReliable = (y: number): boolean => isFiKmReliable(y, sourceYear)

    const mileage =
      picked.kmP50 != null && kmReliable(picked.firstUseYear)
        ? { kmN: picked.kmN, p25: picked.kmP25, p50: picked.kmP50, p75: picked.kmP75 }
        : null

    return {
      brand,
      model,
      year,
      match: {
        makeName: picked.make,
        modelName: picked.model,
        how,
        crossMake: row.makeKey !== mk,
        fuel: chosen.fuel,
        year: picked.firstUseYear,
        exactYear: picked.firstUseYear === year,
        n: picked.n,
        small: isSmallFiSample(picked.n),
        sourceYear,
        sourceDate,
        mileage,
        byYear: chosen.rows.map(r => ({
          year: r.firstUseYear,
          n: r.n,
          kmN: r.kmN,
          km: r.kmP50 == null ? null : { p25: r.kmP25, p50: r.kmP50, p75: r.kmP75 },
          kmReliable: kmReliable(r.firstUseYear)
        })),
        colours: shares(picked.colours, picked.coloursN),
        bodyTypes: shares(picked.bodyTypes, picked.bodyTypesN),
        gearboxes: shares(picked.gearboxes, picked.gearboxesN),
        specs: toSpecs(picked)
      }
    }
  }
}
