import { CHAT_MAX_MESSAGE_CHARS, detectPersonalData, personalDataKinds, redactPersonalData } from '@carplates/shared'
import type { ChatRating, ChatRatingReason, PersonalDataKind, TranscribeResponse } from '@carplates/shared'
import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, KeyboardEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { useSession } from '@/components/auth/use-session'
import Modal from '@/components/ui/Modal'
import { useSpeechActions } from '@/hooks/use-speech-actions'
import { chatStatusQuery } from '@/lib/queries'
import { announce } from '@/store/announcer-store'
import { useUiStore } from '@/store/ui-store'

import ChatDeleteDialog from './ChatDeleteDialog'
import ChatHistory from './ChatHistory'
import ChatMessage from './ChatMessage'
import ChatPersonalDataDialog from './ChatPersonalDataDialog'
import {
  chatTitle,
  clearConversations,
  deleteConversation,
  loadConversations,
  newChatId,
  saveConversation
} from './chat-storage'
import type { StoredChat } from './chat-storage'
import {
  applyRating,
  chatHelperIndex,
  chatPersonaIndex,
  chatShareUrl,
  dictatedMessage,
  isChatBusy,
  prefillFromParam
} from './helpers'
import { useChatActions } from './use-chat-actions'
import { useChatResize } from './use-chat-resize'
import { useVisualViewport } from './use-visual-viewport'

const VoiceButton = lazy(() => import('@/components/voice/VoiceButton'))

const SUGGESTIONS = ['chat.suggest.faults', 'chat.suggest.vin', 'chat.suggest.recall'] as const

/**
 * The assistant as a side sheet on `ui/Modal` (native `<dialog>`: focus trap, Escape, inert page, focus back to the
 * launcher). The conversation lives in this component and every finished answer is saved on this device (`chat-storage.ts`), so
 * closing, a link click or a reload keeps it; the history view lists, reopens and deletes the kept ones.
 */
