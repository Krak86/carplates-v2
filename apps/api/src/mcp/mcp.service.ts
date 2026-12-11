import { Inject, Injectable } from '@nestjs/common'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { similarModelsQuerySchema, semanticSearchQuerySchema } from '@carplates/shared'

import { loadEnv } from '../env.js'
import { SemanticSearchService } from '../semantic-search/semantic-search.service.js'
import { SimilarModelsService } from '../semantic-search/similar-models.service.js'
import { errorResult, jsonResult, withCatalogUrls, withHitUrls } from './helpers.js'
import { searchKnowledgeShape, similarModelsShape, TOOL_DESCRIPTIONS } from './tools.js'

@Injectable()
export class McpService {
  constructor(
    @Inject(SemanticSearchService) private readonly semantic: SemanticSearchService,
    @Inject(SimilarModelsService) private readonly similarModels: SimilarModelsService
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
    return server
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
