import { Module } from '@nestjs/common'

import { EmbedderService } from './embedder.service.js'
import { SemanticSearchController } from './semantic-search.controller.js'
import { SemanticSearchService } from './semantic-search.service.js'

@Module({
  controllers: [SemanticSearchController],
  providers: [SemanticSearchService, EmbedderService]
})
export class SemanticSearchModule {}
