import type { FuelRealWorld } from '@carplates/shared'
import { z } from 'zod'

import type { Translate } from '@/lib/translate'

export const FUEL_COST_KEY = 'carplates.fuelCost'

/** Editable starting points (the site has no fuel price feed): the visitor overwrites them with their own prices. */
export const DEFAULT_KM_PER_YEAR = 15000
/** Ukraine averages, December 2026 (minfin.com.ua: A-95 78.14, diesel 90.79, LPG 58.22; kWh = home 4.3 / public 22-25 blend). Refresh by hand about twice a year. */
export const DEFAULT_PRICES = { petrol: 78, diesel: 91, other: 58, kwh: 15 } as const

const num = z.number().nonnegative().nullable()

/** Calculator inputs kept in localStorage; null = the field is empty. */
export const fuelCostInputsSchema = z.object({
  km: num,
  petrol: num,
  diesel: num,
  other: num,
  kwh: num
})
export type FuelCostInputs = z.infer<typeof fuelCostInputsSchema>
export type PriceKey = 'petrol' | 'diesel' | 'other'

export const DEFAULT_COST_INPUTS: FuelCostInputs = { km: DEFAULT_KM_PER_YEAR, ...DEFAULT_PRICES }

export function readFuelCostInputs(): FuelCostInputs {
  try {
    const raw = localStorage.getItem(FUEL_COST_KEY)
    if (!raw) return DEFAULT_COST_INPUTS
    const parsed = fuelCostInputsSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : DEFAULT_COST_INPUTS
  } catch {
    return DEFAULT_COST_INPUTS
  }
}

export function writeFuelCostInputs(inputs: FuelCostInputs): void {
  try {
    localStorage.setItem(FUEL_COST_KEY, JSON.stringify(inputs))
  } catch {
    /* private mode / disabled storage */
  }
}

/** The price field a block's combustion fuel uses. */
export const priceKeyFor = (fuelCategory: string): PriceKey =>
  fuelCategory === 'petrol' || fuelCategory === 'diesel' ? fuelCategory : 'other'

export const isPhev = (rw: Pick<FuelRealWorld, 'powertrain'>): boolean => rw.powertrain === 'phev'

/** Yearly cost of one consumption figure (per 100 km): consumption x km / 100 x price. Null when an input is missing or zero. */
export function yearlyCost(per100: number | null | undefined, km: number | null, price: number | null): number | null {
  if (per100 == null || km == null || price == null || per100 <= 0 || km <= 0 || price <= 0) return null
  return (per100 * km * price) / 100
}

/** Total of the fuel part and (PHEV) the electricity part; null when the fuel part cannot be computed. */
export function totalYearlyCost(rw: FuelRealWorld, inputs: FuelCostInputs): number | null {
  const fuelPart = yearlyCost(rw.rwL100P50, inputs.km, inputs[priceKeyFor(rw.fuelCategory)])
  if (fuelPart == null) return null
  if (!isPhev(rw) || rw.rwKwh100P50 == null) return fuelPart
  const power = yearlyCost(rw.rwKwh100P50, inputs.km, inputs.kwh)
  return power == null ? null : fuelPart + power
}

/** "+14", "-3", "0": whole per cent with an explicit sign (UI text uses a plain hyphen, never an em dash). */
export function formatGap(pct: number): string {
  const rounded = Math.round(pct)
  return rounded > 0 ? `+${rounded}` : String(rounded)
}

/** "2021-2023", or the single year. */
export const yearRange = (from: number, to: number): string => (from === to ? String(from) : `${from}-${to}`)

/** "Petrol", "Petrol, hybrid", "Diesel, plug-in hybrid": the name of one OBFCM group (fuel category + powertrain). */
export function groupLabel(t: Translate, fuelCategory: string, powertrain: string): string {
  const fuel = t(`fuelReal.fuel.${fuelCategory === 'petrol' || fuelCategory === 'diesel' ? fuelCategory : 'other'}`)
  if (powertrain !== 'hev' && powertrain !== 'phev') return fuel
  return t('fuelReal.group', { fuel, pt: t(`fuelReal.pt.${powertrain}`) })
}

/** A one-decimal figure in the visitor's locale. */
export const decimal = (v: number, locale: string, digits = 1): string =>
  v.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })
