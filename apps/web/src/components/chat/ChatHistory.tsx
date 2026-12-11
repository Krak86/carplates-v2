import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { toIntlLocale } from '@/lib/intl'

import { chatTitle } from './chat-storage'
import type { StoredChat } from './chat-storage'

type Props = {
  items: readonly StoredChat[]
  /** The conversation shown in the chat now (marked in the list). */
  currentId: string
  onOpen: (chat: StoredChat) => void
  onDelete: (chat: StoredChat) => void
  onDeleteAll: () => void
  onBack: () => void
}

/** The conversations kept on this device: open one to continue it, delete one or all (the drawer asks before deleting). */
export default function ChatHistory({ items, currentId, onOpen, onDelete, onDeleteAll, onBack }: Props): ReactNode {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.language)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-xs hover:bg-[var(--color-bg)]"
        >
          ← {t('chat.historyBack')}
        </button>
        <h3 className="text-sm font-semibold">{t('chat.historyTitle')}</h3>
      </div>
      <p className="text-xs text-[var(--color-muted)]">{t('chat.historyNote')}</p>
      {items.length === 0 ? (
        <p className="text-sm text-[var(--color-muted)]">{t('chat.historyEmpty')}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-1.5">
            {items.map(chat => {
              const title = chatTitle(chat.turns)
              return (
                <li key={chat.id} className="flex items-stretch gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpen(chat)}
                    aria-current={chat.id === currentId ? 'true' : undefined}
                    className="flex min-w-0 flex-1 flex-col items-start rounded-lg border border-[var(--color-border)] px-3 py-2 text-left hover:bg-[var(--color-bg)] aria-[current=true]:border-[var(--color-primary)]"
                  >
                    <span className="w-full truncate text-sm">{title}</span>
                    <span className="text-xs text-[var(--color-muted)]">
                      {new Date(chat.updatedAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(chat)}
                    aria-label={`${t('chat.historyDelete')}: ${title}`}
                    title={t('chat.historyDelete')}
                    className="flex w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-bg)]"
                  >
                    <span aria-hidden>🗑</span>
                  </button>
                </li>
              )
            })}
          </ul>
          <button
            type="button"
            onClick={onDeleteAll}
            className="self-start rounded-lg border border-red-500/50 px-3 py-1.5 text-xs text-red-500 hover:bg-red-500/10"
          >
            {t('chat.historyDeleteAll')}
          </button>
        </>
      )}
    </div>
  )
}
