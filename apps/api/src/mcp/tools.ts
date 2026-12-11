import {
  DEFAULT_SEMANTIC_LIMIT,
  DEFAULT_SIMILAR_LIMIT,
  MAX_SEMANTIC_LIMIT,
  MAX_SIMILAR_LIMIT,
  SEMANTIC_LANGS,
  SEMANTIC_MAX_QUERY_LENGTH,
  SEMANTIC_MIN_QUERY_LENGTH,
  SEMANTIC_SOURCES,
  catalogSlugSchema
} from '@carplates/shared'
import { z } from 'zod'

/**
 * One source for the MCP tool list and its input validation (docs/mcp-plan.md). Raw Zod shapes, as the SDK wants them; the
 * handlers re-parse with the shared schemas (`semanticSearchQuerySchema`, `similarModelsQuerySchema`) so the rules stay in one place.
 */
export const TOOL_NAMES = ['search_knowledge', 'similar_models'] as const
export type ToolName = (typeof TOOL_NAMES)[number]

export const searchKnowledgeShape = {
  q: z
    .string()
    .min(SEMANTIC_MIN_QUERY_LENGTH)
    .max(SEMANTIC_MAX_QUERY_LENGTH)
    .describe('Free-text question or topic, 2-200 characters. Not a plate or VIN.'),
  lang: z.enum(SEMANTIC_LANGS).describe('Language of the query and of the documents searched: ua, ru or en.'),
  source: z
    .enum(SEMANTIC_SOURCES)
    .optional()
    .describe('Restrict to help articles, law, catalog models, recalls or UK MOT faults. Omit to search all but MOT.'),
  limit: z.number().int().min(1).max(MAX_SEMANTIC_LIMIT).optional().describe(`Default ${DEFAULT_SEMANTIC_LIMIT}.`)
}

export const similarModelsShape = {
  make: catalogSlugSchema.describe('Catalog make slug, for example "volkswagen".'),
  model: catalogSlugSchema.describe('Catalog model slug, for example "golf".'),
  lang: z.enum(SEMANTIC_LANGS).describe('Language of the catalog documents: ua, ru or en.'),
  limit: z.number().int().min(1).max(MAX_SIMILAR_LIMIT).optional().describe(`Default ${DEFAULT_SIMILAR_LIMIT}.`)
}

export const TOOL_DESCRIPTIONS: Record<ToolName, { title: string; description: string }> = {
  search_knowledge: {
    title: 'Search carsua.app knowledge',
    description:
      'Semantic search over carsua.app help articles, Ukrainian vehicle law, the car model catalog and vehicle recalls. ' +
      'Returns the nearest documents with a snippet and a carsua.app link. Public registry-derived data only.'
  },
  similar_models: {
    title: 'Similar car models',
    description:
      'Car models closest to a given catalog model (same make slug and model slug as on carsua.app), nearest first, ' +
      'each with its carsua.app page.'
  }
}
