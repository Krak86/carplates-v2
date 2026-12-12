import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { isPhotoProgressLive, photoStepViews } from '@/components/photo-progress'
import type { PhotoProgress } from '@/components/photo-progress'

type Props = {
  progress: PhotoProgress
  /** The request drags on: the slow-connection hint replaces the step line for screen readers and shows below the list. */
  slow: boolean
}

const LINGER_MS = 1000

/** Step list of a recognition: ✓ done, spinner for the current step, a thin % bar for the upload. Stays ~1 s after success. */
export default function PhotoProgressList({ progress, slow }: Props): ReactNode {
  const { t } = useTranslation()
  const [expired, setExpired] = useState(false)
  const done = progress.stage === 'done'

  useEffect(() => {
    if (!done) return
    const timer = setTimeout(() => setExpired(true), LINGER_MS)
    return (): void => clearTimeout(timer)
  }, [done])

  const live = isPhotoProgressLive(progress)
  // Errors / skips show their own message; a fresh state before the first run has nothing to show.
  if (progress.run === 0 || (!live && !done) || expired) return null
  const views = photoStepViews(progress)
  const current = views.find(v => v.status === 'active')

  return (
    <div className="mt-2 flex flex-col items-center gap-1 text-sm text-muted">
      {/* Announces step changes only (never each %), so the visible list stays out of the live region. */}
      <p role="status" className="sr-only">
        {slow ? t('photo.slowHint') : current ? t(`photo.step.${current.step}`) : ''}
      </p>
      <ul className="flex flex-col gap-1">
        {views.map(({ step, status }) => (
          <li key={step} className={`flex items-center gap-2 ${status === 'todo' ? 'opacity-50' : ''}`}>
            {status === 'done' ? (
              <span aria-hidden className="w-4 shrink-0 text-center text-green-600 dark:text-green-400">
                ✓
              </span>
            ) : status === 'active' ? (
              <span
                aria-hidden
                className="inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
              />
            ) : (
              <span aria-hidden className="w-4 shrink-0 text-center">
                ·
              </span>
            )}
            <span>{t(`photo.step.${step}`)}</span>
            {step === 'upload' && status === 'active' && (
              <span aria-hidden className="h-1 w-20 overflow-hidden rounded-full bg-current/20">
                <span className="block h-full bg-current transition-[width]" style={{ width: `${progress.pct}%` }} />
              </span>
            )}
          </li>
        ))}
      </ul>
      {slow && (
        <p aria-hidden className="mt-1 text-center">
          {t('photo.slowHint')}
        </p>
      )}
    </div>
  )
}
