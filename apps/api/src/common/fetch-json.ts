import type { z } from 'zod'

export type FetchJsonFailure = 'network' | 'timeout' | 'status' | 'too-large' | 'invalid-json' | 'schema'

/**
 * Why an upstream JSON call failed. `status` is the HTTP status whenever an answer arrived (always for `kind: 'status'`, also for
 * `too-large` / `invalid-json` / `schema`) so a caller can map a 429 or a 204 itself; `headers` comes with `kind: 'status'` only
 * (`Retry-After`).
 */
export class FetchJsonError extends Error {
  constructor(
    readonly kind: FetchJsonFailure,
    message: string,
    readonly status?: number,
    readonly headers?: Headers
  ) {
    super(message)
    this.name = 'FetchJsonError'
  }
}

export type FetchJsonOptions = {
  /** Covers the connection and the whole body read. */
  timeoutMs: number
  /** Hard cap on the response body, checked against `Content-Length` and again while streaming. */
  maxBytes: number
  init?: Omit<RequestInit, 'signal'>
  /**
   * Skip the public-https SSRF guard, for targets the operator configured in env (the ALPR sidecar, Loki). Never set it for a
   * URL that contains user input; the timeout, byte cap and Zod parse still apply, and the URL must still be plain http(s).
   */
  allowInternal?: boolean
  /** Non-2xx statuses whose body is still the answer (NHTSA sends "no match" as a 400 with an empty list): parsed, not thrown. */
  acceptStatus?: readonly number[]
}

/** Default caps for small JSON APIs (ratings, decodes, search hits). */
export const DEFAULT_JSON_MAX_BYTES = 2 * 1024 * 1024

const readCapped = async (res: Response, maxBytes: number): Promise<string> => {
  const { status } = res
  const declared = Number(res.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > maxBytes) {
    await res.body?.cancel().catch(() => undefined)
    throw new FetchJsonError('too-large', `response of ${declared} bytes exceeds ${maxBytes}`, status)
  }
  if (!res.body) {
    const text = await res.text()
    if (Buffer.byteLength(text) > maxBytes) {
      throw new FetchJsonError('too-large', `response exceeds ${maxBytes} bytes`, status)
    }
    return text
  }
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined)
      throw new FetchJsonError('too-large', `response exceeds ${maxBytes} bytes`, status)
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks).toString('utf8')
}

const isTimeout = (err: unknown): boolean =>
  err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')

const PRIVATE_HOST_PREFIXES = ['127.', '10.', '192.168.', '169.254.', '0.', '[::', '[fc', '[fd', '[fe80']
const PRIVATE_HOST_SUFFIXES = ['.local', '.internal', '.localhost']

const isPrivateHost = (hostname: string): boolean => {
  const host = hostname.toLowerCase()
  if (host === 'localhost' || PRIVATE_HOST_PREFIXES.some(p => host.startsWith(p))) return true
  if (PRIVATE_HOST_SUFFIXES.some(s => host.endsWith(s))) return true
  const second = /^172\.(\d+)\./.exec(host)?.[1]
  return second !== undefined && Number(second) >= 16 && Number(second) <= 31
}

/**
 * SSRF guard: the target must be a plain https URL without credentials that points at a public host name or address.
 * Callers build URLs from configured bases plus encoded path pieces; this keeps a bad base or a smuggled value from
 * reaching loopback, link-local or private networks. Returns a URL rebuilt from the parsed parts.
 */
const assertSafeTarget = (url: string | URL): URL => {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new FetchJsonError('network', 'invalid upstream URL')
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || isPrivateHost(parsed.hostname)) {
    throw new FetchJsonError('network', 'upstream URL is not allowed')
  }
  return new URL(`${parsed.origin}${parsed.pathname}${parsed.search}`)
}

/** Parse-only check for `allowInternal`: any host is fine (compose service names, loopback), but only http(s). */
const assertConfiguredTarget = (url: string | URL): URL => {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new FetchJsonError('network', 'invalid upstream URL')
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new FetchJsonError('network', 'upstream URL is not allowed')
  }
  return parsed
}

/**
 * The one way the api reads JSON from an upstream: a timeout over the whole exchange, a byte cap on the body and a Zod
 * parse of the result (`as` casts of foreign data are what this replaces). Never returns unvalidated data; throws
 * `FetchJsonError` whose message carries no response content, so callers log it and answer with a fixed string.
 */
export async function fetchJson<S extends z.ZodType>(
  url: string | URL,
  schema: S,
  { timeoutMs, maxBytes, init, allowInternal, acceptStatus }: FetchJsonOptions
): Promise<z.infer<S>> {
  const target = allowInternal ? assertConfiguredTarget(url) : assertSafeTarget(url)
  let text: string
  let status: number | undefined
  try {
    const res = await fetch(target, { ...init, signal: AbortSignal.timeout(timeoutMs) })
    status = res.status
    if (!res.ok && !acceptStatus?.includes(res.status)) {
      await res.body?.cancel().catch(() => undefined)
      throw new FetchJsonError('status', `status ${res.status}`, res.status, res.headers)
    }
    text = await readCapped(res, maxBytes)
  } catch (err) {
    if (err instanceof FetchJsonError) throw err
    if (isTimeout(err)) throw new FetchJsonError('timeout', `no answer within ${timeoutMs} ms`)
    throw new FetchJsonError('network', err instanceof Error ? err.message : String(err))
  }

  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    throw new FetchJsonError('invalid-json', 'response is not JSON', status)
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw new FetchJsonError('schema', 'response does not match the expected shape', status)
  return parsed.data
}
