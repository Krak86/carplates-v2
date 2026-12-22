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

// The one write route (data-story `create`, used by the Vue admin quick-create through apps/api). Strapi 5 publishes on create when the
// request says `?status=published`, so the route accepts only a content API token (never an anonymous visitor or a users-permissions
// user, whatever the public role holds) and only an explicit `status=draft`. A create WITHOUT `status` publishes too (the Strapi 5 REST
// default is `published`, found by scripts/api-check.mjs), so a missing status is refused as well.
export const DRAFT_CREATE_POLICY = 'global::draft-create-only'
export const DRAFT_CREATE_ROUTE = { policies: [DRAFT_CREATE_POLICY] }

export const allowsCreateRequest = (ctx: PolicyRequest): boolean => {
  if (ctx.state?.auth?.strategy?.name !== CONTENT_API_TOKEN_STRATEGY) return false
  return ctx.request.query.status === 'draft'
}
