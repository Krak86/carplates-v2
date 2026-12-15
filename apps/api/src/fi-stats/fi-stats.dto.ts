import { createZodDto } from 'nestjs-zod'
import { fiOverviewSchema, fiStatsResponseSchema } from '@carplates/shared'

/** Fleet-level Finnish roll-ups; `cars: 0` and empty lists before the first ingest. */
export class FiOverviewDto extends createZodDto(fiOverviewSchema) {}

export class FiStatsResponseDto extends createZodDto(fiStatsResponseSchema) {}
