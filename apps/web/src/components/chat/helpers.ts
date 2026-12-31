import { CHAT_MAX_MESSAGE_CHARS, findPlateOrVin } from '@carplates/shared'
import type { ChatMessage, ChatRating, ChatRatingReason, TranscribeResponse } from '@carplates/shared'

import { sanitizeChatPrefill } from '@/lib/chat-prefill'

import type { ChatAction, ChatPhase, ChatState, ChatTurn, ChatUiError } from './types'

/** The history sent with a request (the server keeps 12 at most; fewer tokens for Gemini). */
export const CHAT_HISTORY_TURNS = 6
/** How long the input stays locked after a `rate` error (the per-IP window is about 30 s). */
export const CHAT_RATE_COOLDOWN_MS = 30_000

/** Turns kept per conversation for "continue later" (the same 12 the server accepts). */
export const CHAT_STORED_TURNS = 12
/** Conversations kept on this device; the oldest drops out. */
export const CHAT_STORED_CONVERSATIONS = 20

/** Drawer width (desktop): default is the old `max-w-md`, the user can drag it between the min and 70 % of the window. */
export const CHAT_WIDTH_DEFAULT = 448
export const CHAT_WIDTH_MIN = 320
export const CHAT_WIDTH_STEP = 24
export const CHAT_WIDTH_KEY = 'carplates.chat.width'

export function chatWidthMax(viewport: number): number {
  return Math.max(CHAT_WIDTH_MIN, Math.floor(viewport * 0.7))
}

export function clampChatWidth(width: number, viewport: number): number {
  return Math.min(chatWidthMax(viewport), Math.max(CHAT_WIDTH_MIN, Math.round(width)))
}

/** The `?q=` of a shared chat link as a draft: identifiers masked, capped to the message limit. Never sent automatically. */
export function prefillFromParam(q: string | null): string {
  return sanitizeChatPrefill(q)
}

/** Link that opens a new, empty chat on any page (`?chat=1`). */
export function chatShareUrl(origin: string): string {
  return `${origin}/?chat=1`
}

export const initialChatState: ChatState = { turns: [], phase: 'idle', error: null }

const emptyAssistant = (): ChatTurn => ({ role: 'assistant', text: '', tools: [], sources: [] })

export const isChatBusy = (phase: ChatPhase): boolean => phase === 'streaming' || phase === 'tool-running'

function patchLast(turns: ChatTurn[], patch: (turn: ChatTurn) => ChatTurn): ChatTurn[] {
  const last = turns[turns.length - 1]
  if (last?.role !== 'assistant') return turns
  return [...turns.slice(0, -1), patch(last)]
}

/**
 * The request body messages for `turns`: trailing assistant turns (the empty one being filled, or a stopped / failed one
 * on retry) are dropped so the last message is the user's, empty assistant turns are skipped, and only the last
 * `CHAT_HISTORY_TURNS` are sent, each capped to the server's limit.
 */
export function toRequestMessages(turns: readonly ChatTurn[]): ChatMessage[] {
  let end = turns.length
  while (end > 0 && turns[end - 1]?.role === 'assistant') end--
  return turns
    .slice(0, end)
    .filter(t => t.text.trim().length > 0)
    .slice(-CHAT_HISTORY_TURNS)
    .map(t => ({ role: t.role, content: t.text.trim().slice(0, CHAT_MAX_MESSAGE_CHARS) }))
}

/** HTTP status of a failed `POST /api/chat` (429 is checked with `isRateLimited` by the caller). */
export function errorForStatus(status: number): ChatUiError {
  return status === 403 ? 'region' : 'unavailable'
}

/** The answer `answerId` with the visitor's rating (a new thumb replaces the old one and its reason); other turns are the same objects. */
export function applyRating(
  turns: ChatTurn[],
  answerId: string,
  rating: ChatRating,
  reason?: ChatRatingReason
): ChatTurn[] {
  return turns.map(t => (t.answerId === answerId ? { ...t, rating, reason } : t))
}

/**
 * The chat state machine, pure so every transition is unit-tested without React. Server events only apply while an
 * answer is being produced (`streaming` / `tool-running`): late or out-of-order events after Stop, an error or `done` are ignored.
 */
