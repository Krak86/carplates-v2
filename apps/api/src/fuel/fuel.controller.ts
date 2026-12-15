import { Controller, Get, Header, Inject, Query, UseInterceptors } from '@nestjs/common'
import { ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { z } from 'zod'

import { LOOKUP_CACHE, ROLLUP_CACHE, lookupCacheInterceptor } from '../common/cache.js'
import { CATALOG_THROTTLE } from '../common/throttle.js'
import { zodParam } from '../common/zod-param.pipe.js'

import { FuelEconomyDto, FuelRealOverviewDto, FuelRealYearsDto, FuelStatsDto, PowertrainStatsDto } from './fuel.dto.js'
import { FuelService } from './fuel.service.js'
import { FuelStatsService } from './fuel-stats.service.js'
import { PowertrainStatsService } from './powertrain-stats.service.js'
import { RealWorldStatsService } from './real-world-stats.service.js'

const realWorldQuerySchema = z.object({
  make: z.string().trim().min(1),
  model: z.string().trim().min(1)
})

const querySchema = z.object({
  make: z.string().trim().min(1),
  model: z.string().trim().min(1),
  year: z.coerce.number().int().min(1900).max(2100),
  fuel: z.string().trim().optional(),
  capacity: z.coerce.number().int().min(0).max(20000).optional()
})

@ApiTags('fuel')
@Controller('api/fuel')
export class FuelController {
  constructor(
    @Inject(FuelService) private readonly fuelService: FuelService,
    @Inject(FuelStatsService) private readonly fuelStatsService: FuelStatsService,
    @Inject(PowertrainStatsService) private readonly powertrainStatsService: PowertrainStatsService,
    @Inject(RealWorldStatsService) private readonly realWorldStatsService: RealWorldStatsService
  ) {}

  // Persisted reference data (pnpm ingest:fuel), not proxied live — see fuel.service.ts.
  @Get()
  @ApiQuery({ name: 'make', required: true })
  @ApiQuery({ name: 'model', required: true })
  @ApiQuery({ name: 'year', required: true })
  @ApiQuery({ name: 'fuel', required: false })
  @ApiQuery({ name: 'capacity', required: false })
  @ApiOkResponse({ type: FuelEconomyDto })
  estimate(@Query(zodParam(querySchema)) query: z.infer<typeof querySchema>): Promise<FuelEconomyDto> {
    return this.fuelService.estimate(query)
  }

  // OBFCM real-world fuel (pnpm ingest:obfcm): every registration year of one model, for the catalog page.
  @Get('real-world')
  @Throttle(CATALOG_THROTTLE)
  @UseInterceptors(lookupCacheInterceptor(LOOKUP_CACHE))
  @ApiQuery({ name: 'make', required: true })
  @ApiQuery({ name: 'model', required: true })
  @ApiOkResponse({ type: FuelRealYearsDto })
  realWorldYears(
    @Query(zodParam(realWorldQuerySchema)) query: z.infer<typeof realWorldQuerySchema>
  ): Promise<FuelRealYearsDto> {
    return this.realWorldStatsService.years(query.make, query.model)
  }

  // OBFCM roll-ups (gap by fuel and brand, thirsty / frugal boards, PHEV electric share) for /fuel and the rankings.
  @Get('real-world/overview')
  @Header('Cache-Control', ROLLUP_CACHE)
  @ApiOkResponse({ type: FuelRealOverviewDto })
  realWorldOverview(): Promise<FuelRealOverviewDto> {
    return this.realWorldStatsService.overview()
  }

  // Rollup for the /fuel page, rebuilt by `pnpm db:refresh-fuel-stats` — see fuel-stats.service.ts.
  @Get('stats')
  @Header('Cache-Control', ROLLUP_CACHE)
  @ApiOkResponse({ type: FuelStatsDto })
  stats(): Promise<FuelStatsDto> {
    return this.fuelStatsService.get()
  }

  // Fuel-class breakdown (counts, shares, top/rare models and brands) from the same rollup table.
  @Get('powertrains')
  @Header('Cache-Control', ROLLUP_CACHE)
  @ApiOkResponse({ type: PowertrainStatsDto })
  powertrains(): Promise<PowertrainStatsDto> {
    return this.powertrainStatsService.get()
  }
}
