import { Module } from '@nestjs/common'

import { AdminVectorsController } from './admin-vectors.controller.js'
import { AdminVectorsService } from './admin-vectors.service.js'
import { EmbedderService } from './embedder.service.js'
import { MotLexiconService } from './mot-lexicon.service.js'
import { SemanticSearchController } from './semantic-search.controller.js'
import { SemanticSearchService } from './semantic-search.service.js'
import { SimilarModelsController } from './similar-models.controller.js'
import { SimilarModelsService } from './similar-models.service.js'

@Module({
  controllers: [SemanticSearchController, SimilarModelsController, AdminVectorsController],
  providers: [SemanticSearchService, SimilarModelsService, AdminVectorsService, EmbedderService, MotLexiconService],
  exports: [SemanticSearchService, SimilarModelsService]
})
export class SemanticSearchModule {}
