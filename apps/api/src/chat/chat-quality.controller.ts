import { Controller, Get, Header, Inject, Query, UseGuards } from '@nestjs/common'
import { ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { createZodDto } from 'nestjs-zod'
import { adminChatQualityQuerySchema, adminChatQualityResponseSchema } from '@carplates/shared'
import type { AdminChatQualityQuery } from '@carplates/shared'

import { AdminGuard } from '../auth/session.guard.js'
import { ADMIN_VECTORS_THROTTLE } from '../common/throttle.js'
import { zodParam } from '../common/zod-param.pipe.js'
import { ChatQualityService } from './chat-quality.service.js'

class AdminChatQualityDto extends createZodDto(adminChatQualityResponseSchema) {}

/** Aggregates over the chat traces (ratings, latency, errors). Admin-only, never cached, not in `PUBLIC_API_PATH_PREFIXES`. */
@ApiTags('admin')
@Controller('api/admin/chat-quality')
@UseGuards(AdminGuard)
@Throttle(ADMIN_VECTORS_THROTTLE)
export class ChatQualityController {
  constructor(@Inject(ChatQualityService) private readonly quality: ChatQualityService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AdminChatQualityDto })
  get(@Query(zodParam(adminChatQualityQuerySchema)) query: AdminChatQualityQuery): Promise<AdminChatQualityDto> {
    return this.quality.quality(query)
  }
}
