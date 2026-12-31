import type { ChatRating, ChatRatingReason } from '@carplates/shared'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { cn } from '@/lib/cn'
import { formatSeconds } from '@/lib/intl'
import type { Speech } from '@/lib/speech'
import { useUiStore } from '@/store/ui-store'

import ChatAvatar from './ChatAvatar'
import ChatFeedback from './ChatFeedback'
import ChatHandover from './ChatHandover'
import ChatListen from './ChatListen'
import ChatModelBadge from './ChatModelBadge'
import { CHAT_PERSONAS, toolLabelKey } from './helpers'
import type { ChatTurn } from './types'

type Props = {
  turn: ChatTurn
  /** Which assistant persona answers this conversation (`chatPersonaIndex`). */
  personaIndex?: number
  /** The colleague shown when a second model takes the answer over (`chatHelperIndex`). */
  helperIndex?: number
  /** The signed-in user (picture / initial); null = anonymous, shown as a neutral person icon. */
  user?: { avatarUrl?: string | null; label: string | null } | null
  /** The answer being written: shows the typing cursor (hidden under reduced motion). */
  streaming?: boolean
  stopped?: boolean
  /** A source link was clicked: the drawer keeps the chat and closes, so the page behind is usable. */
  onNavigate?: () => void
  /** Thumbs under a finished answer that has a trace id; without it (old kept chats) no thumbs are shown. */
  onRate?: (rating: ChatRating, reason?: ChatRatingReason) => void
  /** A source chip was clicked (feeds the citation click-through of the quality stats). */
  onCite?: () => void
  /** Listen / Stop under a finished answer. */
  onListen?: (speech: Speech) => void
  /** This answer is being read aloud. */
  speaking?: boolean
}

/** One message: plain text (no markdown), the tool steps, then the page links (square chips with ↗; the drawer closes and keeps the chat). */
export default function ChatMessage({
  turn,
  personaIndex = 0,
  helperIndex = 1,
  user = null,
  streaming = false,
  stopped = false,
  onNavigate,
  onRate,
  onCite,
  onListen,
  speaking = false
}: Props): ReactNode {
  const { t } = useTranslation()
  const lang = useUiStore(s => s.lang)
  const isUser = turn.role === 'user'
  const persona = CHAT_PERSONAS.find(p => p.id === personaIndex) ?? { id: 0, avatar: null }
  const personaName = t(`chat.persona.${persona.id}`)
  /** Streaming but no text yet: animated dots + "typing" label instead of an empty bubble. */
  const typing = streaming && !isUser && !turn.text
  const sources = turn.sources.filter((s, i, all) => all.findIndex(o => o.url === s.url) === i)
  const { model, asked } = turn
  const handover = !isUser && model?.fallback ? { model, fallback: model.fallback } : null
  /** Tool steps, text, thumbs and page links: under the first assistant, or under the colleague after a handover. */
  const body = (
    <>
      {turn.tools.length > 0 && (
        <ul className="flex flex-col gap-1 text-xs text-[var(--color-muted)]">
          {turn.tools.map((step, i) => (
            <li key={`${step.name}-${i}`} className="flex items-center gap-1.5">
              <span aria-hidden>{step.status === 'running' ? '…' : '✓'}</span>
              <span>
                {t(toolLabelKey(step.name))} - {t(step.status === 'running' ? 'chat.tool.running' : 'chat.tool.done')}
              </span>
            </li>
          ))}
        </ul>
      )}
      {typing && (
        <span
          aria-hidden
          className="chat-typing inline-flex items-center gap-1 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-3"
        >
          <i />
          <i />
          <i />
        </span>
      )}
      {(turn.text || (streaming && isUser)) && (
        <p
          className={cn(
            'max-w-[92%] rounded-2xl px-3 py-2 text-sm break-words whitespace-pre-wrap',
            isUser
              ? 'bg-[var(--color-primary)] text-[var(--color-primary-fg)]'
              : 'border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-fg)]'
          )}
        >
          {turn.text}
          {streaming && <span aria-hidden className="chat-cursor" />}
        </p>
      )}
      {stopped && <span className="text-xs text-[var(--color-muted)] italic">{t('chat.stopped')}</span>}
      {!isUser && !streaming && !stopped && turn.text && onListen && (
        <ChatListen text={turn.text} speaking={speaking} onListen={onListen} />
      )}
      {!isUser && !streaming && !stopped && turn.answerId && turn.text && onRate && (
        <ChatFeedback rating={turn.rating} reason={turn.reason} onRate={onRate} />
      )}
      {!isUser && turn.ms !== undefined && (
        <span className="text-xs text-[var(--color-muted)]">
          {t('chat.answerTime', { seconds: formatSeconds(turn.ms, lang) })}
        </span>
      )}
      {sources.length > 0 && (
        <nav aria-label={t('chat.sources')} className="flex max-w-[92%] flex-col gap-1">
          <span className="text-xs text-[var(--color-muted)]">{t('chat.sources.label')}</span>
          <span className="flex flex-wrap gap-1.5">
            {sources.map(source => (
              <Link
                key={source.url}
                to={source.url}
                title={`${t('chat.source.open')}: ${source.title}`}
                onClick={() => {
                  onCite?.()
                  onNavigate?.()
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--color-primary)]/50 bg-[var(--color-bg)] px-2.5 py-1 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10"
              >
                {source.title}
                <svg
                  aria-hidden
                  viewBox="0 0 16 16"
                  className="size-3 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 8h10M9 4l4 4-4 4" />
                </svg>
              </Link>
            ))}
          </span>
        </nav>
      )}
    </>
  )

  return (
    <li className={cn('flex gap-2', isUser ? 'flex-row-reverse' : 'flex-row')}>
      {isUser ? <ChatAvatar user={user} /> : <ChatAvatar persona={persona} name={personaName} />}
      <div className={cn('flex min-w-0 flex-1 flex-col gap-1.5', isUser ? 'items-end' : 'items-start')}>
        <span
          className={cn('flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-muted)]', isUser && 'sr-only')}
        >
          {isUser ? t('chat.you') : `${personaName} · ${typing && !handover ? t('chat.typing') : t('chat.assistant')}`}
          {!isUser && handover && asked && <ChatModelBadge model={asked} details asked />}
          {!isUser && !handover && model && <ChatModelBadge model={model} details />}
        </span>
        {handover ? (
          <ChatHandover
            model={handover.model}
            fallback={handover.fallback}
            helperIndex={helperIndex}
            typing={typing}
            streaming={streaming}
          >
            {body}
          </ChatHandover>
        ) : (
          body
        )}
      </div>
    </li>
  )
}
