import { Controller, Get, Header, Inject, Query, UseGuards } from '@nestjs/common'
import { ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { createZodDto } from 'nestjs-zod'
import { adminAiUsageQuerySchema, adminAiUsageResponseSchema } from '@carplates/shared'
import type { AdminAiUsageQuery } from '@carplates/shared'

import { AdminGuard } from '../auth/session.guard.js'
import { ADMIN_VECTORS_THROTTLE } from '../common/throttle.js'
import { zodParam } from '../common/zod-param.pipe.js'
import { ChatUsageService } from './chat-usage.service.js'

class AdminAiUsageDto extends createZodDto(adminAiUsageResponseSchema) {}

/** Daily Gemini counters against the budget. Admin-only, never cached, not in `PUBLIC_API_PATH_PREFIXES`. */
@ApiTags('admin')
@Controller('api/admin/ai-usage')
@UseGuards(AdminGuard)
@Throttle(ADMIN_VECTORS_THROTTLE)
export class ChatUsageController {
  constructor(@Inject(ChatUsageService) private readonly usage: ChatUsageService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AdminAiUsageDto })
  get(@Query(zodParam(adminAiUsageQuerySchema)) query: AdminAiUsageQuery): Promise<AdminAiUsageDto> {
    return this.usage.usage(query)
  }
}
