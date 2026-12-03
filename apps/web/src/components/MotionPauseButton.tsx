import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useBackgroundMoves } from '@/hooks/useBackgroundMoves'
import { announce } from '@/store/announcer-store'
import { useMotionStore } from '@/store/motion-store'

/** Header button that pauses / resumes the moving background (WCAG 2.2.2); hidden while nothing moves. */
export default function MotionPauseButton(): ReactNode {
  const { t } = useTranslation()
  const moves = useBackgroundMoves()
  const paused = useMotionStore(s => s.paused)
  const setPaused = useMotionStore(s => s.setPaused)
  if (!moves) return null

  const handleClick = (): void => {
    setPaused(!paused)
    announce(t(paused ? 'a11y.motionResumed' : 'a11y.motionPaused'))
  }

  const label = t(paused ? 'a11y.motionResume' : 'a11y.motionPause')

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={paused}
      title={label}
      onClick={handleClick}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] shadow hover:bg-[var(--color-surface)]"
    >
      <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
        {paused ? <path d="M8 5v14l11-7z" /> : <path d="M6 5h4v14H6zM14 5h4v14h-4z" />}
      </svg>
    </button>
  )
}
