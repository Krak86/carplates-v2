import { Inject, Injectable } from '@nestjs/common'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import {
  auctionPricesQuerySchema,
  catalogPath,
  ownershipQuerySchema,
  similarModelsQuerySchema,
  semanticSearchQuerySchema,
  theftQuerySchema
} from '@carplates/shared'

import { AuctionsStatsService } from '../auctions/auctions-stats.service.js'
import { CatalogService } from '../catalog/catalog.service.js'
import { RealWorldStatsService } from '../fuel/real-world-stats.service.js'
import { StatsService } from '../stats/stats.service.js'
import { WantedStatsService } from '../wanted/wanted-stats.service.js'
import { loadEnv } from '../env.js'
import { SemanticSearchService } from '../semantic-search/semantic-search.service.js'
import { SimilarModelsService } from '../semantic-search/similar-models.service.js'
import {
  absoluteUrl,
  errorResult,
  jsonResult,
  trimOverview,
  wantedAggregates,
  withCatalogUrls,
  withHitUrls,
  withMakeUrls,
  withModelUrls
} from './helpers.js'
import {
  auctionPricesShape,
  auctionStatsShape,
  catalogModelShape,
  ownershipStatsShape,
  theftStatsShape,
  DEFAULT_REGISTRY_STATS_TOPIC,
  REGISTRY_STATS_PAGES,
  registryStatsShape,
  searchKnowledgeShape,
  similarModelsShape,
  TOOL_DESCRIPTIONS,
  type RegistryStatsTopic
} from './tools.js'

@Injectable()
export class McpService {
  constructor(
    @Inject(SemanticSearchService) private readonly semantic: SemanticSearchService,
    @Inject(SimilarModelsService) private readonly similarModels: SimilarModelsService,
    @Inject(StatsService) private readonly stats: StatsService,
    @Inject(WantedStatsService) private readonly wanted: WantedStatsService,
    @Inject(AuctionsStatsService) private readonly auctions: AuctionsStatsService,
    @Inject(CatalogService) private readonly catalog: CatalogService,
    @Inject(RealWorldStatsService) private readonly realWorld: RealWorldStatsService
  ) {}

