import { chatEventSchema } from '@carplates/shared'
import type { ChatRating, ChatRatingReason } from '@carplates/shared'
import { createParser } from 'eventsource-parser'
import { useEffect, useReducer, useRef } from 'react'

import { ApiError, chatUrl, isRateLimited, sendChatFeedback } from '@/lib/api'
import { useUiStore } from '@/store/ui-store'

import {
  CHAT_RATE_COOLDOWN_MS,
  errorForStatus,
  initialChatState,
  isChatBusy,
  reduceChat,
  toRequestMessages
} from './helpers'
import type { ChatState, ChatTurn, ChatUiError } from './types'

type Result = {
  state: ChatState
  send: (text: string) => void
  stop: () => void
  /** Aborts a running answer and empties the conversation. */
  reset: () => void
  /** Aborts a running answer and shows another (kept) conversation. */
  load: (turns: ChatTurn[]) => void
  retry: () => void
  /** A thumb on a finished answer (shown at once, sent best effort). `reason` only after a thumbs-down. */
  rate: (answerId: string, rating: ChatRating, reason?: ChatRatingReason) => void
  /** A source link of that answer was clicked (once per answer and session). */
  cite: (answerId: string) => void
}

/**
 * The chat conversation: a local reducer over the SSE events of `POST /api/chat` (`fetch` + `eventsource-parser`, every
 * frame validated with the shared `chatEventSchema`). One `AbortController` is the Stop button and also fires on unmount,
 * which closes the stream and so aborts the provider call on the server. Persistence is the drawer's call (`chat-storage.ts`);
 * `initialTurns` is the conversation shown first (the newest kept one).
 */
export function useChatActions(initialTurns: ChatTurn[]): Result {
  const lang = useUiStore(s => s.lang)
  const [state, dispatch] = useReducer(reduceChat, initialChatState, init => ({ ...init, turns: initialTurns }))
  const controllerRef = useRef<AbortController | null>(null)
  const cooldownRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const turnsRef = useRef(state.turns)

  useEffect(() => {
    turnsRef.current = state.turns
  }, [state.turns])

  useEffect(
    () => () => {
      controllerRef.current?.abort()
      if (cooldownRef.current) clearTimeout(cooldownRef.current)
    },
    []
  )

  const fail = (code: ChatUiError): void => {
    dispatch({ type: 'fail', code })
    if (code === 'rate') {
      if (cooldownRef.current) clearTimeout(cooldownRef.current)
      cooldownRef.current = setTimeout(() => dispatch({ type: 'cooldown_end' }), CHAT_RATE_COOLDOWN_MS)
    }
  }

  const stream = async (messages: ReturnType<typeof toRequestMessages>): Promise<void> => {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    let finished = false
    const started = performance.now()
    const parser = createParser({
      onEvent(message) {
        let json: unknown
        try {
          json = JSON.parse(message.data)
        } catch {
          return
        }
        const parsed = chatEventSchema.safeParse(json)
        if (!parsed.success) return
        if (parsed.data.type === 'done' || parsed.data.type === 'error') finished = true
        if (parsed.data.type === 'error' && parsed.data.code === 'rate') fail('rate')
        else if (parsed.data.type === 'done') dispatch({ ...parsed.data, ms: Math.round(performance.now() - started) })
        else dispatch(parsed.data)
      }
    })
    try {
      const res = await fetch(chatUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
        body: JSON.stringify({ messages, lang }),
        signal: controller.signal
      })
      if (!res.ok || !res.body) {
        fail(isRateLimited(new ApiError(res.status, res.statusText)) ? 'rate' : errorForStatus(res.status))
        return
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        parser.feed(value)
      }
      // A stream that ends without `done` / `error` was cut (a proxy, the network): say so instead of hanging.
      if (!finished) dispatch({ type: 'fail', code: 'unavailable' })
    } catch {
      if (!controller.signal.aborted) dispatch({ type: 'fail', code: 'unavailable' })
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null
    }
  }

  const send = (text: string): void => {
    const trimmed = text.trim()
    if (!trimmed || isChatBusy(state.phase) || (state.phase === 'error' && state.error === 'rate')) return
    const turns = [...turnsRef.current, { role: 'user' as const, text: trimmed, tools: [], sources: [] }]
    dispatch({ type: 'send', text: trimmed })
    void stream(toRequestMessages(turns))
  }

  const stop = (): void => {
    controllerRef.current?.abort()
    dispatch({ type: 'abort' })
  }

  const retry = (): void => {
    if (state.phase !== 'error' && state.phase !== 'cancelled') return
    if (state.error === 'rate' || state.error === 'budget') return
    dispatch({ type: 'retry' })
    void stream(toRequestMessages(turnsRef.current))
  }

  const reset = (): void => {
    controllerRef.current?.abort()
    dispatch({ type: 'reset' })
  }

  const load = (turns: ChatTurn[]): void => {
    controllerRef.current?.abort()
    dispatch({ type: 'load', turns })
  }

  const rate = (answerId: string, rating: ChatRating, reason?: ChatRatingReason): void => {
    dispatch({ type: 'rate', answerId, rating, reason })
    void sendChatFeedback(answerId, reason ? { rating, reason } : { rating })
  }

  const citedRef = useRef(new Set<string>())
  const cite = (answerId: string): void => {
    if (citedRef.current.has(answerId)) return
    citedRef.current.add(answerId)
    void sendChatFeedback(answerId, { cited_click: true })
  }

  return { state, send, stop, reset, load, retry, rate, cite }
}
