import { CHAT_RATING_REASONS } from '@carplates/shared'
import type { ChatRating, ChatRatingReason } from '@carplates/shared'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/cn'

type Props = {
  rating?: ChatRating
  reason?: ChatRatingReason
  /** `reason` is only passed with a thumbs-down. */
  onRate: (rating: ChatRating, reason?: ChatRatingReason) => void
}

const THUMBS: readonly { rating: ChatRating; emoji: string }[] = [
  { rating: 'up', emoji: '👍' },
  { rating: 'down', emoji: '👎' }
]

const chip =
  'rounded-full border px-2.5 py-1 text-xs hover:bg-[var(--color-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]'

/**
 * Thumbs under a finished answer; after a thumbs-down an optional reason picker (a fixed list, never free text). Only the
 * rating and the reason leave the browser, not the message (see the privacy page).
 */
export default function ChatFeedback({ rating, reason, onRate }: Props): ReactNode {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-1.5">
      <div role="group" aria-label={t('chat.rate.group')} className="flex items-center gap-1">
        {THUMBS.map(({ rating: value, emoji }) => (
          <button
            key={value}
            type="button"
            aria-pressed={rating === value}
            aria-label={t(`chat.rate.${value}`)}
            title={t(`chat.rate.${value}`)}
            onClick={() => onRate(value)}
            className={cn(
              'flex size-8 items-center justify-center rounded-lg border text-sm hover:bg-[var(--color-bg)]',
              rating === value
                ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                : 'border-transparent opacity-70 hover:opacity-100'
            )}
          >
            <span aria-hidden>{emoji}</span>
          </button>
        ))}
        {rating && <span className="ml-1 text-xs text-[var(--color-muted)]">{t('chat.rate.thanks')}</span>}
      </div>
      {rating === 'down' && (
        <div role="group" aria-label={t('chat.rate.reason.label')} className="flex flex-wrap items-center gap-1.5">
          <span aria-hidden className="text-xs text-[var(--color-muted)]">
            {t('chat.rate.reason.label')}
          </span>
          {CHAT_RATING_REASONS.map(value => (
            <button
              key={value}
              type="button"
              aria-pressed={reason === value}
              onClick={() => onRate('down', value)}
              className={cn(
                chip,
                reason === value
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
                  : 'border-[var(--color-border)]'
              )}
            >
              {t(`chat.rate.reason.${value}`)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
