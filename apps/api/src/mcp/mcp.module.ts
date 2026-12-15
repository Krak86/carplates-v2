import { Module } from '@nestjs/common'

import { AuctionsModule } from '../auctions/auctions.module.js'
import { CatalogModule } from '../catalog/catalog.module.js'
import { FuelModule } from '../fuel/fuel.module.js'
import { SemanticSearchModule } from '../semantic-search/semantic-search.module.js'
import { StatsModule } from '../stats/stats.module.js'
import { WantedModule } from '../wanted/wanted.module.js'
import { McpController } from './mcp.controller.js'
import { McpService } from './mcp.service.js'

@Module({
  imports: [SemanticSearchModule, StatsModule, WantedModule, AuctionsModule, CatalogModule, FuelModule],
  controllers: [McpController],
  providers: [McpService]
})
export class McpModule {}
