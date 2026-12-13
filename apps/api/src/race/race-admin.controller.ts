import { Controller, Get, Header, Inject, UseGuards } from '@nestjs/common'
import { ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { createZodDto } from 'nestjs-zod'
import { raceMetricsSchema } from '@carplates/shared'

import { AdminGuard } from '../auth/session.guard.js'

import { RaceMetricsService } from './race.metrics.js'

class RaceMetricsDto extends createZodDto(raceMetricsSchema) {}

@ApiTags('admin')
@Controller('api/admin/race')
@UseGuards(AdminGuard)
export class RaceAdminController {
  constructor(@Inject(RaceMetricsService) private readonly metrics: RaceMetricsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: RaceMetricsDto })
  get(): Promise<RaceMetricsDto> {
    return this.metrics.snapshot()
  }
}
