import { catalogPath } from '@carplates/shared'
import type { SemanticHit, SimilarModel } from '@carplates/shared'

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean }

/** `/cars/x/y` -> `https://carsua.app/cars/x/y`; every MCP answer links back to the site. */
export const absoluteUrl = (siteUrl: string, path: string): string => new URL(path, siteUrl).toString()

export const jsonResult = (value: unknown): ToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(value) }]
})

export const errorResult = (message: string): ToolResult => ({
  content: [{ type: 'text', text: message }],
  isError: true
})

/** Hits with an in-app route get an absolute link; a chunk without a page keeps `null`. */
export const withHitUrls = (hits: SemanticHit[], siteUrl: string): SemanticHit[] =>
  hits.map(hit => ({ ...hit, url: hit.url ? absoluteUrl(siteUrl, hit.url) : null }))

export const withCatalogUrls = (models: SimilarModel[], siteUrl: string): (SimilarModel & { url: string })[] =>
  models.map(m => ({ ...m, url: absoluteUrl(siteUrl, catalogPath(m.make, m.model)) }))
