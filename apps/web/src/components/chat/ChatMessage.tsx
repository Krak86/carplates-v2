import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { cn } from '@/lib/cn'

import { toolLabelKey } from './helpers'
import type { ChatTurn } from './types'

type Props = {
  turn: ChatTurn
  /** The answer being written: shows the typing cursor (hidden under reduced motion). */
  streaming?: boolean
  stopped?: boolean
}

/** One message: plain text (no markdown), the tool steps, then the source chips (internal links, the drawer stays open). */
export default function ChatMessage({ turn, streaming = false, stopped = false }: Props): ReactNode {
  const { t } = useTranslation()
  const isUser = turn.role === 'user'
  return (
    <li className={cn('flex flex-col gap-1.5', isUser ? 'items-end' : 'items-start')}>
      <span className="sr-only">{isUser ? t('chat.you') : t('chat.assistant')}</span>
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
      {(turn.text || streaming) && (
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
      {turn.sources.length > 0 && (
        <nav aria-label={t('chat.sources')} className="flex max-w-[92%] flex-wrap gap-1.5">
          {turn.sources.map(source => (
            <Link
              key={source.url}
              to={source.url}
              className="rounded-full border border-[var(--color-border)] px-2.5 py-1 text-xs hover:bg-[var(--color-surface)]"
            >
              {source.title}
            </Link>
          ))}
        </nav>
      )}
    </li>
  )
}
