import { Body, Controller, Get, Header, Inject, Put, Query, UseGuards } from '@nestjs/common'
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { createZodDto } from 'nestjs-zod'
import {
  adminMissLabelsRequestSchema,
  adminMissPromoteRequestSchema,
  adminMissUpdateResponseSchema,
  adminVectorMissesQuerySchema,
  adminVectorMissesResponseSchema,
  adminVectorsQuerySchema,
  adminVectorsResponseSchema
} from '@carplates/shared'
import type {
  AdminMissLabelsRequest,
  AdminMissPromoteRequest,
  AdminVectorMissesQuery,
  AdminVectorsQuery
} from '@carplates/shared'

import { AdminGuard } from '../auth/session.guard.js'
import { ADMIN_VECTORS_THROTTLE } from '../common/throttle.js'
import { zodParam } from '../common/zod-param.pipe.js'
import { AdminVectorsService } from './admin-vectors.service.js'

class AdminVectorsDto extends createZodDto(adminVectorsResponseSchema) {}
class AdminMissUpdateDto extends createZodDto(adminMissUpdateResponseSchema) {}
class AdminVectorMissesDto extends createZodDto(adminVectorMissesResponseSchema) {}

/** Raw vector retrieval for debugging. Admin-only, never cached, not in `PUBLIC_API_PATH_PREFIXES`. */
@ApiTags('admin')
@Controller('api/admin/vectors')
@UseGuards(AdminGuard)
@Throttle(ADMIN_VECTORS_THROTTLE)
export class AdminVectorsController {
  constructor(@Inject(AdminVectorsService) private readonly vectors: AdminVectorsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AdminVectorsDto })
  @ApiServiceUnavailableResponse({ description: 'The embedding model is not available or too busy' })
  inspect(@Query(zodParam(adminVectorsQuerySchema)) query: AdminVectorsQuery): Promise<AdminVectorsDto> {
    return this.vectors.inspect(query)
  }

  @Get('misses')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AdminVectorMissesDto })
  misses(@Query(zodParam(adminVectorMissesQuerySchema)) query: AdminVectorMissesQuery): Promise<AdminVectorMissesDto> {
    return this.vectors.misses(query)
  }

  /** Triage labels (one row, a bulk selection or an undo: each item carries its own label). */
  @Put('misses/labels')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AdminMissUpdateDto })
  setLabels(@Body(zodParam(adminMissLabelsRequestSchema)) body: AdminMissLabelsRequest): Promise<AdminMissUpdateDto> {
    return this.vectors.setLabels(body)
  }

  /** Marks a labelled miss for `pnpm ai:golden:export` (the UI never writes the golden-set file). */
  @Put('misses/promote')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AdminMissUpdateDto })
  promote(@Body(zodParam(adminMissPromoteRequestSchema)) body: AdminMissPromoteRequest): Promise<AdminMissUpdateDto> {
    return this.vectors.promote(body)
  }
}