export default function ChatDrawer(): ReactNode {
  const { t } = useTranslation()
  const setChatOpen = useUiStore(s => s.setChatOpen)
  const [params, setParams] = useSearchParams()
  const { width, max, reset: resetWidth, handleProps } = useChatResize()
  const viewport = useVisualViewport()
  // The newest kept conversation is shown first; every finished answer is saved under `chatId` (see the effect below).
  const [initial] = useState(() => loadConversations())
  const [chatId, setChatId] = useState(() => initial[0]?.id ?? newChatId())
  const { state, send, stop, reset, load, retry, rate, cite } = useChatActions(initial[0]?.turns ?? [])
  const [saved, setSaved] = useState<StoredChat[]>(initial)
  const [showHistory, setShowHistory] = useState(false)
  // The slide-in plays only after a switch between the chat and the history, not when the drawer opens.
  const [switched, setSwitched] = useState(false)
  // A message that looks like it holds personal data waits here for the visitor's choice (mask, send as typed, edit).
  const [pending, setPending] = useState<{ text: string; kinds: PersonalDataKind[] } | null>(null)
  // `null` = nothing to confirm; `'all'` = delete every kept conversation; otherwise the one to delete.
  const [toDelete, setToDelete] = useState<StoredChat | 'all' | null>(null)
  const [draft, setDraft] = useState(() => prefillFromParam(params.get('q')) || useUiStore.getState().chatPrefill)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const { turns, phase, error } = state
  const { user } = useSession()
  // One reply is read at a time; a new question, another view, a recording or closing (unmount) stops it.
  const speech = useSpeechActions()
  // Unknown (still loading, failed) counts as Google: the notice never promises more privacy than there is.
  const status = useQuery(chatStatusQuery()).data
  const localOnly = status?.google === false
  const localModel = status?.localModel
  const noticeKey = localOnly ? 'chat.privacyLocal' : localModel ? 'chat.privacyMixed' : 'chat.privacy'
  const chatUser = user ? { avatarUrl: user.avatarUrl, label: user.name ?? user.email ?? null } : null
  const personaIndex = chatPersonaIndex(turns[0]?.text ?? '')
  const helperIndex = chatHelperIndex(turns[0]?.text ?? '')
  const busy = isChatBusy(phase)
  const locked = phase === 'error' && error === 'rate'
  const canRetry = (phase === 'error' && error === 'unavailable') || phase === 'cancelled'
  const lastIndex = turns.length - 1
  // Nothing to open while there is no kept conversation and the current one is empty.
  const hasHistory = saved.length > 0 || turns.length > 0

  const showView = (history: boolean): void => {
    speech.stop()
    setShowHistory(history)
    setSwitched(true)
  }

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

  // One extra announcement when a colleague joins the answer being written.
  const helperJoined = busy && !!turns[lastIndex]?.model?.fallback
  const helperName = t(`chat.persona.${helperIndex}`)
  useEffect(() => {
    if (helperJoined) announce(t('chat.live.joined', { name: helperName }))
  }, [helperJoined, helperName, t])

  // Every finished (or stopped / failed) answer is kept on this device, so closing, a link click or a reload loses nothing.
  // Saving is an external-system sync (localStorage); a running answer is saved when it ends.
  useEffect(() => {
    if (phase === 'done' || phase === 'error' || phase === 'cancelled') saveConversation(chatId, turns)
  }, [chatId, turns, phase])

  // A page link was clicked: save what is there (a running answer is cut off) and close, the link itself navigates
  // (so no `?chat` cleanup here, it would race with that navigation).
  const keepAndLeave = (): void => {
    stop()
    saveConversation(chatId, turns)
    setChatOpen(false)
  }

  // "New chat": the current conversation stays in the history, an empty one starts.
  const newChat = (): void => {
    stop()
    saveConversation(chatId, turns)
    reset()
    setChatId(newChatId())
    setDraft('')
    showView(false)
  }

  // The effect above saves only after an answer ends, so a thumb on a reopened (idle) chat is written here.
  const rateAnswer = (answerId: string, rating: ChatRating, reason?: ChatRatingReason): void => {
    rate(answerId, rating, reason)
    saveConversation(chatId, applyRating(turns, answerId, rating, reason))
    announce(t('chat.rate.thanks'))
  }

  const openHistory = (): void => {
    saveConversation(chatId, turns)
    setSaved(loadConversations())
    showView(true)
  }

  const openConversation = (chat: StoredChat): void => {
    saveConversation(chatId, turns)
    setChatId(chat.id)
    load(chat.turns)
    setDraft('')
    showView(false)
  }

  const confirmDelete = (): void => {
    const target = toDelete
    setToDelete(null)
    if (target === null) return
    const removed = target === 'all' ? saved.map(c => c.id) : [target.id]
    if (target === 'all') clearConversations()
    else deleteConversation(target.id)
    setSaved(loadConversations())
    if (removed.includes(chatId)) {
      speech.stop()
      reset()
      setChatId(newChatId())
    }
  }

  // Closing also drops `?chat=1&q=` (a shared link), else the drawer would open again.
  const close = (): void => {
    saveConversation(chatId, turns)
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
    if (!text.trim() || text.length > CHAT_MAX_MESSAGE_CHARS || busy || locked) return
    const matches = detectPersonalData(text)
    if (matches.length > 0) {
      setPending({ text, kinds: personalDataKinds(matches) })
      return
    }
    speech.stop()
    send(text)
    setDraft('')
  }

  // Dictated text joins the draft and is sent at once. It goes into the input first, so it stays there whenever
  // `submit` cannot send it (busy, locked, too long) or the visitor chooses to edit it in the personal-data dialog.
  const onVoice = (result: TranscribeResponse): void => {
    const text = dictatedMessage(draft, result)
    setDraft(text)
    submit(text)
  }

  const sendPending = (masked: boolean): void => {
    if (!pending) return
    speech.stop()
    send(masked ? redactPersonalData(pending.text) : pending.text)
    setDraft('')
    setPending(null)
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
        labelledBy="chat-title"
        motion="fade"
        className="h-dvh items-stretch justify-end p-0 backdrop:bg-black/40"
      >
        <div
          // On a phone the sheet tracks the visible area, so the input stays above the keyboard and no gap is left after it closes.
          style={
            {
              '--chat-w': `${width}px`,
              ...(viewport && { height: `${viewport.height}px`, marginTop: `${viewport.top}px` })
            } as CSSProperties
          }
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
            className="group absolute inset-y-0 -left-1.5 hidden w-3 cursor-col-resize touch-none items-center justify-center hover:bg-[var(--color-primary)]/20 focus-visible:bg-[var(--color-primary)]/30 sm:flex"
          >
            {/* Grip pill: shows the drawer is draggable. */}
            <span
              aria-hidden
              className="h-10 w-1 rounded-full bg-[var(--color-muted)]/60 group-hover:bg-[var(--color-primary)] group-focus-visible:bg-[var(--color-primary)]"
            />
          </div>
          <header className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-3">
            <h2 id="chat-title" className="text-base font-semibold">
              {t('chat.title')}
            </h2>
            <div className="flex items-center gap-1">
              {!showHistory && hasHistory && (
                <button
                  type="button"
                  onClick={openHistory}
                  aria-label={t('chat.historyOpen')}
                  title={t('chat.historyOpen')}
                  className="flex size-9 items-center justify-center rounded-lg hover:bg-[var(--color-bg)]"
                >
                  <span aria-hidden>🕘</span>
                </button>
              )}
              {turns.length > 0 && (
                <button
                  type="button"
                  onClick={newChat}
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
            {t(noticeKey, { model: localModel })}
          </p>

          <div ref={listRef} className="flex-1 overflow-x-hidden overflow-y-auto px-4 py-3">
            <div
              key={showHistory ? 'history' : 'chat'}
              className={switched ? (showHistory ? 'animate-tab-from-right' : 'animate-tab-from-left') : undefined}
            >
              {showHistory ? (
                <ChatHistory
                  items={saved}
                  currentId={chatId}
                  onOpen={openConversation}
                  onDelete={chat => setToDelete(chat)}
                  onDeleteAll={() => setToDelete('all')}
                  onBack={() => showView(false)}
                />
              ) : turns.length === 0 ? (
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
                  {turns.map((turn, i) => {
                    const { answerId } = turn
                    return (
                      <ChatMessage
                        key={i}
                        turn={turn}
                        personaIndex={personaIndex}
                        helperIndex={helperIndex}
                        user={chatUser}
                        onNavigate={keepAndLeave}
                        onRate={answerId ? (rating, reason): void => rateAnswer(answerId, rating, reason) : undefined}
                        onCite={answerId ? (): void => cite(answerId) : undefined}
                        streaming={busy && i === lastIndex}
                        stopped={phase === 'cancelled' && i === lastIndex}
                        onListen={
                          speech.supported ? (reply): void => speech.toggle(reply, { key: String(i) }) : undefined
                        }
                        speaking={speech.speakingKey === String(i)}
                      />
                    )
                  })}
                </ul>
              )}

              {!showHistory && phase === 'error' && error && (
                <p role="alert" className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm">
                  {t(`chat.error.${error}`)}
                </p>
              )}
              {!showHistory && canRetry && (
                <button
                  type="button"
                  onClick={() => {
                    speech.stop()
                    retry()
                  }}
                  className="mt-3 rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-sm hover:bg-[var(--color-bg)]"
                >
                  {t('chat.retry')}
                </button>
              )}
            </div>
          </div>

          <form
            onSubmit={onSubmit}
            hidden={showHistory}
            className="flex items-end gap-2 border-t border-[var(--color-border)] p-3"
          >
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
            {/* Unmounted with the drawer and in the history view, which cancels a recording. */}
            {!showHistory && (
              <Suspense fallback={null}>
                <VoiceButton onStart={speech.stop} onText={onVoice} className="mb-1" errorAbove />
              </Suspense>
            )}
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
                disabled={locked || !draft.trim() || draft.length > CHAT_MAX_MESSAGE_CHARS}
                className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-primary-fg)] disabled:opacity-50"
              >
                {t('chat.send')}
              </button>
            )}
          </form>
        </div>
      </Modal>
      {pending && (
        <ChatPersonalDataDialog
          kinds={pending.kinds}
          localOnly={localOnly}
          onSendMasked={() => sendPending(true)}
          onSendAsIs={() => sendPending(false)}
          onEdit={() => setPending(null)}
        />
      )}
      {toDelete !== null && (
        <ChatDeleteDialog
          title={toDelete === 'all' ? null : chatTitle(toDelete.turns)}
          count={saved.length}
          onConfirm={confirmDelete}
          onCancel={() => setToDelete(null)}
        />
      )}
    </>
  )
}
