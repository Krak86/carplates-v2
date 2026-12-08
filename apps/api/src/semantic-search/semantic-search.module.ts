import { Module } from '@nestjs/common'

import { AdminVectorsController } from './admin-vectors.controller.js'
import { AdminVectorsService } from './admin-vectors.service.js'
import { EmbedderService } from './embedder.service.js'
import { SemanticSearchController } from './semantic-search.controller.js'
import { SemanticSearchService } from './semantic-search.service.js'

@Module({
  controllers: [SemanticSearchController, AdminVectorsController],
  providers: [SemanticSearchService, AdminVectorsService, EmbedderService]
})
export class SemanticSearchModule {}
