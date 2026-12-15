import { Controller, Get, Inject, Query, UseInterceptors } from '@nestjs/common'
import { ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger'
import { z } from 'zod'

import { LOOKUP_CACHE, lookupCacheInterceptor } from '../common/cache.js'
import { zodParam } from '../common/zod-param.pipe.js'

import { FiStatsResponseDto } from './fi-stats.dto.js'
import { FiStatsService } from './fi-stats.service.js'

const querySchema = z.object({
  brand: z.string().trim().min(1),
  model: z.string().trim().min(1),
  year: z.coerce.number().int().min(1900).max(2100),
  /** Registry `fuel` text (БЕНЗИН, ДИЗЕЛЬНЕ, ЕЛЕКТРО АБО БЕНЗИН …); picks the Finnish fuel class. */
  fuel: z.string().trim().min(1).optional(),
  /** Registry `kind` text; omitted = passenger car. Only cars have Finnish figures. */
  kind: z.string().trim().min(1).optional()
})

@ApiTags('fi-stats')
@Controller('api/fi-stats')
export class FiStatsController {
  constructor(@Inject(FiStatsService) private readonly fiStatsService: FiStatsService) {}

  /** Finnish register aggregates (Traficom, CC BY 4.0) for the model: mileage by age, still on the road, shares, spec fallback. */
  @Get()
  @UseInterceptors(lookupCacheInterceptor(LOOKUP_CACHE))
  @ApiQuery({ name: 'brand', required: true })
  @ApiQuery({ name: 'model', required: true })
  @ApiQuery({ name: 'year', required: true })
  @ApiQuery({ name: 'fuel', required: false })
  @ApiQuery({ name: 'kind', required: false })
  @ApiOkResponse({ type: FiStatsResponseDto })
  lookup(@Query(zodParam(querySchema)) query: z.infer<typeof querySchema>): Promise<FiStatsResponseDto> {
    return this.fiStatsService.lookup(query.brand, query.model, query.year, { fuel: query.fuel, kind: query.kind })
  }
}
