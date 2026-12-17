import { Controller, Get, Header, Inject, Query, UseGuards } from '@nestjs/common'
import { ApiExcludeEndpoint, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { createZodDto } from 'nestjs-zod'
import { adminCheckQuerySchema, adminCheckResponseSchema, adminLinksResponseSchema } from '@carplates/shared'

import { AdminGuard } from '../auth/session.guard.js'
import { ServiceTokenGuard } from '../common/service-token.guard.js'
import { zodParam } from '../common/zod-param.pipe.js'

import { ADMIN_LINKS } from './admin-links.js'
import { AdminUsersDto } from './features.dto.js'
import { FeaturesService } from './features.service.js'

class AdminLinksDto extends createZodDto(adminLinksResponseSchema) {}

class AdminCheckDto extends createZodDto(adminCheckResponseSchema) {}

/** Read-only admin views. The admin role itself is granted in the DB only (see migrations/0034_app_accounts.sql). */
@ApiTags('admin')
@Controller('api/admin')
export class AdminController {
  constructor(@Inject(FeaturesService) private readonly featuresService: FeaturesService) {}

  /** Service-to-service (Next console): is this email an admin? Not cacheable, never public. */
  @Get('check')
  @UseGuards(ServiceTokenGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  @ApiExcludeEndpoint()
  async check(@Query('email', zodParam(adminCheckQuerySchema.shape.email)) email: string): Promise<AdminCheckDto> {
    return { admin: await this.featuresService.isAdminEmail(email) }
  }

  @Get('users')
  @UseGuards(AdminGuard)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AdminUsersDto })
  async users(): Promise<AdminUsersDto> {
    return { users: await this.featuresService.listUsers() }
  }

  @Get('links')
  @UseGuards(AdminGuard)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AdminLinksDto })
  links(): AdminLinksDto {
    return { links: [...ADMIN_LINKS] }
  }
}
