import { Controller, Get, Header, Inject, Query } from '@nestjs/common'
import { ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import {
  AUCTION_SOURCES,
  auctionListQuerySchema,
  auctionPricesQuerySchema,
  isVin,
  normalizePlate
} from '@carplates/shared'
import type { AuctionListParams, AuctionPricesQuery, AuctionPricesResponse } from '@carplates/shared'
import { z } from 'zod'

import { ROLLUP_CACHE, STATS_CACHE } from '../common/cache.js'
import { PLATE_LOOKUP_THROTTLE } from '../common/throttle.js'
import { zodParam } from '../common/zod-param.pipe.js'

import { AuctionListResponseDto, AuctionResponseDto, AuctionStatsResponseDto } from './auctions.dto.js'
import { AuctionsService } from './auctions.service.js'
import { AuctionsStatsService } from './auctions-stats.service.js'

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

const statsQuerySchema = z.object({ source: z.enum(AUCTION_SOURCES).optional() })

@ApiTags('auctions')
@Controller('api/auctions')
export class AuctionsController {
  constructor(
    @Inject(AuctionsService) private readonly auctionsService: AuctionsService,
    @Inject(AuctionsStatsService) private readonly statsService: AuctionsStatsService
  ) {}

  /** Aggregates over every stored lot of both sources (or `?source=setam|prozorro`), for the `/auctions` page. */
  @Get('stats')
  @Header('Cache-Control', ROLLUP_CACHE)
  @ApiQuery({ name: 'source', required: false, enum: AUCTION_SOURCES })
  @ApiOkResponse({ type: AuctionStatsResponseDto })
  stats(@Query(zodParam(statsQuerySchema)) query: z.infer<typeof statsQuerySchema>): Promise<AuctionStatsResponseDto> {
    return this.statsService.stats(query.source)
  }

  /** What sold lots of both sources fetched, in UAH by age of the car (all cars, one catalog model, or the busiest models). */
  @Get('prices')
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({
    description:
      'Sale prices of forced sales (SETAM, Prozorro.Sale) { asOf, source, overall, model, top }: per age band of the car at the sale lots, median, p25, p75 in UAH. Optional make + model (catalog slugs) select one model; top lists the models with the most sold lots when none is given; optional source. Gate on at least 5 lots. Forced sales, condition unknown, usually below market.'
  })
  prices(@Query(zodParam(auctionPricesQuerySchema)) query: AuctionPricesQuery): Promise<AuctionPricesResponse> {
    return this.statsService.prices(query)
  }

  /** One page of the public lot list (filters, sort), for the `/auctions` page. */
  @Get('lots')
  @Throttle(PLATE_LOOKUP_THROTTLE)
  @ApiOkResponse({ type: AuctionListResponseDto })
  lots(@Query(zodParam(auctionListQuerySchema)) query: AuctionListParams): Promise<AuctionListResponseDto> {
    return this.statsService.list(query)
  }

  /** Lots of both sources (SETAM seized property, Prozorro.Sale) that name this plate / VIN, newest first. */
  @Get()
  @Throttle(PLATE_LOOKUP_THROTTLE)
  @ApiQuery({ name: 'plate', required: false })
  @ApiQuery({ name: 'vin', required: false })
  @ApiOkResponse({ type: AuctionResponseDto })
  lookup(@Query(zodParam(querySchema)) query: z.infer<typeof querySchema>): Promise<AuctionResponseDto> {
    return this.auctionsService.lookup(query.plate, query.vin)
  }
}
