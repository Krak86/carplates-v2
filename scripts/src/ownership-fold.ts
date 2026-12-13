import { OWNERSHIP_ALL_BANDS, isOwnerStart, ownershipAgeBand } from '@carplates/shared'
import type { OwnerAction } from '@carplates/shared'

/** One registry operation of a vehicle. `dReg` is `YYYY-MM-DD`. */
export type VehicleOp = OwnerAction & { dReg: string; makeYear: number | null }

/** One finished owner tenure: how long it lasted and the car's age (whole years) when it began. */
export type Tenure = { days: number; ageYears: number | null }

export type OwnershipCellRow = {
  makeSlug: string
  modelSlug: string
  ageBand: string
  tenures: number
  medianDays: number
  p25Days: number
  p75Days: number
  flip1y: number
  avgOwners: number
}

const DAY_MS = 86_400_000
const dayNumber = (iso: string): number => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY_MS)
const sane = (year: number | null): number | null => (year != null && year >= 1900 && year <= 2100 ? year : null)

/**
 * Finished tenures of one vehicle: the gaps between consecutive owner starts (`isOwnerStart`). Starts on the same day count
 * once (a re-registration the same day is not a new owner); the last start is the open tenure of the current owner, left out.
 * Operations after `today` (typos) are ignored. Also returns the number of distinct owner starts.
 */
export function vehicleTenures(ops: readonly VehicleOp[], today: string): { tenures: Tenure[]; owners: number } {
  const starts = new Map<string, number | null>()
  for (const op of ops) {
    if (!op.dReg || op.dReg > today || !isOwnerStart(op)) continue
    if (!starts.has(op.dReg)) starts.set(op.dReg, sane(op.makeYear))
  }
  const days = [...starts.keys()].sort()
  const tenures: Tenure[] = []
  for (let i = 0; i + 1 < days.length; i++) {
    const from = days[i]!
    const makeYear = starts.get(from) ?? null
    tenures.push({
      days: dayNumber(days[i + 1]!) - dayNumber(from),
      ageYears: makeYear == null ? null : Number(from.slice(0, 4)) - makeYear
    })
  }
  return { tenures, owners: days.length }
}

/** Linear-interpolated quantile of an ascending list. */
export function quantile(sorted: ArrayLike<number>, q: number): number {
  if (sorted.length === 0) return 0
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo)
}

type Cell = { gaps: number[]; vehicles: number; ownerSum: number }

/** Collects tenures per (make slug, model slug, age band); '' slugs hold every model together. */
export class OwnershipAccumulator {
  private readonly cells = new Map<string, Cell>()

  /** Adds one vehicle's tenures. A vehicle counts once per cell for `avgOwners`. */
  add(makeSlug: string, modelSlug: string, tenures: readonly Tenure[], owners: number): void {
    const touched = new Set<string>()
    for (const t of tenures) {
      const band = ownershipAgeBand(t.ageYears)
      for (const [mk, md] of [
        [makeSlug, modelSlug],
        ['', '']
      ] as const) {
        for (const b of band ? [OWNERSHIP_ALL_BANDS, band] : [OWNERSHIP_ALL_BANDS]) {
          const key = `${mk}\t${md}\t${b}`
          const cell = this.cells.get(key) ?? { gaps: [], vehicles: 0, ownerSum: 0 }
          cell.gaps.push(t.days)
          if (!touched.has(key)) {
            touched.add(key)
            cell.vehicles++
            cell.ownerSum += owners
          }
          this.cells.set(key, cell)
        }
      }
    }
  }

  /** Cells with at least `minTenures` finished tenures (a size floor, not the display gate). */
  rows(minTenures: number): OwnershipCellRow[] {
    const out: OwnershipCellRow[] = []
    for (const [key, cell] of this.cells) {
      if (cell.gaps.length < minTenures) continue
      const [makeSlug = '', modelSlug = '', ageBand = ''] = key.split('\t')
      const sorted = Float64Array.from(cell.gaps).sort()
      out.push({
        makeSlug,
        modelSlug,
        ageBand,
        tenures: sorted.length,
        medianDays: Math.round(quantile(sorted, 0.5)),
        p25Days: Math.round(quantile(sorted, 0.25)),
        p75Days: Math.round(quantile(sorted, 0.75)),
        flip1y: cell.gaps.filter(d => d <= 365).length,
        avgOwners: Math.round((cell.ownerSum / cell.vehicles) * 100) / 100
      })
    }
    return out
  }
}
