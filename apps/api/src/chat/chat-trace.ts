import type { ChatErrorCode, ChatEvent, ChatFallbackReason, ChatFeedback, ChatModelKind } from '@carplates/shared'

export type ChatToolTrace = { name: string; ms: number; ok: boolean }

/** What one answer leaves behind: ids and counters only, never message text. The provider fills the model side, the service the timing. */
export type ChatTrace = {
  lang: 'ua' | 'ru' | 'en'
  chunkIds: string[]
  distances: number[]
  tools: ChatToolTrace[]
  geminiCalls: number
  tokensIn: number
  tokensOut: number
  errorCode: ChatErrorCode | null
  msFirstToken: number | null
  msDone: number | null
  /** Null with `model` when no model wrote the answer (a fixed reply) or none announced itself (the dev fake). */
  provider: ChatModelKind | null
  model: string | null
  fallbackReason: ChatFallbackReason | null
}

/** Who answered, read off the stream: the last `model` event wins, and a `fixed_reply` after it means nobody wrote the text. */
export function recordModel(trace: ChatTrace, event: ChatEvent): void {
  if (event.type === 'model') {
    trace.provider = event.kind
    trace.model = event.name
    trace.fallbackReason = event.fallback ?? null
  } else if (event.type === 'fixed_reply') {
    trace.provider = null
    trace.model = null
  }
}

export const newTrace = (lang: ChatTrace['lang']): ChatTrace => ({
  lang,
  chunkIds: [],
  distances: [],
  tools: [],
  geminiCalls: 0,
  tokensIn: 0,
  tokensOut: 0,
  errorCode: null,
  msFirstToken: null,
  msDone: null,
  provider: null,
  model: null,
  fallbackReason: null
})

/** What `ChatService` needs from the store (`ChatTraceService` in Nest, a stub in tests). */
export type ChatTraceSink = {
  save(id: string, trace: ChatTrace): Promise<void>
  /** False = no such answer. */
  feedback(id: string, body: ChatFeedback): Promise<boolean>
}
