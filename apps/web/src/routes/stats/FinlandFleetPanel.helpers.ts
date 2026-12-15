import type { PowertrainClass } from '@carplates/shared'

/** Fuel groups both fleets are compared in (a plug-in hybrid counts as a hybrid: the Ukrainian registry cannot tell them apart). */
export const FLEET_FUELS = ['petrol', 'diesel', 'hybrid', 'electric', 'other'] as const
export type FleetFuel = (typeof FLEET_FUELS)[number]

const FI_GROUP: Readonly<Record<string, FleetFuel>> = {
  petrol: 'petrol',
  diesel: 'diesel',
  hev: 'hybrid',
  phev: 'hybrid',
  electric: 'electric'
}

/** Finnish fuel classes (`{ fuel, n }`) as shares of the fleet in `FLEET_FUELS` order. */
export function fiFuelShares(fuels: readonly { fuel: string; n: number }[]): { key: FleetFuel; share: number }[] {
  const sums = new Map<FleetFuel, number>()
  let total = 0
  for (const f of fuels) {
    const key = FI_GROUP[f.fuel] ?? 'other'
    sums.set(key, (sums.get(key) ?? 0) + f.n)
    total += f.n
  }
  return FLEET_FUELS.map(key => ({ key, share: total > 0 ? (sums.get(key) ?? 0) / total : 0 }))
}

/** Ukrainian powertrain classes as shares of the passenger-car fleet; gas, hydrogen and unknown fuels are "other". */
export function ukFuelShares(classes: readonly Pick<PowertrainClass, 'fuelClass' | 'n'>[]): Record<FleetFuel, number> {
  const out: Record<FleetFuel, number> = { petrol: 0, diesel: 0, hybrid: 0, electric: 0, other: 0 }
  let total = 0
  for (const c of classes) {
    const key: FleetFuel =
      c.fuelClass === 'petrol' || c.fuelClass === 'diesel' || c.fuelClass === 'hybrid' || c.fuelClass === 'electric'
        ? c.fuelClass
        : 'other'
    out[key] += c.n
    total += c.n
  }
  if (total > 0) for (const key of FLEET_FUELS) out[key] /= total
  return out
}
