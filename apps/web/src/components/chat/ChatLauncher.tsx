import { useQuery } from '@tanstack/react-query'
import { Suspense } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import LoadErrorBoundary from '@/components/LoadErrorBoundary'
import { lazyWithPacks } from '@/i18n/lazy-with-packs'
import { chatStatusQuery } from '@/lib/queries'
import { useUiStore } from '@/store/ui-store'

const ChatDrawer = lazyWithPacks(() => import('./ChatDrawer'), 'chat')

/**
 * The floating "Ask the assistant" button. Rendered only while `GET /api/chat/status` says `enabled` (hidden for
 * a blocked region, no key, a failed request). The drawer chunk and its dictionary pack load on the first click.
 */
export default function ChatLauncher(): ReactNode {
  const { t } = useTranslation()
  const { data } = useQuery(chatStatusQuery())
  const [params] = useSearchParams()
  // `?chat=1` (a shared link) opens it like a click; the drawer drops the param when it closes.
  const open = useUiStore(s => s.chatOpen) || params.get('chat') === '1'
  const setOpen = useUiStore(s => s.setChatOpen)
  const zen = useUiStore(s => s.zen)
  if (!data?.enabled || zen) return null
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('chat.launcher')}
        title={t('chat.launcher')}
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] left-4 z-30 flex size-12 items-center justify-center rounded-full bg-[var(--color-primary)] text-xl text-[var(--color-primary-fg)] shadow-lg transition-transform hover:scale-105"
      >
        <span aria-hidden>💬</span>
      </button>
      {open && (
        <LoadErrorBoundary silent>
          <Suspense fallback={<ChatLoading />}>
            <ChatDrawer />
          </Suspense>
        </LoadErrorBoundary>
      )}
    </>
  )
}

/** Shown while the drawer chunk and its dictionary pack download on the first open. */
function ChatLoading(): ReactNode {
  const { t } = useTranslation()
  return (
    <div
      role="status"
      className="fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] left-20 z-30 flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm shadow-lg"
    >
      <span
        aria-hidden
        className="size-4 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-primary)] motion-reduce:animate-none"
      />
      {t('chat.loading')}
    </div>
  )
}
