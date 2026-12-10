import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { chatStatusQuery } from '@/lib/queries'
import { useUiStore } from '@/store/ui-store'

type Props = {
  /** What goes into the chat input. Masked by the store; the visitor still has to press Send. */
  question: string
  className?: string
}

/**
 * "Ask the assistant" under a dead end (invalid input, nothing found, weak semantic hits). Renders nothing unless
 * `GET /api/chat/status` says `enabled` (blocked region, no key, a failed request). A click opens the drawer with
 * `question` in the input, never sends it. Eager and tiny: the drawer itself stays lazy in `ChatLauncher`.
 */
export default function AskAssistantLink({ question, className = '' }: Props): ReactNode {
  const { t } = useTranslation()
  const { data } = useQuery(chatStatusQuery())
  const openChat = useUiStore(s => s.openChat)
  if (!data?.enabled) return null
  return (
    <button
      type="button"
      onClick={() => openChat(question)}
      className={`cursor-pointer text-left text-sm text-primary underline-offset-2 hover:underline ${className}`}
    >
      <span aria-hidden>💬</span> {t('chat.ask.link')}
    </button>
  )
}
