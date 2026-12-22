import { Controller, Get, Header, Inject, Param, Query, UseGuards } from '@nestjs/common'
import { ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { createZodDto } from 'nestjs-zod'
import { adminCmsListResponseSchema, adminCmsQuerySchema, adminCmsTypeSchema } from '@carplates/shared'
import type { AdminCmsQuery, AdminCmsType } from '@carplates/shared'

import { AdminGuard } from '@/auth/session.guard.js'
import { CMS_ADMIN_THROTTLE } from '@/common/throttle.js'
import { zodParam } from '@/common/zod-param.pipe.js'

import { CmsDraftsService } from './cms-drafts.service.js'

class AdminCmsListDto extends createZodDto(adminCmsListResponseSchema) {}

/** Read-only Strapi lists (drafts included) for the Vue admin. Admin-only and never cached: drafts are unpublished content. */
@ApiTags('admin')
@Controller('api/admin/cms')
@UseGuards(AdminGuard)
@Throttle(CMS_ADMIN_THROTTLE)
export class CmsAdminController {
  constructor(@Inject(CmsDraftsService) private readonly drafts: CmsDraftsService) {}

  @Get(':type')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AdminCmsListDto })
  list(
    @Param('type', zodParam(adminCmsTypeSchema)) type: AdminCmsType,
    @Query(zodParam(adminCmsQuerySchema)) query: AdminCmsQuery
  ): Promise<AdminCmsListDto> {
    return this.drafts.list(type, query)
  }
}
