import { CHAT_MAX_MESSAGE_CHARS } from '@carplates/shared'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, KeyboardEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import Modal from '@/components/ui/Modal'
import { announce } from '@/store/announcer-store'
import { useUiStore } from '@/store/ui-store'

import ChatCloseDialog from './ChatCloseDialog'
import ChatMessage from './ChatMessage'
import { clearChatTurns, saveChatTurns } from './chat-storage'
import { chatShareUrl, isChatBusy, prefillFromParam } from './helpers'
import { useChatActions } from './use-chat-actions'
import { useChatResize } from './use-chat-resize'

const SUGGESTIONS = ['chat.suggest.faults', 'chat.suggest.vin', 'chat.suggest.recall'] as const

/**
 * The assistant as a side sheet on `ui/Modal` (native `<dialog>`: focus trap, Escape, inert page, focus back to the
 * launcher). The conversation lives in this component, so closing the drawer discards it and aborts a running answer.
 */
export default function ChatDrawer(): ReactNode {
  const { t } = useTranslation()
  const setChatOpen = useUiStore(s => s.setChatOpen)
  const [params, setParams] = useSearchParams()
  const { width, max, reset: resetWidth, handleProps } = useChatResize()
  const { state, send, stop, reset, retry } = useChatActions()
  const [confirmClose, setConfirmClose] = useState(false)
  const [draft, setDraft] = useState(() => prefillFromParam(params.get('q')) || useUiStore.getState().chatPrefill)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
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

  // Grow the input with its text (typing, paste, a prefill); CSS `max-h` caps it and the rest scrolls.
  // Width is a dependency because narrowing the sheet re-wraps the text.
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [draft, width])

  // Start / finish only: announcing every token would flood a screen reader.
  const announcedRef = useRef(phase)
  useEffect(() => {
    if (announcedRef.current === phase) return
    const wasBusy = isChatBusy(announcedRef.current)
    announcedRef.current = phase
    if (phase === 'streaming' && !wasBusy) announce(t('chat.live.started'))
    else if (phase === 'done') announce(t('chat.live.finished'))
  }, [phase, t])

  // With a conversation in it, closing asks first (keep it for later / discard / stay).
  const beforeClose = (): boolean => {
    if (turns.length === 0) return true
    setConfirmClose(true)
    return false
  }
  const keepAndClose = (): void => {
    stop()
    saveChatTurns(turns)
    close()
  }
  // A page link was clicked: keep the chat (it is restored on the next open) and close, the link itself navigates
  // (so no `?chat` cleanup here, it would race with that navigation).
  const keepAndLeave = (): void => {
    stop()
    saveChatTurns(turns)
    setChatOpen(false)
  }
  const discardAndClose = (): void => {
    reset()
    clearChatTurns()
    close()
  }

  // "New chat": drop the conversation (and the kept copy) and stay in the drawer.
  const discardAndStay = (): void => {
    reset()
    clearChatTurns()
    setDraft('')
  }

  // Closing also drops `?chat=1&q=` (a shared link), else the drawer would open again.
  const close = (): void => {
    setChatOpen(false)
    if (params.has('chat') || params.has('q')) {
      const next = new URLSearchParams(params)
      next.delete('chat')
      next.delete('q')
      setParams(next, { replace: true })
    }
  }

  const share = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(chatShareUrl(window.location.origin))
      announce(t('chat.share.copied'))
    } catch {
      announce(t('chat.share.failed'))
    }
  }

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
    <>
      <Modal
        onClose={close}
        beforeClose={beforeClose}
        labelledBy="chat-title"
        motion="fade"
        className="items-stretch justify-end p-0 backdrop:bg-black/40"
      >
        <div
          style={{ '--chat-w': `${width}px` } as CSSProperties}
          className="relative flex h-full w-full flex-col border-l border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl sm:w-[var(--chat-w)]"
        >
          {/* Drag (or arrow keys) to resize; desktop only, the sheet is full width on a phone. */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={t('chat.resize')}
            aria-valuenow={width}
            aria-valuemin={320}
            aria-valuemax={max}
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a focusable separator is the WAI-ARIA window splitter pattern
            tabIndex={0}
            onDoubleClick={resetWidth}
            {...handleProps}
            className="absolute inset-y-0 -left-1 hidden w-2 cursor-col-resize touch-none hover:bg-[var(--color-primary)]/40 focus-visible:bg-[var(--color-primary)]/60 sm:block"
          />
          <header className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-3">
            <h2 id="chat-title" className="text-base font-semibold">
              {t('chat.title')}
            </h2>
            <div className="flex items-center gap-1">
              {turns.length > 0 && (
                <button
                  type="button"
                  onClick={discardAndStay}
                  aria-label={t('chat.new')}
                  title={t('chat.new')}
                  className="flex size-9 items-center justify-center rounded-lg hover:bg-[var(--color-bg)]"
                >
                  <span aria-hidden>✎</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void share()}
                aria-label={t('chat.share')}
                title={t('chat.share')}
                className="flex size-9 items-center justify-center rounded-lg hover:bg-[var(--color-bg)]"
              >
                <span aria-hidden>🔗</span>
              </button>
              <button
                type="button"
                data-modal-close
                aria-label={t('chat.close')}
                className="flex size-9 items-center justify-center rounded-lg hover:bg-[var(--color-bg)]"
              >
                <span aria-hidden>✕</span>
              </button>
            </div>
          </header>

          <p className="border-b border-[var(--color-border)] px-4 py-2 text-xs text-[var(--color-muted)]">
            {t('chat.privacy')}
          </p>

          <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-3">
            {turns.length === 0 ? (
              <div className="flex flex-col gap-3">
                <p className="text-sm text-[var(--color-muted)]">{t('chat.empty')}</p>
                <p className="-mb-1 text-xs text-[var(--color-muted)]">{t('chat.suggest.label')}</p>
                <ul className="flex flex-wrap gap-2">
                  {SUGGESTIONS.map(key => (
                    <li key={key}>
                      <button
                        type="button"
                        onClick={() => submit(t(key))}
                        className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[var(--color-border)] px-3 py-1.5 text-left text-xs hover:bg-[var(--color-bg)]"
                      >
                        <span aria-hidden>💬</span>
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
                    onNavigate={keepAndLeave}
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
              ref={inputRef}
              data-autofocus
              rows={2}
              value={draft}
              maxLength={CHAT_MAX_MESSAGE_CHARS}
              disabled={locked}
              placeholder={t('chat.input.placeholder')}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              className="max-h-48 min-w-0 flex-1 resize-none rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm disabled:opacity-50"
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
      {confirmClose && (
        <ChatCloseDialog onKeep={keepAndClose} onDiscard={discardAndClose} onStay={() => setConfirmClose(false)} />
      )}
    </>
  )
}
