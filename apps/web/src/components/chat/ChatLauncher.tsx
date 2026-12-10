import { useQuery } from '@tanstack/react-query'
import { Suspense } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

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
  const open = useUiStore(s => s.chatOpen)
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
          <Suspense fallback={null}>
            <ChatDrawer />
          </Suspense>
        </LoadErrorBoundary>
      )}
    </>
  )
}
