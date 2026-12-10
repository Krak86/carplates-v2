import type { ChatErrorCode, ChatEvent, ChatRequest } from '@carplates/shared'

/** Injection token for the model behind the chat (the fake one now, Gemini next). */
export const CHAT_PROVIDER = Symbol('CHAT_PROVIDER')

export type ChatProvider = {
  /** Yields `token` / `tool_*` / `sources` events; the service adds `done` and maps errors. Must stop when `signal` aborts. */
  stream(request: ChatRequest, signal: AbortSignal): AsyncIterable<ChatEvent>
}

/** Thrown by a provider for upstream trouble; the stream turns it into an `error` event with this code. */
export class ChatUpstreamError extends Error {
  constructor(readonly code: ChatErrorCode) {
    super(`Chat upstream error: ${code}`)
    this.name = 'ChatUpstreamError'
  }
}
