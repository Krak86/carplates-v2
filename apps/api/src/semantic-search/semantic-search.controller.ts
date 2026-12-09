import { Controller, Get, Inject, Query, UseInterceptors } from '@nestjs/common'
import { ApiOkResponse, ApiQuery, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import {
  DEFAULT_SEMANTIC_LIMIT,
  MAX_SEMANTIC_LIMIT,
  SEMANTIC_LANGS,
  SEMANTIC_SOURCES,
  semanticSearchQuerySchema,
  type SemanticSearchQuery,
  type SemanticSearchResponse
} from '@carplates/shared'

import { lookupCacheInterceptor, SEMANTIC_CACHE } from '../common/cache.js'
import { SEMANTIC_SEARCH_THROTTLE } from '../common/throttle.js'
import { zodParam } from '../common/zod-param.pipe.js'
import { SemanticSearchService } from './semantic-search.service.js'

/**
 * Free-text search over the vector index (help, catalog, recalls). The client sends plate / VIN text to the plate / VIN lookups
 * first. Edge-cached per `q` + `lang` (the URL is the cache key); not in `PUBLIC_API_PATH_PREFIXES` (it is derived from our own
 * index and costs CPU), and not in `lib/offline-cache.ts` (needs the server).
 */
@ApiTags('search')
@Controller('api/search/semantic')
@Throttle(SEMANTIC_SEARCH_THROTTLE)
@UseInterceptors(lookupCacheInterceptor(SEMANTIC_CACHE))
export class SemanticSearchController {
  constructor(@Inject(SemanticSearchService) private readonly semantic: SemanticSearchService) {}

  @Get()
  @ApiQuery({ name: 'q', required: true, description: 'Free text, 2-200 characters' })
  @ApiQuery({ name: 'lang', required: true, enum: SEMANTIC_LANGS })
  @ApiQuery({ name: 'source', required: false, enum: SEMANTIC_SOURCES })
  @ApiQuery({
    name: 'forModel',
    required: false,
    description: 'Only documents covering this `<make>/<model>` slug; needs source=recall or mot'
  })
  @ApiQuery({
    name: 'band',
    required: false,
    description:
      'MOT mileage band index 0-7 (car edges in km: 0, 25k, 50k, 75k, 100k, 150k, 200k, 250k); needs source=mot'
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: `1-${MAX_SEMANTIC_LIMIT}, default ${DEFAULT_SEMANTIC_LIMIT}`
  })
  @ApiOkResponse({ description: 'One hit per document, nearest first (`SemanticSearchResponse`)' })
  @ApiServiceUnavailableResponse({ description: 'The embedding model is not available or too busy' })
  search(@Query(zodParam(semanticSearchQuerySchema)) query: SemanticSearchQuery): Promise<SemanticSearchResponse> {
    return this.semantic.search(query)
  }
}
