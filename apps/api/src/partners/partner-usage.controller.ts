import { Controller, Get, Header, Inject, UseGuards } from '@nestjs/common'
import { ApiOkResponse, ApiTags } from '@nestjs/swagger'
import type { PartnerUsageResponse, SessionUser } from '@carplates/shared'

import { CurrentUser, SessionGuard } from '@/auth/session.guard.js'

import { PartnerUsageService } from './partner-usage.service.js'
import { PartnerUsageDto } from './partners.dto.js'

/** Daily request counts of the signed-in user's partner keys. */
@ApiTags('partners')
@Controller('api/partners/usage')
@UseGuards(SessionGuard)
export class PartnerUsageController {
  constructor(@Inject(PartnerUsageService) private readonly usageService: PartnerUsageService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PartnerUsageDto })
  usage(@CurrentUser() user: SessionUser): Promise<PartnerUsageResponse> {
    return this.usageService.usage(user.id)
  }
}
