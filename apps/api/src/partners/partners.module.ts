import { Module } from '@nestjs/common'

import { PartnerKeyAccessService } from './partner-key-access.service.js'
import { PartnersController } from './partners.controller.js'
import { PartnersService } from './partners.service.js'

@Module({
  controllers: [PartnersController],
  providers: [PartnersService, PartnerKeyAccessService],
  exports: [PartnerKeyAccessService]
})
export class PartnersModule {}
