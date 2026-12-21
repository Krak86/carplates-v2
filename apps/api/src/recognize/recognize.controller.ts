import { Controller, Header, Inject, Post, Query, Req, StreamableFile, UseGuards } from '@nestjs/common'
import { ApiConsumes, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import type { FastifyRequest } from 'fastify'

import { UPLOAD_LIMITS } from '@carplates/shared'
import type { PhotoModelsResponse } from '@carplates/shared'

import { AppThrottlerGuard } from '../common/app-throttler.guard.js'
import { CloudRecognizeService } from './cloud-recognize.service.js'
import { ModelGuessService } from './model-guess.service.js'
import { LocalRecognizeService } from './local-recognize.service.js'
import { PlateRecognizeDto, VinRecognizeDto } from './recognize.dto.js'
import { progressResponse } from './progress-stream.js'
import { readUpload } from './read-upload.js'
import { VinRecognizeService } from './vin-recognize.service.js'

@ApiTags('recognize')
@Controller('api/recognize')
export class RecognizeController {
  constructor(
    @Inject(CloudRecognizeService) private readonly cloud: CloudRecognizeService,
    @Inject(LocalRecognizeService) private readonly local: LocalRecognizeService,
    @Inject(VinRecognizeService) private readonly vin: VinRecognizeService,
    @Inject(ModelGuessService) private readonly modelGuess: ModelGuessService
  ) {}

  /** `?progress=1`: NDJSON steps then a `result` / `error` line (PhotoStreamEvent); without it plain JSON. */
  @Post('plate/local')
  @UseGuards(AppThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  @Header('X-Accel-Buffering', 'no')
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: PlateRecognizeDto })
  async recognizeLocal(
    @Req() req: FastifyRequest,
    @Query('progress') progress?: string
  ): Promise<PlateRecognizeDto | StreamableFile> {
    const image = await readUpload(req, UPLOAD_LIMITS.recognizePhoto)
    if (progress === '1') return progressResponse(onStep => this.local.recognize(image, { onStep }))
    return this.local.recognize(image)
  }

  @Post('plate/cloud')
  @UseGuards(AppThrottlerGuard)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: PlateRecognizeDto })
  async recognizeCloud(@Req() req: FastifyRequest): Promise<PlateRecognizeDto> {
    return this.cloud.recognize(await readUpload(req, UPLOAD_LIMITS.recognizePhoto))
  }

  @Post('vin')
  @UseGuards(AppThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: VinRecognizeDto })
  async recognizeVin(@Req() req: FastifyRequest): Promise<VinRecognizeDto> {
    return this.vin.recognize(await readUpload(req, UPLOAD_LIMITS.recognizePhoto))
  }

  @Post('model')
  @UseGuards(AppThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  @Header('X-Accel-Buffering', 'no')
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ description: 'Looks-like guesses of the cars in a photo (PhotoModelsResponse)' })
  async recognizeModel(
    @Req() req: FastifyRequest,
    @Query('progress') progress?: string
  ): Promise<PhotoModelsResponse | StreamableFile> {
    const image = await readUpload(req, UPLOAD_LIMITS.recognizePhoto)
    if (progress === '1') return progressResponse(onStep => this.modelGuess.recognize(image, { onStep }))
    return this.modelGuess.recognize(image)
  }
}
