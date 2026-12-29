/**
 * Strips plates, VINs and share tokens from API Sentry events (security wiki step 2). Plain module with no
 * instrumented imports, so `instrument.ts` can load it before everything else.
 */

/** Path rewrites, first match wins. A single-segment path with a digit is the SPA plate / VIN page (`/:query`). */
const PATH_TEMPLATES: [RegExp, string][] = [
  [/^\/api\/plate\/[^/?#]+/, '/api/plate/:plate'],
  [/^\/api\/vin\/[^/?#]+/, '/api/vin/:vin'],
  [/^\/api\/card\/[^/?#]+/, '/api/card/:plate'],
  [/^\/api\/ria-check\/[^/?#]+/, '/api/ria-check/:plate'],
  [/^\/api\/shares\/[^/?#]+/, '/api/shares/:id'],
  [/^\/og\/[^/?#]*\d[^/?#]*/, '/og/:file'],
  [/^\/[^/?#]*\d[^/?#]*(?=[/?#]|$)/, '/:query']
]

/** Rewrites the path of a URL or bare path to route templates and drops the query string and fragment. */
export function scrubApiUrl(url: string): string {
  const match = /^([a-z][a-z\d+.-]*:\/\/[^/?#]*)?([^?#]*)/i.exec(url)
  const origin = match?.[1] ?? ''
  let path = match?.[2] ?? ''
  for (const [pattern, template] of PATH_TEMPLATES) {
    if (pattern.test(path)) {
      path = path.replace(pattern, template)
      break
    }
  }
  return `${origin}${path}`
}

/** Credentials: a session cookie, a bearer token, a partner API key. */
const SECRET_HEADERS = ['cookie', 'authorization', 'x-api-key']
/** The same headers as span attributes (`http.request.header.x_api_key`, `...x-api-key`). */
const SECRET_SPAN_ATTRIBUTE = /^http\.request\.header\.(cookie|authorization|x[-_]api[-_]key)\b/i

const dropSecretAttributes = (data: Record<string, unknown> | undefined): void => {
  for (const name of Object.keys(data ?? {})) if (SECRET_SPAN_ATTRIBUTE.test(name)) delete data?.[name]
}

type SentryLike = {
  contexts?: { trace?: { data?: Record<string, unknown> } }
  spans?: { data?: Record<string, unknown> }[]
  request?: {
    url?: string
    data?: unknown
    query_string?: unknown
    cookies?: unknown
    headers?: Record<string, string>
  }
  transaction?: string
  breadcrumbs?: { data?: Record<string, unknown>; message?: string }[]
}

/** Sentry `beforeSend` / `beforeSendTransaction`: body, query string, credential headers and the path / Referer / transaction / breadcrumb URLs. */
export function scrubApiEvent<T extends SentryLike>(event: T): T {
  const request = event.request
  if (request) {
    delete request.data
    delete request.query_string
    delete request.cookies
    if (request.url) request.url = scrubApiUrl(request.url)
    const headers = request.headers
    if (headers) {
      for (const name of Object.keys(headers)) {
        const lower = name.toLowerCase()
        if (lower === 'referer' || lower === 'origin') headers[name] = scrubApiUrl(headers[name] ?? '')
        else if (SECRET_HEADERS.includes(lower)) delete headers[name]
      }
    }
  }
  dropSecretAttributes(event.contexts?.trace?.data)
  for (const span of event.spans ?? []) dropSecretAttributes(span.data)
  // Transaction names are `GET /path` (or a bare path).
  const named = /^([A-Z]+ )?(\/.*)$/.exec(event.transaction ?? '')
  if (named) event.transaction = `${named[1] ?? ''}${scrubApiUrl(named[2] ?? '')}`
  for (const crumb of event.breadcrumbs ?? []) {
    const data = crumb.data
    if (!data) continue
    for (const key of ['url', 'from', 'to']) {
      const value = data[key]
      if (typeof value === 'string') data[key] = scrubApiUrl(value)
    }
  }
  return event
}