  /** The tool list. Built per request: the transport is stateless, so there is no session to keep a server for. */
  buildServer(): McpServer {
    const siteUrl = loadEnv().PUBLIC_SITE_URL
    const server = new McpServer({ name: 'carsua', version: '1.0.0' })
    const readOnly = { readOnlyHint: true, idempotentHint: true, openWorldHint: false } as const

    server.registerTool(
      'search_knowledge',
      { ...TOOL_DESCRIPTIONS.search_knowledge, inputSchema: searchKnowledgeShape, annotations: readOnly },
      async args => {
        const query = semanticSearchQuerySchema.safeParse(args)
        if (!query.success) return errorResult(query.error.issues.map(i => i.message).join('; '))
        const result = await this.semantic.search(query.data)
        return jsonResult({ ...result, hits: withHitUrls(result.hits, siteUrl) })
      }
    )

    server.registerTool(
      'similar_models',
      { ...TOOL_DESCRIPTIONS.similar_models, inputSchema: similarModelsShape, annotations: readOnly },
      async args => {
        const query = similarModelsQuerySchema.safeParse(args)
        if (!query.success) return errorResult(query.error.issues.map(i => i.message).join('; '))
        const result = await this.similarModels.similar(query.data)
        return jsonResult({ ...result, models: withCatalogUrls(result.models, siteUrl) })
      }
    )

    server.registerTool(
      'registry_stats',
      { ...TOOL_DESCRIPTIONS.registry_stats, inputSchema: registryStatsShape, annotations: readOnly },
      async ({ topic = DEFAULT_REGISTRY_STATS_TOPIC }) => {
        const data = await this.registryStats(topic)
        return jsonResult({ topic, url: absoluteUrl(siteUrl, REGISTRY_STATS_PAGES[topic]), data })
      }
    )

    server.registerTool(
      'wanted_stats',
      { ...TOOL_DESCRIPTIONS.wanted_stats, inputSchema: {}, annotations: readOnly },
      async () =>
        jsonResult({ url: absoluteUrl(siteUrl, '/wanted'), data: wantedAggregates(await this.wanted.stats()) })
    )

    server.registerTool(
      'auction_stats',
      { ...TOOL_DESCRIPTIONS.auction_stats, inputSchema: auctionStatsShape, annotations: readOnly },
      async ({ source }) =>
        jsonResult({ url: absoluteUrl(siteUrl, '/auctions'), data: await this.auctions.stats(source) })
    )

    server.registerTool(
      'ownership_stats',
      { ...TOOL_DESCRIPTIONS.ownership_stats, inputSchema: ownershipStatsShape, annotations: readOnly },
      async args => {
        const query = ownershipQuerySchema.safeParse(args)
        if (!query.success) return errorResult(query.error.issues.map(i => i.message).join('; '))
        const { make, model } = query.data
        const url = make && model ? catalogPath(make, model) : '/stats?tab=ownership'
        return jsonResult({ url: absoluteUrl(siteUrl, url), data: await this.stats.ownership(query.data) })
      }
    )

    server.registerTool(
      'theft_stats',
      { ...TOOL_DESCRIPTIONS.theft_stats, inputSchema: theftStatsShape, annotations: readOnly },
      async args => {
        const query = theftQuerySchema.safeParse(args)
        if (!query.success) return errorResult(query.error.issues.map(i => i.message).join('; '))
        return jsonResult({
          url: absoluteUrl(siteUrl, catalogPath(query.data.make, query.data.model)),
          data: await this.wanted.theft(query.data)
        })
      }
    )

    server.registerTool(
      'auction_prices',
      { ...TOOL_DESCRIPTIONS.auction_prices, inputSchema: auctionPricesShape, annotations: readOnly },
      async args => {
        const query = auctionPricesQuerySchema.safeParse(args)
        if (!query.success) return errorResult(query.error.issues.map(i => i.message).join('; '))
        const { make, model } = query.data
        const url = make && model ? catalogPath(make, model) : '/auctions'
        return jsonResult({ url: absoluteUrl(siteUrl, url), data: await this.auctions.prices(query.data) })
      }
    )

    server.registerTool(
      'catalog_makes',
      { ...TOOL_DESCRIPTIONS.catalog_makes, inputSchema: {}, annotations: readOnly },
      async () =>
        jsonResult({ url: absoluteUrl(siteUrl, '/cars'), makes: withMakeUrls(await this.catalog.makes(), siteUrl) })
    )

    server.registerTool(
      'catalog_model',
      { ...TOOL_DESCRIPTIONS.catalog_model, inputSchema: catalogModelShape, annotations: readOnly },
      async ({ make, model }) => {
        if (!model) {
          const found = await this.catalog.make(make)
          return found ? jsonResult(withModelUrls(found, siteUrl)) : errorResult(`No catalog page for make "${make}"`)
        }
        const found = await this.catalog.get(make, model)
        if (!found) return errorResult(`No catalog page for "${make}/${model}"`)
        // EU OBFCM real-world fuel per registration year; a failed read just leaves it out.
        const realWorldFuel = await this.realWorld.years(make, model).catch(() => null)
        return jsonResult({
          ...found,
          ...(realWorldFuel?.rows.length ? { realWorldFuel: realWorldFuel.rows } : {}),
          url: absoluteUrl(siteUrl, catalogPath(make, model))
        })
      }
    )
    return server
  }

  private registryStats(topic: RegistryStatsTopic): Promise<unknown> {
    switch (topic) {
      case 'overview':
        return this.stats.get().then(trimOverview)
      case 'top':
        return this.stats.top()
      case 'brands':
        return this.stats.brands()
      case 'monthly':
        return this.stats.monthly()
      case 'ev':
        return this.stats.ev()
      case 'imports':
        return this.stats.imports()
      case 'origin':
        return this.stats.origin()
      case 'regions':
        return this.stats.regionBrands()
    }
  }

  /** One JSON-RPC request in, one answer out (`enableJsonResponse`), so it works behind Cloudflare and with several replicas. */
  async handle(request: Request, body: unknown): Promise<Response> {
    const server = this.buildServer()
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    })
    await server.connect(transport)
    try {
      return await transport.handleRequest(request, { parsedBody: body })
    } finally {
      await server.close()
    }
  }
}
