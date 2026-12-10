import type { ChatEvent } from '@carplates/shared'

/** Idle time after which a comment line keeps Cloudflare / proxies from closing a quiet stream (a tool call can take seconds). */
export const SSE_PING_MS = 15_000

export const sseEncode = (event: ChatEvent): string => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`

const PING = ': ping\n\n'
const TIMEOUT = Symbol('timeout')

/**
 * Turns events into SSE text for `Readable.from`. The `finally` is the disconnect hook: when the client goes away
 * Fastify destroys the Readable, which calls `return()` on this generator, so `abort` cancels the upstream call
 * without touching the raw request (its `close` event fires after the body is read, not on disconnect).
 */
export async function* sseStream(
  events: AsyncIterable<ChatEvent>,
  abort: () => void,
  pingMs: number = SSE_PING_MS
): AsyncGenerator<string> {
  const it = events[Symbol.asyncIterator]()
  let next: Promise<IteratorResult<ChatEvent>> = it.next()
  try {
    for (;;) {
      let timer: NodeJS.Timeout | undefined
      const tick = new Promise<typeof TIMEOUT>(resolve => {
        timer = setTimeout(() => resolve(TIMEOUT), pingMs)
      })
      const r = await Promise.race([next, tick]).finally(() => clearTimeout(timer))
      if (r === TIMEOUT) {
        yield PING
        continue
      }
      if (r.done) return
      yield sseEncode(r.value)
      next = it.next()
    }
  } finally {
    abort()
    // Not awaited: an async generator queues return() behind a pending next().
    void it.return?.(undefined).catch(() => undefined)
  }
}
