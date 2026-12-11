import { Module } from '@nestjs/common'

import { SemanticSearchModule } from '../semantic-search/semantic-search.module.js'
import { McpController } from './mcp.controller.js'
import { McpService } from './mcp.service.js'

@Module({
  imports: [SemanticSearchModule],
  controllers: [McpController],
  providers: [McpService]
})
export class McpModule {}
