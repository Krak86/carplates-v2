import { Body, Controller, Header, Inject, Post, UseGuards } from '@nestjs/common'
import { ApiCreatedResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { createZodDto } from 'nestjs-zod'
import { adminStoryDraftRequestSchema, adminStoryDraftResponseSchema } from '@carplates/shared'
import type { AdminStoryDraftRequest } from '@carplates/shared'

import { AdminGuard } from '@/auth/session.guard.js'
import { CMS_STORY_CREATE_THROTTLE } from '@/common/throttle.js'
import { zodParam } from '@/common/zod-param.pipe.js'

import { CmsStoryCreateService } from './cms-story-create.service.js'

class AdminStoryDraftDto extends createZodDto(adminStoryDraftResponseSchema) {}

/** Quick-create of an unpublished data story for the Vue admin. Admin-only, throttled, never cached; the body lists known fields only. */
@ApiTags('admin')
@Controller('api/admin/cms')
@UseGuards(AdminGuard)
@Throttle(CMS_STORY_CREATE_THROTTLE)
export class CmsStoryCreateController {
  constructor(@Inject(CmsStoryCreateService) private readonly stories: CmsStoryCreateService) {}

  @Post('data-stories')
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: AdminStoryDraftDto })
  create(@Body(zodParam(adminStoryDraftRequestSchema)) body: AdminStoryDraftRequest): Promise<AdminStoryDraftDto> {
    return this.stories.create(body)
  }
}
