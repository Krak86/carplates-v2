import type { ChatErrorCode, ChatEvent, ChatRequest } from '@carplates/shared'

import type { ChatTrace } from './chat-trace.js'

/** Injection token for the model behind the chat (the fake one now, Gemini next). */
export const CHAT_PROVIDER = Symbol('CHAT_PROVIDER')

export type ChatProvider = {
  /** `false` = no question can reach Google; absent counts as true. */
  readonly usesGoogle?: boolean
  /** Name of our own model, when this provider may answer with it. */
  readonly localModel?: string
  /** Yields `token` / `tool_*` / `sources` events; the service adds `done` and maps errors. Must stop when `signal` aborts. Fills the model side of `trace` (chunks, tools, calls, tokens) when given. */
  stream(request: ChatRequest, signal: AbortSignal, trace?: ChatTrace): AsyncIterable<ChatEvent>
}

/** Thrown by a provider for upstream trouble; the stream turns it into an `error` event with this code. */
export class ChatUpstreamError extends Error {
  constructor(readonly code: ChatErrorCode) {
    super(`Chat upstream error: ${code}`)
    this.name = 'ChatUpstreamError'
  }
}
