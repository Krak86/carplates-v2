import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { PlateCandidate } from '@carplates/shared'

import PhotoPlateBoxes from '@/components/PhotoPlateBoxes'
import PhotoZoomDialog from '@/components/PhotoZoomDialog'
import { useSwipeSlide } from '@/hooks/useSwipeSlide'
import SharePhotoButton from '@/components/SharePhotoButton'
import PhotoProgressList from '@/components/PhotoProgressList'
import type { PhotoProgress } from '@/components/photo-progress'

type Props = {
  url: string
  candidates: PlateCandidate[]
  active: string | null
  /** The car that looks different from its registry record: a red outline with a show / hide button. */
  clashBox?: { x: number; y: number; w: number; h: number } | null
  /** True while the recognition request is in flight; a skip button appears if it drags on. */
  pending?: boolean
  /** Step-by-step state of the recognition (the list shows while pending and lingers a moment after success). */
  progress?: PhotoProgress
  /** The picked file when this photo may be shared (plate photo, not a certificate); null hides the Share button. */
  shareFile?: File | null
  onClose: () => void
  /** Step through the car's images (attached photo, model photo, lot photos); arrows and zoom navigation show when set. */
  onPrev?: () => void
  onNext?: () => void
  position?: { n: number; total: number }
}

const SKIP_AFTER_MS = 8000

export default function PhotoThumbnail({
  url,
  candidates,
  active,
  clashBox = null,
  pending = false,
  progress,
  shareFile = null,
  onClose,
  onPrev,
  onNext,
  position
}: Props): ReactNode {
  const { t } = useTranslation()
  const [zoomed, setZoomed] = useState(false)
  const [slow, setSlow] = useState(false)
  const [showClash, setShowClash] = useState(true)
  const { slideRef, slideClass, bind, step, wasSwipe } = useSwipeSlide<HTMLSpanElement, HTMLButtonElement>(
    !!onPrev && !!onNext,
    d => (d > 0 ? onNext : onPrev)?.()
  )

  useEffect(() => {
    if (!pending) return
    const timer = setTimeout(() => setSlow(true), SKIP_AFTER_MS)
    return (): void => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [pending])

  return (
    <div className="relative w-full max-w-content">
      <button
        type="button"
        {...bind}
        onClick={() => {
          if (!wasSwipe()) setZoomed(true)
        }}
        aria-label={t('photo.zoomOpen')}
        className="flex h-64 w-full cursor-zoom-in touch-pan-y items-center justify-center rounded-lg bg-black/80 sm:h-80"
      >
        <span key={url} ref={slideRef} className={`relative block max-w-full will-change-transform ${slideClass}`}>
          <img
            src={url}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            className="block max-h-64 max-w-full rounded-lg sm:max-h-80"
          />
          <PhotoPlateBoxes candidates={candidates} active={active} clashBox={showClash ? clashBox : null} />
        </span>
        <span aria-hidden className="absolute right-2 bottom-2 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
          🔍
        </span>
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('search.closePhoto')}
        className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
      >
        ✕
      </button>

      {clashBox && (
        <button
          type="button"
          onClick={() => setShowClash(v => !v)}
          aria-pressed={showClash}
          aria-label={showClash ? t('photo.mismatch.boxHide') : t('photo.mismatch.boxShow')}
          title={showClash ? t('photo.mismatch.boxHide') : t('photo.mismatch.boxShow')}
          className={`absolute top-2 left-2 flex h-6 w-6 items-center justify-center rounded-full bg-red-600/80 text-xs text-white hover:bg-red-600 ${showClash ? '' : 'opacity-60'}`}
        >
          🔎
        </button>
      )}

      {([onPrev, onNext] as const).map((go, i) =>
        go ? (
          <button
            key={i}
            type="button"
            onClick={() => step(i === 0 ? -1 : 1)}
            aria-label={t(i === 0 ? 'uaAuctions.hero.prev' : 'uaAuctions.hero.next')}
            className={`absolute top-1/2 -translate-y-1/2 rounded-full bg-black/55 px-2.5 py-1 text-lg leading-none text-white hover:bg-black/75 ${i === 0 ? 'left-2' : 'right-2'}`}
          >
            {i === 0 ? '‹' : '›'}
          </button>
        ) : null
      )}

      {pending && slow && (
        <button
          type="button"
          onClick={onClose}
          className="absolute bottom-2 left-2 rounded-full bg-black/70 px-3 py-1 text-xs font-medium text-white hover:bg-black/90"
        >
          {t('photo.skip')}
        </button>
      )}

      {!pending && shareFile && <SharePhotoButton file={shareFile} />}

      {progress && <PhotoProgressList key={progress.run} progress={progress} slow={pending && slow} />}

      {zoomed && (
        <PhotoZoomDialog
          url={url}
          candidates={candidates}
          active={active}
          clashBox={clashBox}
          showClash={showClash}
          onToggleClash={() => setShowClash(v => !v)}
          onClose={() => setZoomed(false)}
          onPrev={onPrev}
          onNext={onNext}
          position={position}
        />
      )}
    </div>
  )
}
