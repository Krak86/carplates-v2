import { Controller, Get, Header, Inject, Param, Query } from '@nestjs/common'
import { ApiOkResponse, ApiParam, ApiTags } from '@nestjs/swagger'
import {
  STATS_FIELD_DIMENSIONS,
  ownershipQuerySchema,
  raionStatsQuerySchema,
  statsFieldDimensionSchema
} from '@carplates/shared'
import type {
  DistributionResponse,
  EvStatsResponse,
  ImportsStatsResponse,
  MonthlyStatsResponse,
  OwnershipQuery,
  OwnershipResponse,
  VinFlagsStatsResponse,
  OriginStatsResponse,
  RegionBrandStatsResponse,
  RegionFacetStatsResponse,
  RaionStatsQuery,
  RaionStatsResponse,
  BrandStatsResponse,
  SizeModelsResponse,
  StatsFieldDimension,
  StatsFieldResponse
} from '@carplates/shared'

import { STATS_CACHE } from '../common/cache.js'
import { zodParam } from '../common/zod-param.pipe.js'
import { DataVersionResponseDto, StatsResponseDto, StatsTopResponseDto } from './stats.dto.js'
import { StatsService } from './stats.service.js'

@ApiTags('stats')
@Controller('api/stats')
export class StatsController {
  constructor(@Inject(StatsService) private readonly statsService: StatsService) {}

  @Get()
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({ type: StatsResponseDto })
  get(): Promise<StatsResponseDto> {
    return this.statsService.get()
  }

  @Get('top')
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({ type: StatsTopResponseDto })
  top(): Promise<StatsTopResponseDto> {
    return this.statsService.top()
  }

  @Get('distribution')
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({
    description: 'Fleet histograms { width, buckets: [[edge, cars]] } for power, hp/tonne and engine size'
  })
  distribution(): Promise<DistributionResponse> {
    return this.statsService.distribution()
  }

  @Get('size-models')
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({
    description:
      'Passenger models { brand, model, n, body, rdwBody, lengthMm, widthMm, heightMm, wheelbaseMm }, biggest first'
  })
  sizeModels(): Promise<SizeModelsResponse> {
    return this.statsService.sizeModels()
  }

  @Get('ev')
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({
    description:
      'Electrified passenger cars { total, fleet, byYear, byRegion, topModels }: electric-only vs hybrid with electricity'
  })
  ev(): Promise<EvStatsResponse> {
    return this.statsService.ev()
  }

  @Get('imports')
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({
    description:
      'Used imports vs dealer sales { total, byYear, byCountry, topModels } by registration operation; country = the VIN build country'
  })
  imports(): Promise<ImportsStatsResponse> {
    return this.statsService.imports()
  }

  @Get('monthly')
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({
    description:
      'Registry operations per month { months: [{ month: YYYY-MM, new, import, resale }] }, last 24 months: new-vehicle registrations, used imports and resales'
  })
  monthly(): Promise<MonthlyStatsResponse> {
    return this.statsService.monthly()
  }

  @Get('vin-flags')
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({
    description:
      'VIN consistency flag totals { asOf, totals: [{ flag, flagged, checked }] } for multi_plate, wmi_brand and year_char: flagged VINs out of the registered cars the rule could be applied to. Counts only.'
  })
  vinFlags(): Promise<VinFlagsStatsResponse> {
    return this.statsService.vinFlagTotals()
  }

  @Get('ownership')
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({
    description:
      'Owner holding time { asOf, overall, model, top } from the gaps between owner starts: per age band at purchase tenures, medianDays, p25Days, p75Days, flip1y (tenures of at most a year), avgOwners. Optional make + model (catalog slugs) select one model; top lists the busiest models when none is given. Gate on at least 200 tenures.'
  })
  ownership(@Query(zodParam(ownershipQuerySchema)) query: OwnershipQuery): Promise<OwnershipResponse> {
    return this.statsService.ownership(query)
  }

  @Get('origin')
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({
    description:
      'Passenger cars { total, byBrand, byPlant } by brand home country and VIN assembly country (ISO or a former state by model year; empty country = unknown)'
  })
  origin(): Promise<OriginStatsResponse> {
    return this.statsService.origin()
  }

  @Get('region-brands')
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({
    description:
      'Passenger cars { regions: [{ region, fleet, brands: [{ brand, n }] }] }: the 5 biggest brands per plate region'
  })
  regionBrands(): Promise<RegionBrandStatsResponse> {
    return this.statsService.regionBrands()
  }

  @Get('brands')
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({ description: 'The 100 biggest brands { brands: [{ brand, n }] } (feeds the /play quizzes)' })
  brands(): Promise<BrandStatsResponse> {
    return this.statsService.brands()
  }

  @Get('region-facets')
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({
    description:
      'Passenger cars { regions: [{ region, fleet, models, fuels, origins: [{ value, n }] }] }: top models and brand countries and the fuel split per plate region'
  })
  regionFacets(): Promise<RegionFacetStatsResponse> {
    return this.statsService.regionFacets()
  }

  @Get('raions')
  @Header('Cache-Control', STATS_CACHE)
  @ApiOkResponse({
    description:
      'Passenger cars per raion of the registration address, data to the end of 2025 { hazardYear, unresolved, noCode, raions: [{ oblast, raion, fleet, models, fuels, hazards, concentrations, auctions }] }. Optional oblast (Ukrainian name without "область"). Model and fuel cells under 10 are left out. Raion codes: zenodo.org/records/18863103 (CC BY 4.0).'
  })
  raions(@Query(zodParam(raionStatsQuerySchema)) query: RaionStatsQuery): Promise<RaionStatsResponse> {
    return this.statsService.raions(query)
  }

  @Get('field/:dimension')
  @Header('Cache-Control', STATS_CACHE)
  @ApiParam({ name: 'dimension', enum: STATS_FIELD_DIMENSIONS })
  @ApiOkResponse({ description: 'Rows of { value, totalRows, distinctPlates, distinctVins }' })
  field(
    @Param('dimension', zodParam(statsFieldDimensionSchema)) dimension: StatsFieldDimension
  ): Promise<StatsFieldResponse> {
    return this.statsService.field(dimension)
  }

  @Get('version')
  @ApiOkResponse({ type: DataVersionResponseDto })
  version(): Promise<DataVersionResponseDto> {
    return this.statsService.version()
  }
}
