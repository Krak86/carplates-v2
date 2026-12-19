// Drafts must never reach an anonymous visitor. Strapi 5 serves drafts to anyone who may `find` when the request says
// `?status=draft` (checked on 5.67.0 by scripts/api-check.mjs), so every public route carries this policy: a request
// asking for another status than `published` is refused (403), unless it comes with a content API token (builds, previews).
export const PUBLISHED_ONLY_POLICY = 'global::published-only'
export const PUBLISHED_ONLY_ROUTE = { policies: [PUBLISHED_ONLY_POLICY] }
export const CONTENT_API_TOKEN_STRATEGY = 'content-api-token'

export type PolicyRequest = {
  state?: { auth?: { strategy?: { name?: string } } }
  request: { query: Record<string, unknown> }
}

export const allowsRequest = (ctx: PolicyRequest): boolean => {
  if (ctx.state?.auth?.strategy?.name === CONTENT_API_TOKEN_STRATEGY) return true
  const status = ctx.request.query.status
  return status === undefined || status === 'published'
}
