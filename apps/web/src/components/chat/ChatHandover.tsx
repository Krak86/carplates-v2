import type { ChatFallbackReason } from '@carplates/shared'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import InfoPopover from '@/components/InfoPopover'
import { cn } from '@/lib/cn'

import ChatAvatar from './ChatAvatar'
import ChatModelBadge from './ChatModelBadge'
import { CHAT_PERSONAS } from './helpers'
import type { ChatTurnModel } from './types'

type Props = {
  /** The model that took over. */
  model: ChatTurnModel
  fallback: ChatFallbackReason
  helperIndex: number
  /** No text yet. */
  typing: boolean
  /** The answer is being written: only then the colleague slides in (a reopened chat does not replay it). */
  streaming: boolean
  /** The answer itself. */
  children: ReactNode
}

/**
 * A second model on the same answer, shown as a colleague joining: the "asking a colleague" line, then the second
 * assistant below it with the answer. Interface text only, never part of the answer or the history sent back.
 */
export default function ChatHandover({ model, fallback, helperIndex, typing, streaming, children }: Props): ReactNode {
  const { t } = useTranslation()
  const helper = CHAT_PERSONAS.find(p => p.id === helperIndex) ?? { id: 0, avatar: null }
  const name = t(`chat.persona.${helper.id}`)
  // "Unavailable" is about the model that was asked, which is the other one than the one that joined.
  const reason =
    fallback === 'unavailable' ? (model.kind === 'cloud' ? 'unavailableLocal' : 'unavailableCloud') : fallback
  return (
    <div className="flex w-full flex-col gap-1.5">
      <p className="flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
        <span>{t('chat.handover.asking', { name })}</span>
        <InfoPopover label={t('chat.handover.why')} title={t('chat.handover.title')}>
          <p>{t(`chat.handover.reason.${reason}`)}</p>
        </InfoPopover>
      </p>
      <div
        className={cn('flex gap-2 border-l-2 border-[var(--color-border)] pl-2', streaming && 'chat-join')}
        data-testid="chat-handover"
      >
        <ChatAvatar persona={helper} name={name} />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
          <span className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-muted)]">
            {`${name} · ${typing ? t('chat.typing') : t('chat.handover.joined')}`}
            <ChatModelBadge model={model} details />
          </span>
          {children}
        </div>
      </div>
    </div>
  )
}
