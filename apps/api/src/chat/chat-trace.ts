import type { ChatErrorCode, ChatFeedback } from '@carplates/shared'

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
  msDone: null
})

/** What `ChatService` needs from the store (`ChatTraceService` in Nest, a stub in tests). */
export type ChatTraceSink = {
  save(id: string, trace: ChatTrace): Promise<void>
  /** False = no such answer. */
  feedback(id: string, body: ChatFeedback): Promise<boolean>
}
