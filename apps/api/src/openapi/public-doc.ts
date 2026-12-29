import type { OpenAPIObject } from '@nestjs/swagger'
import { PARTNER_KEY_HEADER, PARTNER_KEY_TIER } from '@carplates/shared'

/**
 * Public, read-only endpoints advertised to agents via `/.well-known/ard.json`. Only data derived from the open
 * registry: no per-vehicle lookups (enumerable), no admin / auth / account routes, and nothing built on scraped
 * third-party sources (see docs/legal-and-monetization.md). Extend deliberately, one prefix at a time.
 */
export const PUBLIC_API_PATH_PREFIXES = [
  '/api/stats',
  '/api/wanted/stats',
  '/api/wanted/theft',
  '/api/auctions/stats',
  '/api/auctions/prices',
  '/api/auctions/lots',
  '/api/catalog',
  '/api/fuel/real-world',
  '/api/fi-stats'
] as const

const isPublicPath = (path: string): boolean =>
  PUBLIC_API_PATH_PREFIXES.some(prefix => path === prefix || path.startsWith(`${prefix}/`))

const PARTNER_KEY_SECURITY = 'partnerKey'

const PARTNER_KEY_NOTE =
  `No key is needed. An optional partner key in the \`${PARTNER_KEY_HEADER}\` header raises the limits to ` +
  `${PARTNER_KEY_TIER.medium.limit} requests a minute and ${PARTNER_KEY_TIER.long.limit} an hour per endpoint, ` +
  'here and on the MCP endpoint `/api/mcp`, within a daily quota per key (10 000 by default, resets at 00:00 UTC). ' +
  'Responses served from the CDN cache do not count. 401 `PARTNER_KEY_INVALID`: unknown or revoked key. ' +
  '429 `PARTNER_KEY_QUOTA_EXCEEDED`: quota spent (`Retry-After` in seconds). ' +
  'Create and manage keys, and see their usage, at https://carsua.app/partners (sign-in needed).'

const SCHEMA_REF = /^#\/components\/schemas\/(.+)$/

/** Every `#/components/schemas/<name>` reachable from `node`, following the referenced schemas too. */
const collectSchemaRefs = (node: unknown, schemas: Record<string, unknown>, found: Set<string>): void => {
  if (Array.isArray(node)) {
    for (const item of node) collectSchemaRefs(item, schemas, found)
    return
  }
  if (!node || typeof node !== 'object') return
  for (const [key, value] of Object.entries(node)) {
    if (key === '$ref' && typeof value === 'string') {
      const name = SCHEMA_REF.exec(value)?.[1]
      if (name && !found.has(name)) {
        found.add(name)
        collectSchemaRefs(schemas[name], schemas, found)
      }
    } else {
      collectSchemaRefs(value, schemas, found)
    }
  }
}

/** The generated document narrowed to {@link PUBLIC_API_PATH_PREFIXES}, with unreferenced schemas dropped. */
export function publicOpenApiDoc(doc: OpenAPIObject): OpenAPIObject {
  const paths = Object.fromEntries(Object.entries(doc.paths).filter(([path]) => isPublicPath(path)))
  const allSchemas = (doc.components?.schemas ?? {}) as Record<string, unknown>
  const used = new Set<string>()
  collectSchemaRefs(paths, allSchemas, used)
  const schemas = Object.fromEntries(Object.entries(allSchemas).filter(([name]) => used.has(name)))
  return {
    ...doc,
    info: { ...doc.info, description: [doc.info.description, PARTNER_KEY_NOTE].filter(Boolean).join('\n\n') },
    paths,
    components: {
      schemas: schemas as NonNullable<OpenAPIObject['components']>['schemas'],
      securitySchemes: { [PARTNER_KEY_SECURITY]: { type: 'apiKey', in: 'header', name: PARTNER_KEY_HEADER } }
    },
    // The empty requirement keeps the key optional.
    security: [{}, { [PARTNER_KEY_SECURITY]: [] }],
    tags: []
  }
}
