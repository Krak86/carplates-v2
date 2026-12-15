import { Module } from '@nestjs/common'

import { FiStatsController } from './fi-stats.controller.js'
import { FiStatsService } from './fi-stats.service.js'

@Module({
  controllers: [FiStatsController],
  providers: [FiStatsService],
  exports: [FiStatsService]
})
export class FiStatsModule {}
