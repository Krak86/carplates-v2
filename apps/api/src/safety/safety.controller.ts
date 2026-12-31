import { createReadStream } from 'node:fs'

import { Controller, Get, Header, Inject, Query, Res } from '@nestjs/common'
import { ApiExcludeEndpoint, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import type { FastifyReply } from 'fastify'
import { z } from 'zod'

import { ROLLUP_CACHE } from '../common/cache.js'
import { SAFETY_VIDEO_THROTTLE } from '../common/throttle.js'
import { zodParam } from '../common/zod-param.pipe.js'
import { CncapRatingsDto } from './cncap.dto.js'
import { CncapService } from './cncap.service.js'
import { EuroNcapRatingsDto } from './euroncap.dto.js'
import { EuroNcapService } from './euroncap.service.js'
import { IihsRatingsDto } from './iihs.dto.js'
import { IihsService } from './iihs.service.js'
import { JncapRatingsDto } from './jncap.dto.js'
import { JncapService } from './jncap.service.js'
import { KncapRatingsDto } from './kncap.dto.js'
import { KncapService } from './kncap.service.js'
import { SafetyRatingsDto } from './safety.dto.js'
import { SafetyService } from './safety.service.js'
import { SafetyStatsDto } from './safety-stats.dto.js'
import { SafetyStatsService } from './safety-stats.service.js'
import { SafetyVideoService } from './safety-video.service.js'

const querySchema = z.object({
  make: z.string().trim().min(1).max(100),
  model: z.string().trim().min(1).max(100),
  year: z.coerce.number().int().min(1900).max(2100)
})

const videoQuerySchema = z.object({
  url: z.string().url()
})

@ApiTags('safety')
@Controller('api/safety')
export class SafetyController {
  constructor(
    @Inject(SafetyService) private readonly safetyService: SafetyService,
    @Inject(SafetyVideoService) private readonly safetyVideoService: SafetyVideoService,
    @Inject(EuroNcapService) private readonly euroNcapService: EuroNcapService,
    @Inject(JncapService) private readonly jncapService: JncapService,
    @Inject(CncapService) private readonly cncapService: CncapService,
    @Inject(KncapService) private readonly kncapService: KncapService,
    @Inject(IihsService) private readonly iihsService: IihsService,
    @Inject(SafetyStatsService) private readonly safetyStatsService: SafetyStatsService
  ) {}

  @Get()
  @ApiQuery({ name: 'make', required: true })
  @ApiQuery({ name: 'model', required: true })
  @ApiQuery({ name: 'year', required: true })
  @ApiOkResponse({ type: SafetyRatingsDto })
  ratings(@Query(zodParam(querySchema)) query: z.infer<typeof querySchema>): Promise<SafetyRatingsDto> {
    return this.safetyService.ratings(query.make, query.model, query.year)
  }

  // Persisted (scraped), not proxied live — see euroncap.service.ts / scripts/src/euroncap.ts.
  @Get('euroncap')
  @ApiQuery({ name: 'make', required: true })
  @ApiQuery({ name: 'model', required: true })
  @ApiQuery({ name: 'year', required: true })
  @ApiOkResponse({ type: EuroNcapRatingsDto })
  euroNcapRatings(@Query(zodParam(querySchema)) query: z.infer<typeof querySchema>): Promise<EuroNcapRatingsDto> {
    return this.euroNcapService.ratings(query.make, query.model, query.year)
  }

  // Persisted (scraped), not proxied live — see jncap.service.ts / scripts/src/jncap.ts.
  @Get('jncap')
  @ApiQuery({ name: 'make', required: true })
  @ApiQuery({ name: 'model', required: true })
  @ApiQuery({ name: 'year', required: true })
  @ApiOkResponse({ type: JncapRatingsDto })
  jncapRatings(@Query(zodParam(querySchema)) query: z.infer<typeof querySchema>): Promise<JncapRatingsDto> {
    return this.jncapService.ratings(query.make, query.model, query.year)
  }

  // Persisted (scraped), not proxied live — see cncap.service.ts / scripts/src/cncap.ts.
  @Get('cncap')
  @ApiQuery({ name: 'make', required: true })
  @ApiQuery({ name: 'model', required: true })
  @ApiQuery({ name: 'year', required: true })
  @ApiOkResponse({ type: CncapRatingsDto })
  cncapRatings(@Query(zodParam(querySchema)) query: z.infer<typeof querySchema>): Promise<CncapRatingsDto> {
    return this.cncapService.ratings(query.make, query.model, query.year)
  }

  // Persisted (scraped), not proxied live — see kncap.service.ts / scripts/src/kncap.ts.
  @Get('kncap')
  @ApiQuery({ name: 'make', required: true })
  @ApiQuery({ name: 'model', required: true })
  @ApiQuery({ name: 'year', required: true })
  @ApiOkResponse({ type: KncapRatingsDto })
  kncapRatings(@Query(zodParam(querySchema)) query: z.infer<typeof querySchema>): Promise<KncapRatingsDto> {
    return this.kncapService.ratings(query.make, query.model, query.year)
  }

  // Persisted (scraped), not proxied live — see iihs.service.ts / scripts/src/iihs.ts.
  @Get('iihs')
  @ApiQuery({ name: 'make', required: true })
  @ApiQuery({ name: 'model', required: true })
  @ApiQuery({ name: 'year', required: true })
  @ApiOkResponse({ type: IihsRatingsDto })
  iihsRatings(@Query(zodParam(querySchema)) query: z.infer<typeof querySchema>): Promise<IihsRatingsDto> {
    return this.iihsService.ratings(query.make, query.model, query.year)
  }

  // Rollup for the /safety page, rebuilt by `pnpm db:refresh-safety-stats` — see safety-stats.service.ts.
  @Get('stats')
  @Header('Cache-Control', ROLLUP_CACHE)
  @ApiOkResponse({ type: SafetyStatsDto })
  stats(): Promise<SafetyStatsDto> {
    return this.safetyStatsService.get()
  }

  // Binary stream, not a Zod DTO response — the one exception to "no @Res()" (see SpaController).
  @Get('video')
  @Throttle(SAFETY_VIDEO_THROTTLE)
  @ApiExcludeEndpoint()
  async video(
    @Query(zodParam(videoQuerySchema)) query: z.infer<typeof videoQuerySchema>,
    @Res() reply: FastifyReply
  ): Promise<void> {
    const path = await this.safetyVideoService.transcode(query.url)
    reply.type('video/mp4').send(createReadStream(path))
  }
}
