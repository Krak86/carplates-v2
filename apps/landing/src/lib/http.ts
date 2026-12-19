export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>

export type FetchJsonOptions = {
  headers?: Record<string, string>
  fetchImpl?: FetchLike
  /** Attempts in total (first try included). */
  attempts?: number
  /** Base back-off in ms, doubled per attempt; a `Retry-After` header wins. */
  backoffMs?: number
  timeoutMs?: number
  sleep?: (ms: number) => Promise<void>
}

const sleepReal = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

/** A 404 is an answer ("no such make"); everything else not ok after the retries is an error that fails the build. */
export class HttpStatusError extends Error {
  constructor(
    readonly status: number,
    readonly url: string
  ) {
    super(`GET ${url} answered ${status}`)
    this.name = 'HttpStatusError'
  }
}

function retryDelay(response: Response | undefined, attempt: number, backoffMs: number): number {
  const retryAfter = Number(response?.headers.get('retry-after'))
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(retryAfter, 30) * 1000
  return backoffMs * 2 ** attempt
}

/** GET a JSON document; retries 429, 5xx and network errors. Returns the parsed (still untyped) body: callers validate it with Zod. */
export async function fetchJson(url: string, options: FetchJsonOptions = {}): Promise<unknown> {
  const {
    headers = {},
    fetchImpl = fetch,
    attempts = 4,
    backoffMs = 1000,
    timeoutMs = 20_000,
    sleep = sleepReal
  } = options
  let lastError: unknown
  for (let attempt = 0; attempt < attempts; attempt++) {
    let response: Response | undefined
    try {
      response = await fetchImpl(url, {
        headers: { accept: 'application/json', 'user-agent': 'carsua-landing-build', ...headers },
        signal: AbortSignal.timeout(timeoutMs)
      })
      if (response.ok) return await response.json()
      lastError = new HttpStatusError(response.status, url)
      if (response.status !== 429 && response.status < 500) throw lastError
    } catch (error) {
      if (error instanceof HttpStatusError && error.status !== 429 && error.status < 500) throw error
      lastError = error
    }
    if (attempt < attempts - 1) await sleep(retryDelay(response, attempt, backoffMs))
  }
  throw lastError instanceof Error ? lastError : new Error(`GET ${url} failed`)
}