export function reduceChat(state: ChatState, action: ChatAction): ChatState {
  if (action.type === 'send') {
    if (isChatBusy(state.phase)) return state
    const user: ChatTurn = { role: 'user', text: action.text, tools: [], sources: [] }
    return { turns: [...state.turns, user, emptyAssistant()], phase: 'streaming', error: null }
  }
  if (action.type === 'retry') {
    if (state.phase !== 'error' && state.phase !== 'cancelled') return state
    if (state.error === 'rate' || state.error === 'budget') return state
    const last = state.turns[state.turns.length - 1]
    if (last?.role !== 'assistant') return state
    return { turns: [...state.turns.slice(0, -1), emptyAssistant()], phase: 'streaming', error: null }
  }
  if (action.type === 'reset') return initialChatState
  // A thumb is allowed in any phase (a finished answer stays rateable while the next one streams).
  if (action.type === 'rate')
    return { ...state, turns: applyRating(state.turns, action.answerId, action.rating, action.reason) }
  if (action.type === 'load') return { turns: action.turns, phase: 'idle', error: null }
  if (action.type === 'cooldown_end') {
    return state.phase === 'error' && state.error === 'rate' ? { ...state, phase: 'idle', error: null } : state
  }
  if (!isChatBusy(state.phase)) return state

  switch (action.type) {
    case 'model': {
      const { kind, name, fallback } = action
      return {
        ...state,
        turns: patchLast(state.turns, t => ({
          ...t,
          model: { kind, name, fallback },
          asked: fallback ? t.model : undefined
        }))
      }
    }
    // No model wrote the text that follows: no chip, and nobody joined.
    case 'fixed_reply':
      return { ...state, turns: patchLast(state.turns, t => ({ ...t, model: undefined, asked: undefined })) }
    case 'abort':
      return { ...state, phase: 'cancelled' }
    case 'fail':
      return { ...state, phase: 'error', error: action.code }
    case 'error':
      return { ...state, phase: 'error', error: action.code }
    case 'done': {
      const { answerId, ms } = action
      return { ...state, phase: 'done', turns: patchLast(state.turns, t => ({ ...t, answerId, ms })) }
    }
    case 'token':
      return {
        ...state,
        phase: 'streaming',
        turns: patchLast(state.turns, t => ({ ...t, text: t.text + action.text }))
      }
    case 'tool_start':
      return {
        ...state,
        phase: 'tool-running',
        turns: patchLast(state.turns, t => ({ ...t, tools: [...t.tools, { name: action.name, status: 'running' }] }))
      }
    case 'tool_end': {
      const last = state.turns[state.turns.length - 1]
      if (!last?.tools.some(s => s.name === action.name && s.status === 'running')) return state
      let closed = false
      const turns = patchLast(state.turns, t => ({
        ...t,
        tools: t.tools.map(s => {
          if (closed || s.name !== action.name || s.status !== 'running') return s
          closed = true
          return { ...s, status: 'done' as const }
        })
      }))
      const stillRunning = turns[turns.length - 1]?.tools.some(s => s.status === 'running')
      return { ...state, turns, phase: stillRunning ? 'tool-running' : 'streaming' }
    }
    case 'sources':
      return { ...state, turns: patchLast(state.turns, t => ({ ...t, sources: action.sources })) }
    default:
      return state
  }
}

/** Server tool names with a translated label (`chat.tool.<name>`); anything else gets the generic one. */
const KNOWN_TOOLS = new Set([
  'lookup_plate',
  'plate_history',
  'decode_vin',
  'stats_top',
  'auction_top',
  'real_world_fuel'
])
export const toolLabelKey = (name: string): string => (KNOWN_TOOLS.has(name) ? `chat.tool.${name}` : 'chat.tool.other')

/** The assistant's "team": one persona answers a whole conversation (picked by `chatPersonaIndex`, names are `chat.persona.<id>`). `avatar` = a picture path once one is supplied, null = initial on a colour. */
export const CHAT_PERSONAS: readonly { id: number; avatar: string | null }[] = [
  { id: 0, avatar: '/chat/olena.webp' },
  { id: 1, avatar: '/chat/andrii.webp' },
  { id: 2, avatar: '/chat/maria.webp' },
  { id: 3, avatar: '/chat/taras.webp' }
]

/** Stable per conversation without storing anything: a hash of its first message (a kept chat shows the same person on restore). */
export function chatPersonaIndex(seed: string): number {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return h % CHAT_PERSONAS.length
}

/** The colleague who joins at a switch: the persona after the conversation's main one. */
export function chatHelperIndex(seed: string): number {
  return (chatPersonaIndex(seed) + 1) % CHAT_PERSONAS.length
}

/**
 * The draft plus what was dictated. `query` is the plate heard in the speech: it is added in brackets when the text does
 * not already hold it as written, so the question is kept and the plate lookup tool still gets the plate.
 */
export function dictatedMessage(draft: string, { text, query }: TranscribeResponse): string {
  const spoken = query && findPlateOrVin(text)?.value !== query ? `${text.trim()} (${query})` : text.trim()
  return [draft.trim(), spoken].filter(Boolean).join(' ')
}
