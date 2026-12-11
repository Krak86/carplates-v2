import type { ReactNode } from 'react'

import { cn } from '@/lib/cn'

type Props = {
  /** Assistant persona id (colour + optional picture) or the user. */
  persona?: { id: number; avatar: string | null }
  /** Signed-in user: picture, else the first letter of the name; anonymous = a neutral person icon. */
  user?: { avatarUrl?: string | null; label: string | null } | null
  /** The assistant's display name (initial fallback). */
  name?: string
}

/** Round 28 px avatar for a chat message; decorative (the sr-only role label names the speaker). */
export default function ChatAvatar({ persona, user, name }: Props): ReactNode {
  const base = 'flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-semibold'
  if (persona) {
    return (
      <span aria-hidden className={cn(base, `chat-avatar-${persona.id}`)}>
        {persona.avatar ? (
          <img src={persona.avatar} alt="" className="size-full object-cover" />
        ) : (
          (name ?? '?').charAt(0).toUpperCase()
        )}
      </span>
    )
  }
  return (
    <span aria-hidden className={cn(base, 'border border-[var(--color-border)] bg-[var(--color-surface)]')}>
      {user?.avatarUrl ? (
        <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
      ) : user?.label ? (
        user.label.charAt(0).toUpperCase()
      ) : (
        <svg
          viewBox="0 0 24 24"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      )}
    </span>
  )
}
