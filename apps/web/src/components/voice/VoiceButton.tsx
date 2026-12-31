import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { TranscribeResponse } from '@carplates/shared'

import { isVoiceSupported } from '@/components/voice/helpers'
import { useVoiceInputActions } from '@/components/voice/use-voice-input-actions'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { cn } from '@/lib/cn'
import { speechStatusQuery } from '@/lib/queries'

type Props = {
  /** The recognised speech; never called with an empty `text`. */
  onText: (result: TranscribeResponse) => void
  /** The microphone was pressed to start a recording. */
  onStart?: () => void
  className?: string
  /** Opens the error bubble upward, for a button at the bottom of its container. */
  errorAbove?: boolean
}

/** The microphone button. Renders nothing when offline, unsupported, or the API has no speech service. */
export default function VoiceButton(props: Props): ReactNode {
  const online = useOnlineStatus()
  const supported = isVoiceSupported()
  const { data } = useQuery({ ...speechStatusQuery(), enabled: supported && online })
  if (!supported || !online || !data?.enabled) return null
  return <VoiceControl {...props} />
}

function VoiceControl({ onText, onStart, className, errorAbove }: Props): ReactNode {
  const { t } = useTranslation()
  const { phase, error, seconds, toggle, cancel } = useVoiceInputActions(onText, onStart)
  const recording = phase === 'recording'
  const waiting = phase === 'asking' || phase === 'recognising'

  return (
    // One button wide in every state: the status and the error float beside it, so the field around it never reflows.
    <span data-voice className={cn('relative inline-flex', className)}>
      {phase !== 'idle' && (
        <span className="absolute top-1/2 right-full mr-1 flex -translate-y-1/2 items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] py-0.5 pr-0.5 pl-2 text-xs whitespace-nowrap text-[var(--color-fg)] shadow-sm">
          <span className="tabular-nums">
            {recording ? t('voice.seconds', { count: seconds }) : t(`voice.${phase}`)}
          </span>
          <button
            type="button"
            onClick={cancel}
            aria-label={t('voice.cancel')}
            title={t('voice.cancel')}
            className="flex size-6 items-center justify-center rounded-full text-base leading-none text-[var(--color-muted)] hover:text-[var(--color-fg)]"
          >
            <span aria-hidden>×</span>
          </button>
        </span>
      )}
      <button
        type="button"
        onClick={toggle}
        // Not `disabled`: that would drop keyboard focus while the permission prompt or the server is busy.
        aria-disabled={waiting}
        aria-pressed={recording}
        aria-label={t('voice.label')}
        title={recording ? t('voice.stop') : t('voice.label')}
        className={cn(
          'relative flex size-7 items-center justify-center rounded-full text-[var(--color-muted)] hover:text-[var(--color-fg)]',
          recording && 'bg-red-600 text-white hover:text-white'
        )}
      >
        {/* Loading the recorder, the permission prompt or the server: drawn over the button, so nothing moves. */}
        {waiting && (
          <span
            aria-hidden
            data-spinner
            className="absolute inset-0 animate-spin rounded-full border-2 border-[var(--color-primary)] border-t-transparent motion-reduce:animate-none"
          />
        )}
        {recording && (
          <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-red-600/50 motion-reduce:hidden" />
        )}
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className="relative size-4"
        >
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      </button>
      {error && (
        // Hidden from screen readers: the live region already said it.
        <span
          aria-hidden
          className={cn(
            'absolute right-0 z-20 w-56 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-left text-xs text-[var(--color-fg)] shadow-md',
            errorAbove ? 'bottom-full mb-1' : 'top-full mt-1'
          )}
        >
          {t(`voice.error.${error}`)}
        </span>
      )}
    </span>
  )
}
