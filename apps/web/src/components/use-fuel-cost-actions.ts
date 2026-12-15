import { useState } from 'react'

import { readFuelCostInputs, writeFuelCostInputs } from '@/components/RealWorldFuel.helpers'
import type { FuelCostInputs } from '@/components/RealWorldFuel.helpers'

/** Fuel cost calculator inputs, kept in localStorage (written from the change handler, not an effect). */
export function useFuelCostActions(): { inputs: FuelCostInputs; update: (patch: Partial<FuelCostInputs>) => void } {
  const [inputs, setInputs] = useState(readFuelCostInputs)

  function update(patch: Partial<FuelCostInputs>): void {
    const next = { ...inputs, ...patch }
    setInputs(next)
    writeFuelCostInputs(next)
  }

  return { inputs, update }
}
