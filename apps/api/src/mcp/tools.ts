import {
  DEFAULT_SEMANTIC_LIMIT,
  DEFAULT_SIMILAR_LIMIT,
  MAX_SEMANTIC_LIMIT,
  MAX_SIMILAR_LIMIT,
  SEMANTIC_LANGS,
  SEMANTIC_MAX_QUERY_LENGTH,
  SEMANTIC_MIN_QUERY_LENGTH,
  SEMANTIC_SOURCES,
  AUCTION_SOURCES,
  catalogSlugSchema
} from '@carplates/shared'
import { z } from 'zod'

/**
 * One source for the MCP tool list and its input validation (docs/mcp-plan.md). Raw Zod shapes, as the SDK wants them; the
 * handlers re-parse with the shared schemas (`semanticSearchQuerySchema`, `similarModelsQuerySchema`) so the rules stay in one place.
 */
export const TOOL_NAMES = [
  'search_knowledge',
  'similar_models',
  'registry_stats',
  'wanted_stats',
  'auction_stats',
  'ownership_stats',
  'theft_stats',
  'auction_prices',
  'catalog_makes',
  'catalog_model'
] as const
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

/** Topics of `registry_stats`, each one a public `/api/stats/*` rollup and the site page that shows it. */
export const REGISTRY_STATS_TOPICS = [
  'overview',
  'top',
  'brands',
  'monthly',
  'ev',
  'imports',
  'origin',
  'regions'
] as const
export type RegistryStatsTopic = (typeof REGISTRY_STATS_TOPICS)[number]
export const DEFAULT_REGISTRY_STATS_TOPIC: RegistryStatsTopic = 'overview'

export const REGISTRY_STATS_PAGES: Record<RegistryStatsTopic, string> = {
  overview: '/stats',
  top: '/stats',
  brands: '/stats',
  monthly: '/stats',
  ev: '/read/electric',
  imports: '/read/imports',
  origin: '/stats',
  regions: '/stats'
}

export const registryStatsShape = {
  topic: z
    .enum(REGISTRY_STATS_TOPICS)
    .optional()
    .describe(
      'overview: totals by year, region, body, fuel, colour, brand. top: record holders. brands: 100 biggest brands. ' +
        'monthly: new, imported and resold registrations, last 24 months. ev: electrified cars. imports: used imports vs dealer sales. ' +
        'origin: brand and assembly countries. regions: biggest brands per plate region. Default overview.'
    )
}

export const auctionStatsShape = {
  source: z.enum(AUCTION_SOURCES).optional().describe('setam or prozorro. Omit for both.')
}

export const ownershipStatsShape = {
  make: catalogSlugSchema
    .optional()
    .describe('Catalog make slug, for example "toyota". Give it together with model, or omit both.'),
  model: catalogSlugSchema
    .optional()
    .describe('Catalog model slug, for example "camry". Omit both for the all-models rollup and the busiest models.')
}

export const theftStatsShape = {
  make: catalogSlugSchema.describe('Catalog make slug, for example "toyota".'),
  model: catalogSlugSchema.describe('Catalog model slug, for example "camry".')
}

export const auctionPricesShape = {
  make: catalogSlugSchema.optional().describe('Catalog make slug. Give it together with model, or omit both.'),
  model: catalogSlugSchema
    .optional()
    .describe('Catalog model slug. Omit both for all cars and the models with most sold lots.'),
  source: z.enum(AUCTION_SOURCES).optional().describe('setam or prozorro. Omit for both.')
}

export const catalogModelShape = {
  make: catalogSlugSchema.describe('Catalog make slug, for example "volkswagen".'),
  model: catalogSlugSchema
    .optional()
    .describe('Catalog model slug, for example "golf". Omit to get the make and its models.')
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
  },
  registry_stats: {
    title: 'Ukrainian vehicle registry statistics',
    description:
      'Aggregate statistics of the Ukrainian vehicle registry (counts by year, region, brand, fuel, body, colour, EV share, imports). ' +
      'Totals only, never a single vehicle. Includes the carsua.app page that charts the same data.'
  },
  wanted_stats: {
    title: 'Wanted vehicles statistics',
    description:
      'Aggregates of the National Police list of vehicles wanted for unlawful taking: by year, region, brand, colour, ' +
      'median days to found. No individual vehicles or plates.'
  },
  auction_stats: {
    title: 'Seized vehicle auction statistics',
    description:
      'Aggregates of Ukrainian state auctions of seized vehicles (SETAM, Prozorro.Sale): lots, sold share, median prices, ' +
      'by month, region, make and model year. No individual lots.'
  },
  ownership_stats: {
    title: 'Owner holding time statistics',
    description:
      'How long Ukrainian owners keep a car before it changes hands, from the gaps between owner registrations: median, quartiles, ' +
      'share resold within a year and average owners, by age of the car at purchase, for all cars or one catalog model. Aggregates only.'
  },
  theft_stats: {
    title: 'Theft rate of a car model',
    description:
      'Cases on the National Police wanted list resolving to one catalog model against its registered fleet, with the all-model average ' +
      'and the regions with most cases. Counts only, no individual vehicles. Small samples are marked by the counts, not hidden.'
  },
  auction_prices: {
    title: 'Forced-sale prices by car age',
    description:
      'What sold lots of the Ukrainian forced sales (SETAM, Prozorro.Sale) fetched in UAH (median, p25, p75) by age of the car at the sale, ' +
      'for all cars, one catalog model, or the models with the most sold lots. Condition unknown, usually below market. No individual lots.'
  },
  catalog_makes: {
    title: 'Car makes on the Ukrainian roads',
    description:
      'Every car make of the carsua.app catalog with its number of cars in Ukraine, biggest first, with its page.'
  },
  catalog_model: {
    title: 'Car make or model rollup',
    description:
      'Registry rollup of one catalog model (cars on the road, model years, fuel, body, colours, regions, plus EU real-world fuel use per registration year when known), or, without a model, ' +
      'the make with all its models. Slugs as on carsua.app.'
  }
}
