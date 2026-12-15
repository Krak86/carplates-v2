import { createZodDto } from 'nestjs-zod'
import { fiStatsResponseSchema } from '@carplates/shared'

export class FiStatsResponseDto extends createZodDto(fiStatsResponseSchema) {}
