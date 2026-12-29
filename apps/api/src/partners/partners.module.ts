import { Module } from '@nestjs/common'

import { PartnerKeyAccessService } from './partner-key-access.service.js'
import { PartnerUsageController } from './partner-usage.controller.js'
import { PartnerUsageService } from './partner-usage.service.js'
import { PartnersController } from './partners.controller.js'
import { PartnersService } from './partners.service.js'

@Module({
  controllers: [PartnersController, PartnerUsageController],
  providers: [PartnersService, PartnerKeyAccessService, PartnerUsageService],
  exports: [PartnerKeyAccessService]
})
export class PartnersModule {}
