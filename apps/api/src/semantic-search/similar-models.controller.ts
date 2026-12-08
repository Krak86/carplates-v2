import { Controller, Get, Inject, Query, UseInterceptors } from '@nestjs/common'
import { ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import {
  DEFAULT_SIMILAR_LIMIT,
  MAX_SIMILAR_LIMIT,
  SEMANTIC_LANGS,
  similarModelsQuerySchema,
  type SimilarModelsQuery,
  type SimilarModelsResponse
} from '@carplates/shared'

import { lookupCacheInterceptor, SEMANTIC_CACHE } from '../common/cache.js'
import { SIMILAR_MODELS_THROTTLE } from '../common/throttle.js'
import { zodParam } from '../common/zod-param.pipe.js'
import { SimilarModelsService } from './similar-models.service.js'

/**
 * Nearest catalog models of a model page ("Similar models"). Edge-cached per make + model + lang (the URL is the key); not in
 * `PUBLIC_API_PATH_PREFIXES` and not in `lib/offline-cache.ts` (derived from our own index, needs the server).
 */
@ApiTags('search')
@Controller('api/search/semantic/similar')
@Throttle(SIMILAR_MODELS_THROTTLE)
@UseInterceptors(lookupCacheInterceptor(SEMANTIC_CACHE))
export class SimilarModelsController {
  constructor(@Inject(SimilarModelsService) private readonly similarModels: SimilarModelsService) {}

  @Get()
  @ApiQuery({ name: 'make', required: true, description: 'Catalog make slug' })
  @ApiQuery({ name: 'model', required: true, description: 'Catalog model slug' })
  @ApiQuery({ name: 'lang', required: true, enum: SEMANTIC_LANGS })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: `1-${MAX_SIMILAR_LIMIT}, default ${DEFAULT_SIMILAR_LIMIT}`
  })
  @ApiOkResponse({ description: 'Nearest models with a page, nearest first (`SimilarModelsResponse`)' })
  similar(@Query(zodParam(similarModelsQuerySchema)) query: SimilarModelsQuery): Promise<SimilarModelsResponse> {
    return this.similarModels.similar(query)
  }
}
