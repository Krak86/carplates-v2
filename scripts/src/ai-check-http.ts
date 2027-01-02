// The few HTTP calls of `pnpm ai:check`: retries on a flaky upstream, every JSON answer through Zod. Any failure throws,
// and the caller turns it into "unknown" - never into "up to date".
import { createHash } from 'node:crypto'

import type { z } from 'zod'

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>

export type HttpOptions = {
  fetch?: Fetch
  /** Sent to api.github.com only: without it the anonymous limit (60 an hour) is often already used up. */
  githubToken?: string
  /** Sent to the Gemini API only. */
  geminiKey?: string
  attempts?: number
  sleep?: (ms: number) => Promise<void>
}

const RETRY_STATUS = new Set([408, 429, 500, 502, 503, 504])
const TIMEOUT_MS = 60_000

export type Http = ReturnType<typeof createHttp>

export function createHttp(options: HttpOptions = {}) {
  const {
    fetch: doFetch = fetch,
    attempts = 4,
    sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
  } = options

  function headersFor(url: string, extra?: Record<string, string>): Record<string, string> {
    const { host } = new URL(url)
    const headers: Record<string, string> = { 'User-Agent': 'carsua-ai-check', ...extra }
    if (host === 'api.github.com' && options.githubToken) headers['Authorization'] = `Bearer ${options.githubToken}`
    if (host === 'generativelanguage.googleapis.com' && options.geminiKey) headers['x-goog-api-key'] = options.geminiKey
    return headers
  }

  async function request(
    url: string,
    init: RequestInit & { headers?: Record<string, string> } = {}
  ): Promise<Response> {
    let failure = ''
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        const response = await doFetch(url, {
          ...init,
          headers: headersFor(url, init.headers),
          signal: AbortSignal.timeout(TIMEOUT_MS)
        })
        if (response.ok) return response
        const limited = response.headers.get('x-ratelimit-remaining') === '0'
        failure = limited ? `rate limited (HTTP ${response.status})` : `HTTP ${response.status}`
        if (limited || !RETRY_STATUS.has(response.status)) break
      } catch (err) {
        failure = err instanceof Error ? err.message : String(err)
      }
      if (attempt < attempts) await sleep(1000 * 2 ** (attempt - 1))
    }
    throw new Error(`${failure} from ${new URL(url).host}`)
  }

  return {
    hasGeminiKey: !!options.geminiKey,
    request,
    async json<T>(url: string, schema: z.ZodType<T>): Promise<T> {
      return schema.parse(await (await request(url)).json())
    },
    /** A paged JSON list that names the next page in its `Link` header (Hugging Face trees). */
    async pages<T>(url: string, schema: z.ZodType<T[]>): Promise<T[]> {
      const all: T[] = []
      for (let next: string | undefined = url; next;) {
        const response: Response = await request(next)
        all.push(...schema.parse(await response.json()))
        next = /<([^>]+)>;\s*rel="next"/.exec(response.headers.get('link') ?? '')?.[1]
      }
      return all
    },
    async text(url: string): Promise<string> {
      return (await request(url)).text()
    },
    /** sha256 of a file that no API gives a hash for. */
    async hash(url: string): Promise<string> {
      const bytes = await (await request(url)).arrayBuffer()
      return createHash('sha256').update(new Uint8Array(bytes)).digest('hex')
    }
  }
}
