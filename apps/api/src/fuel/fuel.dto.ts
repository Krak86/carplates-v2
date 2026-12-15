import { createZodDto } from 'nestjs-zod'
import {
  fuelEconomyWithRealResponseSchema,
  fuelRealOverviewSchema,
  fuelRealYearsResponseSchema,
  fuelStatsResponseSchema,
  powertrainStatsResponseSchema
} from '@carplates/shared'

/** The label estimate plus the optional OBFCM `realWorld` block (contract in `fuelReal.ts`). */
export class FuelEconomyDto extends createZodDto(fuelEconomyWithRealResponseSchema) {}

/** OBFCM groups of one model by registration year (catalog table). */
export class FuelRealYearsDto extends createZodDto(fuelRealYearsResponseSchema) {}

/** OBFCM roll-ups: gap by fuel and brand, thirsty / frugal boards, PHEV electric share. */
export class FuelRealOverviewDto extends createZodDto(fuelRealOverviewSchema) {}

export class FuelStatsDto extends createZodDto(fuelStatsResponseSchema) {}

export class PowertrainStatsDto extends createZodDto(powertrainStatsResponseSchema) {}
