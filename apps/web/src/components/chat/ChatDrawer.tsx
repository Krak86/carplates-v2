import { CHAT_MAX_MESSAGE_CHARS } from '@carplates/shared'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import Modal from '@/components/ui/Modal'
import { announce } from '@/store/announcer-store'
import { useUiStore } from '@/store/ui-store'

import ChatMessage from './ChatMessage'
import { isChatBusy } from './helpers'
import { useChatActions } from './use-chat-actions'

const SUGGESTIONS = ['chat.suggest.faults', 'chat.suggest.vin', 'chat.suggest.recall'] as const

/**
 * The assistant as a side sheet on `ui/Modal` (native `<dialog>`: focus trap, Escape, inert page, focus back to the
 * launcher). The conversation lives in this component, so closing the drawer discards it and aborts a running answer.
 */
export default function ChatDrawer(): ReactNode {
  const { t } = useTranslation()
  const setChatOpen = useUiStore(s => s.setChatOpen)
  const { state, send, stop, retry } = useChatActions()
  const [draft, setDraft] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const { turns, phase, error } = state
  const busy = isChatBusy(phase)
  const locked = phase === 'error' && error === 'rate'
  const canRetry = (phase === 'error' && error === 'unavailable') || phase === 'cancelled'
  const lastIndex = turns.length - 1

  // Keep the newest text in view while it streams.
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [turns, phase])

  // Start / finish only: announcing every token would flood a screen reader.
  const announcedRef = useRef(phase)
  useEffect(() => {
    if (announcedRef.current === phase) return
    const wasBusy = isChatBusy(announcedRef.current)
    announcedRef.current = phase
    if (phase === 'streaming' && !wasBusy) announce(t('chat.live.started'))
    else if (phase === 'done') announce(t('chat.live.finished'))
  }, [phase, t])

  const submit = (text: string): void => {
    if (!text.trim() || busy || locked) return
    send(text)
    setDraft('')
  }

  const onSubmit = (e: FormEvent): void => {
    e.preventDefault()
    submit(draft)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit(draft)
    }
  }

  return (
    <Modal
      onClose={() => setChatOpen(false)}
      labelledBy="chat-title"
      motion="fade"
      className="items-stretch justify-end p-0 backdrop:bg-black/40"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl">
        <header className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-3">
          <h2 id="chat-title" className="text-base font-semibold">
            {t('chat.title')}
          </h2>
          <button
            type="button"
            data-modal-close
            aria-label={t('chat.close')}
            className="flex size-9 items-center justify-center rounded-lg hover:bg-[var(--color-bg)]"
          >
            <span aria-hidden>✕</span>
          </button>
        </header>

        <p className="border-b border-[var(--color-border)] px-4 py-2 text-xs text-[var(--color-muted)]">
          {t('chat.privacy')}
        </p>

        <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-3">
          {turns.length === 0 ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-[var(--color-muted)]">{t('chat.empty')}</p>
              <ul className="flex flex-wrap gap-2">
                {SUGGESTIONS.map(key => (
                  <li key={key}>
                    <button
                      type="button"
                      onClick={() => submit(t(key))}
                      className="rounded-full border border-[var(--color-border)] px-3 py-1.5 text-left text-xs hover:bg-[var(--color-bg)]"
                    >
                      {t(key)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <ul className="flex flex-col gap-3" aria-label={t('chat.history')}>
              {turns.map((turn, i) => (
                <ChatMessage
                  key={i}
                  turn={turn}
                  streaming={busy && i === lastIndex}
                  stopped={phase === 'cancelled' && i === lastIndex}
                />
              ))}
            </ul>
          )}

          {phase === 'error' && error && (
            <p role="alert" className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm">
              {t(`chat.error.${error}`)}
            </p>
          )}
          {canRetry && (
            <button
              type="button"
              onClick={retry}
              className="mt-3 rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-sm hover:bg-[var(--color-bg)]"
            >
              {t('chat.retry')}
            </button>
          )}
        </div>

        <form onSubmit={onSubmit} className="flex items-end gap-2 border-t border-[var(--color-border)] p-3">
          <label htmlFor="chat-input" className="sr-only">
            {t('chat.input.label')}
          </label>
          <textarea
            id="chat-input"
            data-autofocus
            rows={2}
            value={draft}
            maxLength={CHAT_MAX_MESSAGE_CHARS}
            disabled={locked}
            placeholder={t('chat.input.placeholder')}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            className="min-w-0 flex-1 resize-none rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm disabled:opacity-50"
          />
          {busy ? (
            <button
              type="button"
              onClick={stop}
              className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm hover:bg-[var(--color-bg)]"
            >
              {t('chat.stop')}
            </button>
          ) : (
            <button
              type="submit"
              disabled={locked || !draft.trim()}
              className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-fg)] disabled:opacity-50"
            >
              {t('chat.send')}
            </button>
          )}
        </form>
      </div>
    </Modal>
  )
}
