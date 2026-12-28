import type {
  ChatErrorCode,
  ChatEvent,
  ChatFallbackReason,
  ChatModelKind,
  ChatRating,
  ChatRatingReason,
  ChatSource
} from '@carplates/shared'

/** `region` = HTTP 403 from `POST /api/chat` (the stream's own errors are `ChatErrorCode`). */
export type ChatUiError = ChatErrorCode | 'region'

export type ChatPhase = 'idle' | 'streaming' | 'tool-running' | 'done' | 'error' | 'cancelled'

export type ToolStep = { name: string; status: 'running' | 'done' }

/** A model named by a `model` event; `fallback` = why it took the question over (a colleague joined). */
export type ChatTurnModel = { kind: ChatModelKind; name: string; fallback?: ChatFallbackReason }

export type ChatTurn = {
  role: 'user' | 'assistant'
  text: string
  tools: ToolStep[]
  sources: ChatSource[]
  /** Trace row id from the `done` event; the feedback target. Absent on user turns, old kept chats and when tracing is off. */
  answerId?: string
  /** From sending the question to the finished answer, as this device saw it. Absent on user turns, unfinished answers and old kept chats. */
  ms?: number
  /** The visitor's thumb on this answer (kept on this device so a reopened chat shows it). */
  rating?: ChatRating
  reason?: ChatRatingReason
  /** The model writing the answer. Absent on a fixed reply, user turns and old kept chats. */
  model?: ChatTurnModel
  /** The model the first assistant used before the switch; absent on a direct handover (they used none). */
  asked?: ChatTurnModel
}

export type ChatState = {
  turns: ChatTurn[]
  phase: ChatPhase
  error: ChatUiError | null
}

/** Server events plus the local ones. `cooldown_end` lifts the input lock after a `rate` error. */
export type ChatAction =
  | Exclude<ChatEvent, { type: 'done' }>
  | (Extract<ChatEvent, { type: 'done' }> & { ms?: number })
  | { type: 'send'; text: string }
  | { type: 'abort' }
  | { type: 'retry' }
  | { type: 'fail'; code: ChatUiError }
  | { type: 'cooldown_end' }
  | { type: 'rate'; answerId: string; rating: ChatRating; reason?: ChatRatingReason }
  | { type: 'reset' }
  | { type: 'load'; turns: ChatTurn[] }
