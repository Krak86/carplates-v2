import { z } from 'zod'
import { LOCAL_CHAT_PARAMS } from '@carplates/ai'
import type { buildLocalChatMessages } from '@carplates/ai'

import { ChatUpstreamError } from './chat-provider.js'

export type LocalLlmRequest = { messages: ReturnType<typeof buildLocalChatMessages>; signal: AbortSignal }

/** The only thing the local provider needs from the model server, so tests can replace it. Yields the answer's text, piece by piece. */
export type LocalLlmPort = { stream(request: LocalLlmRequest): AsyncIterable<string> }

export type LocalLlmOptions = { fetch?: typeof fetch }

/** Hard stop for a stuck server; the much shorter wait for the first word is the caller's (through `signal`). */
const MAX_STREAM_MS = 180_000
/** A normal event is a few hundred bytes. */
const MAX_LINE_CHARS = 65_536

// The first chunk has `content: null`; thinking would arrive as `reasoning_content`, which is never shown.
const chunkSchema = z.object({
  choices: z.array(z.object({ delta: z.object({ content: z.string().nullish() }).nullish() }))
})

/** The `data:` values of a server-sent event stream. */
async function* sseData(body: AsyncIterable<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const bytes of body) {
    const lines = (buffer + decoder.decode(bytes, { stream: true })).split('\n')
    buffer = lines.pop() ?? ''
    if (buffer.length > MAX_LINE_CHARS) throw new Error('line too long')
    for (const line of lines) if (line.startsWith('data:')) yield line.slice(5).trim()
  }
}

/**
 * OpenAI-style streaming chat of llama-server (LM Studio in dev). `baseUrl` is the server's root, without `/v1`.
 * Every failure is `unavailable`, including a stream that ends before `[DONE]`; an abort by the caller ends quietly.
 * Leaving the loop early closes the connection, which stops the generation.
 */
export function createLocalLlmPort(baseUrl: string, options: LocalLlmOptions = {}): LocalLlmPort {
  const url = `${baseUrl.replace(/\/+$/, '')}/v1/chat/completions`
  return {
    async *stream({ messages, signal }): AsyncGenerator<string> {
      try {
        const response = await (options.fetch ?? fetch)(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...LOCAL_CHAT_PARAMS,
            messages,
            stream: true
          }),
          redirect: 'error',
          signal: AbortSignal.any([signal, AbortSignal.timeout(MAX_STREAM_MS)])
        })
        if (!response.ok || !response.body) {
          await response.body?.cancel()
          throw new ChatUpstreamError('unavailable')
        }
        for await (const data of sseData(response.body)) {
          if (signal.aborted) return
          if (data === '[DONE]') return
          const text = chunkSchema.parse(JSON.parse(data)).choices[0]?.delta?.content
          if (text) yield text
        }
        throw new ChatUpstreamError('unavailable')
      } catch {
        if (signal.aborted) return
        throw new ChatUpstreamError('unavailable')
      }
    }
  }
}
