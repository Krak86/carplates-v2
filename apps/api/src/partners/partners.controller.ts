import { Body, Controller, Delete, Get, Header, HttpCode, Inject, Param, Post, UseGuards } from '@nestjs/common'
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { partnerKeyCreateRequestSchema, partnerKeyIdSchema } from '@carplates/shared'
import type {
  PartnerKeyCreatedResponse,
  PartnerKeyCreateRequest,
  PartnerKeyListResponse,
  SessionUser
} from '@carplates/shared'

import { CurrentUser, SessionGuard } from '@/auth/session.guard.js'
import { PARTNER_KEY_CREATE_THROTTLE } from '@/common/throttle.js'
import { zodParam } from '@/common/zod-param.pipe.js'

import { PartnerKeyCreatedDto, PartnerKeyListDto } from './partners.dto.js'
import { PartnersService } from './partners.service.js'

/** The signed-in user's partner API keys: list, create (the key is shown once), revoke. */
@ApiTags('partners')
@Controller('api/partners/keys')
@UseGuards(SessionGuard)
export class PartnersController {
  constructor(@Inject(PartnersService) private readonly partnersService: PartnersService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: PartnerKeyListDto })
  list(@CurrentUser() user: SessionUser): Promise<PartnerKeyListResponse> {
    return this.partnersService.list(user.id)
  }

  @Post()
  @Throttle(PARTNER_KEY_CREATE_THROTTLE)
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: PartnerKeyCreatedDto })
  create(
    @CurrentUser() user: SessionUser,
    @Body(zodParam(partnerKeyCreateRequestSchema)) body: PartnerKeyCreateRequest
  ): Promise<PartnerKeyCreatedResponse> {
    return this.partnersService.create(user.id, body.name)
  }

  @Delete(':id')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  @ApiNoContentResponse()
  revoke(@CurrentUser() user: SessionUser, @Param('id', zodParam(partnerKeyIdSchema)) id: string): Promise<void> {
    return this.partnersService.revoke(user.id, id)
  }
}
