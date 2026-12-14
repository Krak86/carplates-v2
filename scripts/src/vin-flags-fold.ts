/** Pure part of `vin-flags.ts`: applies the shared VIN rules to candidate rows and folds the flags per VIN and per flag. */
import {
  vinYearCandidates,
  vinYearIsReliable,
  vinYearMismatch,
  wmiCatalogMake,
  wmiMakeMismatch
} from '@carplates/shared'
import type { VinFlag } from '@carplates/shared'

export type VinRow = {
  vin: string
  makeYear: number | null
  /** Catalog make slug of the registered brand + model; null when the alias has none. */
  makeSlug: string | null
}

/** Whether each rule could be applied to the row (the "checked" side of a rate), and which flags it carries. */
export type VinRowResult = { wmiChecked: boolean; yearChecked: boolean; flags: VinFlag[] }

export function vinRowFlags(r: VinRow): VinRowResult {
  const wmiChecked = wmiCatalogMake(r.vin) !== null && !!r.makeSlug
  const yearChecked = r.makeYear != null && vinYearIsReliable(r.vin) && vinYearCandidates(r.vin) !== null
  const flags: VinFlag[] = []
  if (wmiChecked && wmiMakeMismatch(r.vin, r.makeSlug)) flags.push('wmi_brand')
  if (yearChecked && vinYearMismatch(r.vin, r.makeYear)) flags.push('year_char')
  return { wmiChecked, yearChecked, flags }
}

export type VinFlagTotalRow = { flag: VinFlag; flagged: number; checked: number }

/** Collects flags per VIN (a VIN on two plates counts once) and the checked counts (registered cars the rule applied to). */
export class VinFlagAccumulator {
  private readonly byVin = new Map<string, Set<VinFlag>>()
  private wmiChecked = 0
  private yearChecked = 0
  private multiPlateChecked = 0

  add(r: VinRow): void {
    const res = vinRowFlags(r)
    if (res.wmiChecked) this.wmiChecked++
    if (res.yearChecked) this.yearChecked++
    for (const f of res.flags) this.flag(r.vin, f)
  }

  /** `vins` = VINs found on two or more plates with different models; `checked` = registered cars with a VIN. */
  addMultiPlate(vins: readonly string[], checked: number): void {
    this.multiPlateChecked = checked
    for (const v of vins) this.flag(v, 'multi_plate')
  }

  private flag(vin: string, f: VinFlag): void {
    const set = this.byVin.get(vin)
    if (set) set.add(f)
    else this.byVin.set(vin, new Set([f]))
  }

  rows(): { vin: string; flags: VinFlag[] }[] {
    return [...this.byVin].map(([vin, set]) => ({ vin, flags: [...set].sort() }))
  }

  totals(): VinFlagTotalRow[] {
    const count = (f: VinFlag): number => [...this.byVin.values()].filter(s => s.has(f)).length
    return [
      { flag: 'multi_plate', flagged: count('multi_plate'), checked: this.multiPlateChecked },
      { flag: 'wmi_brand', flagged: count('wmi_brand'), checked: this.wmiChecked },
      { flag: 'year_char', flagged: count('year_char'), checked: this.yearChecked }
    ]
  }
}
