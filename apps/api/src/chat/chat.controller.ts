import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Post,
  ServiceUnavailableException,
  StreamableFile
} from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { Readable } from 'node:stream'
import { chatRequestSchema, isChatRegionBlocked } from '@carplates/shared'
import type { ChatRequest, ChatStatus } from '@carplates/shared'

import { CHAT_THROTTLE } from '../common/throttle.js'
import { zodParam } from '../common/zod-param.pipe.js'
import { ChatService } from './chat.service.js'
import { sseStream } from './sse.js'

/**
 * AI chat. Not in `PUBLIC_API_PATH_PREFIXES` and never edge-cached. The route must stay exactly `POST /api/chat`: the
 * Cloudflare WAF rule "Chat: block EEA, UK, CH" matches it (the check here stays the source of truth, `CF-IPCountry`).
 * The SSE body is a `StreamableFile` over a generator (no `@Res()`); the generator's `finally` aborts the model call.
 */
@ApiTags('chat')
@Controller('api/chat')
export class ChatController {
  constructor(@Inject(ChatService) private readonly chat: ChatService) {}

  /** Depends on the visitor's country, so `private, no-store` + `Vary` keep any cache from sharing it across countries. */
  @Get('status')
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'CF-IPCountry')
  status(@Headers('cf-ipcountry') country: string | undefined): ChatStatus {
    return this.chat.status(country)
  }

  // `@Header` here is also sent with errors, which is fine for no-store; the content type is on the StreamableFile
  // (a decorator for it would make Fastify refuse the JSON error body, see wiki-recolor.controller.ts).
  @Post()
  @HttpCode(200)
  @Throttle(CHAT_THROTTLE)
  @Header('Cache-Control', 'no-store')
  @Header('X-Accel-Buffering', 'no')
  send(
    @Headers('cf-ipcountry') country: string | undefined,
    @Body(zodParam(chatRequestSchema)) body: ChatRequest
  ): StreamableFile {
    if (isChatRegionBlocked(country)) throw new ForbiddenException('region')
    if (!this.chat.configured) throw new ServiceUnavailableException('disabled')
    const controller = new AbortController()
    const events = this.chat.stream(body, controller.signal)
    return new StreamableFile(Readable.from(sseStream(events, () => controller.abort())), { type: 'text/event-stream' })
  }
}
