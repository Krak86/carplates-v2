import { chatEventSchema } from '@carplates/shared'
import { createParser } from 'eventsource-parser'
import { useEffect, useReducer, useRef } from 'react'

import { ApiError, chatUrl, isRateLimited } from '@/lib/api'
import { useUiStore } from '@/store/ui-store'

import { loadChatTurns } from './chat-storage'
import {
  CHAT_RATE_COOLDOWN_MS,
  errorForStatus,
  initialChatState,
  isChatBusy,
  reduceChat,
  toRequestMessages
} from './helpers'
import type { ChatState, ChatUiError } from './types'

type Result = {
  state: ChatState
  send: (text: string) => void
  stop: () => void
  /** Aborts a running answer and empties the conversation. */
  reset: () => void
  retry: () => void
}

/**
 * The chat conversation: a local reducer over the SSE events of `POST /api/chat` (`fetch` + `eventsource-parser`, every
 * frame validated with the shared `chatEventSchema`). One `AbortController` is the Stop button and also fires on unmount,
 * which closes the stream and so aborts the provider call on the server. Persistence is the drawer's call (`chat-storage.ts`, only when the visitor chooses to keep it).
 */
export function useChatActions(): Result {
  const lang = useUiStore(s => s.lang)
  const [state, dispatch] = useReducer(reduceChat, initialChatState, init => ({ ...init, turns: loadChatTurns() }))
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

  return { state, send, stop, reset, retry }
}
