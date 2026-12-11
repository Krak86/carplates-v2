import type { ChatErrorCode, ChatEvent, ChatSource } from '@carplates/shared'

/** `region` = HTTP 403 from `POST /api/chat` (the stream's own errors are `ChatErrorCode`). */
export type ChatUiError = ChatErrorCode | 'region'

export type ChatPhase = 'idle' | 'streaming' | 'tool-running' | 'done' | 'error' | 'cancelled'

export type ToolStep = { name: string; status: 'running' | 'done' }

export type ChatTurn = {
  role: 'user' | 'assistant'
  text: string
  tools: ToolStep[]
  sources: ChatSource[]
}

export type ChatState = {
  turns: ChatTurn[]
  phase: ChatPhase
  error: ChatUiError | null
}

/** Server events plus the local ones. `cooldown_end` lifts the input lock after a `rate` error. */
export type ChatAction =
  | ChatEvent
  | { type: 'send'; text: string }
  | { type: 'abort' }
  | { type: 'retry' }
  | { type: 'fail'; code: ChatUiError }
  | { type: 'cooldown_end' }
  | { type: 'reset' }
  | { type: 'load'; turns: ChatTurn[] }
