import { Controller, Get, Header, HttpCode, Inject, Post, Query, Req } from '@nestjs/common'
import { ApiConsumes, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { speechLangSchema, type SpeechLang, type SpeechStatus, type TranscribeResponse } from '@carplates/shared'
import type { FastifyRequest } from 'fastify'

import { SPEECH_THROTTLE } from '../common/throttle.js'
import { zodParam } from '../common/zod-param.pipe.js'
import { readAudio } from './read-audio.js'
import { SpeechService } from './speech.service.js'

@ApiTags('speech')
@Controller('api/speech')
export class SpeechController {
  constructor(@Inject(SpeechService) private readonly speech: SpeechService) {}

  @Get('status')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'Whether voice input is available (SpeechStatus)' })
  status(): SpeechStatus {
    return { enabled: this.speech.enabled }
  }

  @Post('transcribe')
  @HttpCode(200)
  @Throttle(SPEECH_THROTTLE)
  @Header('Cache-Control', 'no-store')
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ description: 'The recognised text (TranscribeResponse)' })
  async transcribe(
    @Req() req: FastifyRequest,
    @Query('lang', zodParam(speechLangSchema)) lang: SpeechLang
  ): Promise<TranscribeResponse> {
    return this.speech.transcribe(await readAudio(req), lang)
  }
}
