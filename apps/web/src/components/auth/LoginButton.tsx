import { Suspense, lazy, useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useSession } from '@/components/auth/use-session'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { cn } from '@/lib/cn'

// Google's script is only fetched once this popover opens (see lib/google-identity.ts).
const GoogleSignInButton = lazy(() => import('@/components/auth/GoogleSignInButton'))
const TelegramSignInButton = lazy(() => import('@/components/auth/TelegramSignInButton'))
const EmailSignInForm = lazy(() => import('@/components/auth/EmailSignInForm'))
const AccountMenu = lazy(() => import('@/components/auth/AccountMenu'))

type Props = {
  /** Mobile drawer variant: the popover spans the sidebar row (positioned by the row) instead of hanging off the button. */
  inSidebar?: boolean
  /** Called after a menu item is chosen (the mobile drawer closes itself, like the desktop popover does). */
  onNavigate?: () => void
}

/** Header trigger right of the layers button: a person icon when anonymous, the avatar / initial once signed in. Hidden offline. */
export default function LoginButton({ inSidebar = false, onNavigate }: Props): ReactNode {
  const { t } = useTranslation()
  const online = useOnlineStatus()
  const { user } = useSession()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    // The delete-account dialog is portaled to <body>: its clicks / Escape are "outside" the menu but must not close it.
    const inDialog = (target: EventTarget | null): boolean =>
      target instanceof Element && !!target.closest('[role="alertdialog"]')
    const handlePointerDown = (e: PointerEvent): void => {
      if (!rootRef.current?.contains(e.target as Node) && !inDialog(e.target)) setOpen(false)
    }
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || document.querySelector('[role="alertdialog"]')) return
      setOpen(false)
      buttonRef.current?.focus()
    }
    // Tabbing out of the popup closes it (keyboard counterpart of the outside press).
    const handleFocusIn = (e: FocusEvent): void => {
      if (!rootRef.current?.contains(e.target as Node) && !inDialog(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('focusin', handleFocusIn)
    document.addEventListener('keydown', handleKeyDown)
    return (): void => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('focusin', handleFocusIn)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  if (!online) return null

  const handleNavigate = (): void => {
    setOpen(false)
    onNavigate?.()
  }

  const label = user ? t('auth.menu') : t('auth.signIn')

  return (
    <div ref={rootRef} className={cn('shrink-0', inSidebar ? 'static' : 'relative max-md:hidden')}>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title={user?.email ?? user?.name ?? label}
        onClick={() => setOpen(o => !o)}
        className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] shadow hover:bg-[var(--color-surface)]"
      >
        {user?.avatarUrl ? (
          <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
        ) : user ? (
          <span className="font-semibold">{(user.name ?? user.email ?? '?').charAt(0).toUpperCase()}</span>
        ) : (
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            className="h-5 w-5"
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
      </button>

      {open && (
        <div
          id={panelId}
          className={cn('absolute top-full pt-2', inSidebar ? 'inset-x-0 z-10 [&>div]:w-full' : 'right-0')}
        >
          <Suspense fallback={null}>
            {user ? (
              <AccountMenu user={user} onNavigate={handleNavigate} />
            ) : (
              <div className="w-max max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 shadow-lg">
                <GoogleSignInButton />
                <TelegramSignInButton />
                <EmailSignInForm />
              </div>
            )}
          </Suspense>
        </div>
      )}
    </div>
  )
}
