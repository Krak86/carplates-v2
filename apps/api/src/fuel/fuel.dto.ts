import { createZodDto } from 'nestjs-zod'
import {
  fuelEconomyWithRealResponseSchema,
  fuelStatsResponseSchema,
  powertrainStatsResponseSchema
} from '@carplates/shared'

/** The label estimate plus the optional OBFCM `realWorld` block (contract in `fuelReal.ts`). */
export class FuelEconomyDto extends createZodDto(fuelEconomyWithRealResponseSchema) {}

export class FuelStatsDto extends createZodDto(fuelStatsResponseSchema) {}

export class PowertrainStatsDto extends createZodDto(powertrainStatsResponseSchema) {}
