import { Controller, Get, Header, Inject, Query } from '@nestjs/common'
import { ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { isVin, normalizePlate, theftQuerySchema } from '@carplates/shared'
import type { TheftQuery, TheftResponse } from '@carplates/shared'
import { z } from 'zod'

import { ROLLUP_CACHE } from '../common/cache.js'
import { PLATE_LOOKUP_THROTTLE } from '../common/throttle.js'
import { zodParam } from '../common/zod-param.pipe.js'

import { WantedResponseDto, WantedStatsResponseDto } from './wanted.dto.js'
import { WantedService } from './wanted.service.js'
import { WantedStatsService } from './wanted-stats.service.js'

const querySchema = z
  .object({
    plate: z.string().trim().min(1).max(20).optional(),
    vin: z.string().trim().min(11).max(20).optional()
  })
  .refine(q => !!q.plate || !!q.vin, { message: 'plate or vin is required' })
  .transform(q => ({
    plate: q.plate ? normalizePlate(q.plate) : null,
    vin: q.vin && isVin(q.vin) ? q.vin.replace(/\s+/g, '').toUpperCase() : null
  }))

@ApiTags('wanted')
@Controller('api/wanted')
export class WantedController {
  constructor(
    @Inject(WantedService) private readonly wantedService: WantedService,
    @Inject(WantedStatsService) private readonly statsService: WantedStatsService
  ) {}

  /** Aggregates over the whole wanted list and scraped history, for the `/wanted` page. */
  @Get('stats')
  @Header('Cache-Control', ROLLUP_CACHE)
  @ApiOkResponse({ type: WantedStatsResponseDto })
  stats(): Promise<WantedStatsResponseDto> {
    return this.statsService.stats()
  }

  /** One catalog model's wanted-for-theft cases against its registered fleet and the all-model average (gate on the minimum sample). */
  @Get('theft')
  @Header('Cache-Control', ROLLUP_CACHE)
  @ApiOkResponse({
    description:
      'Theft rate of one catalog model { asOf, overall, model, regions }: cases (wanted-list records resolving to the model, still wanted or removed), wanted (still on the list), fleet (current registrations). Required make + model (catalog slugs). Gate on fleet >= 2000 and cases >= 5; stolen cars are often de-registered, so the rate runs high.'
  })
  theft(@Query(zodParam(theftQuerySchema)) query: TheftQuery): Promise<TheftResponse> {
    return this.statsService.theft(query)
  }

  /** Is the plate / VIN on the National Police list of vehicles wanted for unlawful taking, now or earlier. */
  @Get()
  @Throttle(PLATE_LOOKUP_THROTTLE)
  @ApiQuery({ name: 'plate', required: false })
  @ApiQuery({ name: 'vin', required: false })
  @ApiOkResponse({ type: WantedResponseDto })
  lookup(@Query(zodParam(querySchema)) query: z.infer<typeof querySchema>): Promise<WantedResponseDto> {
    return this.wantedService.lookup(query.plate, query.vin)
  }
}
