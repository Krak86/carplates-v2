import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { PlateCandidate } from '@carplates/shared'

import PhotoPlateBoxes from '@/components/PhotoPlateBoxes'
import Modal from '@/components/ui/Modal'

const MIN_SCALE = 1
const MAX_SCALE = 8
const WHEEL_STEP = 1.15
const BUTTON_STEP = 1.4
const KEY_PAN_PX = 60

type Props = {
  url: string
  candidates: PlateCandidate[]
  active: string | null
  /** The car that looks different from its registry record, with the thumbnail's show / hide state. */
  clashBox?: { x: number; y: number; w: number; h: number } | null
  showClash?: boolean
  onToggleClash?: () => void
  onClose: () => void
  /** Gallery navigation: when both are set, arrows (buttons, keys, swipe at fit scale) step through the photos. */
  onPrev?: () => void
  onNext?: () => void
  /** Shown as "n / total" in the corner. */
  position?: { n: number; total: number }
}

const SWIPE_MIN_PX = 50

type View = { scale: number; x: number; y: number }

const FIT: View = { scale: 1, x: 0, y: 0 }

function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
}

// Zooms by `factor` keeping the point (px, py) — measured from the viewport
// centre — fixed on screen, so the wheel zooms toward the cursor.
function zoomAt(view: View, factor: number, px: number, py: number): View {
  const scale = clampScale(view.scale * factor)
  if (scale === MIN_SCALE) return FIT
  const ratio = scale / view.scale
  return { scale, x: px - (px - view.x) * ratio, y: py - (py - view.y) * ratio }
}

export default function PhotoZoomDialog({
  url,
  candidates,
  active,
  clashBox = null,
  showClash = true,
  onToggleClash,
  onClose,
  onPrev,
  onNext,
  position
}: Props): ReactNode {
  const { t } = useTranslation()
  const viewportRef = useRef<HTMLDivElement>(null)
  const pointersRef = useRef(new Map<number, { x: number; y: number }>())
  const pinchRef = useRef<number | null>(null)
  const swipeRef = useRef<{ x: number; y: number } | null>(null)
  const [view, setView] = useState<View>(FIT)
  const [shownUrl, setShownUrl] = useState(url)
  const [showBoxes, setShowBoxes] = useState(true)
  // A different photo starts at fit scale.
  if (shownUrl !== url) {
    setShownUrl(url)
    setView(FIT)
  }
  const canNavigate = !!onPrev && !!onNext

  // React attaches wheel listeners as passive, which can't preventDefault the
  // page scroll — so this one is wired by hand.
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const handleWheel = (e: WheelEvent): void => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      const px = e.clientX - rect.left - rect.width / 2
      const py = e.clientY - rect.top - rect.height / 2
      setView(v => zoomAt(v, e.deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP, px, py))
    }
    el.addEventListener('wheel', handleWheel, { passive: false })
    return (): void => el.removeEventListener('wheel', handleWheel)
  }, [])

  const handleZoomButton = (factor: number): void => setView(v => zoomAt(v, factor, 0, 0))

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>): void => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    pinchRef.current = null
    swipeRef.current = pointersRef.current.size === 1 ? { x: e.clientX, y: e.clientY } : null
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>): void => {
    const pointers = pointersRef.current
    const last = pointers.get(e.pointerId)
    if (!last) return
    const next = { x: e.clientX, y: e.clientY }

    if (pointers.size >= 2) {
      // Two fingers: pinch-zoom around their midpoint, and pan with the midpoint.
      const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1]
      pointers.set(e.pointerId, next)
      if (!other) return
      const dist = Math.hypot(next.x - other.x, next.y - other.y)
      const prev = pinchRef.current
      pinchRef.current = dist
      if (prev === null || prev === 0) return
      const rect = e.currentTarget.getBoundingClientRect()
      const px = (next.x + other.x) / 2 - rect.left - rect.width / 2
      const py = (next.y + other.y) / 2 - rect.top - rect.height / 2
      const dx = (next.x - last.x) / 2
      const dy = (next.y - last.y) / 2
      setView(v => {
        const z = zoomAt(v, dist / prev, px, py)
        return z === FIT ? z : { ...z, x: z.x + dx, y: z.y + dy }
      })
      return
    }

    pointers.set(e.pointerId, next)
    const dx = next.x - last.x
    const dy = next.y - last.y
    setView(v => (v.scale === MIN_SCALE ? v : { ...v, x: v.x + dx, y: v.y + dy }))
  }

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>): void => {
    const start = swipeRef.current
    swipeRef.current = null
    pointersRef.current.delete(e.pointerId)
    pinchRef.current = null
    if (!start || !canNavigate || e.type === 'pointercancel' || view.scale > MIN_SCALE) return
    const dx = e.clientX - start.x
    if (Math.abs(dx) > SWIPE_MIN_PX && Math.abs(dx) > Math.abs(e.clientY - start.y)) (dx < 0 ? onNext : onPrev)?.()
  }

  const handleDoubleClick = (e: MouseEvent<HTMLDivElement>): void => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left - rect.width / 2
    const py = e.clientY - rect.top - rect.height / 2
    setView(v => (v.scale > MIN_SCALE ? FIT : zoomAt(v, 3, px, py)))
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    switch (e.key) {
      case '+':
      case '=':
        handleZoomButton(BUTTON_STEP)
        break
      case '-':
        handleZoomButton(1 / BUTTON_STEP)
        break
      case '0':
        setView(FIT)
        break
      case 'b':
      case 'B':
        setShowBoxes(v => !v)
        break
      case 'ArrowLeft':
        if (canNavigate && view.scale === MIN_SCALE) onPrev?.()
        else setView(v => (v.scale === MIN_SCALE ? v : { ...v, x: v.x + KEY_PAN_PX }))
        break
      case 'ArrowRight':
        if (canNavigate && view.scale === MIN_SCALE) onNext?.()
        else setView(v => (v.scale === MIN_SCALE ? v : { ...v, x: v.x - KEY_PAN_PX }))
        break
      case 'ArrowUp':
        setView(v => (v.scale === MIN_SCALE ? v : { ...v, y: v.y + KEY_PAN_PX }))
        break
      case 'ArrowDown':
        setView(v => (v.scale === MIN_SCALE ? v : { ...v, y: v.y - KEY_PAN_PX }))
        break
      default:
        return
    }
    e.preventDefault()
  }

  const buttonClass =
    'flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-lg text-white hover:bg-black/80'

  // Escape is the dialog's own cancel event (Modal), so it closes only the topmost viewer.
  return (
    <Modal label={t('photo.zoomTitle')} onClose={onClose} motion="fade" className="p-0 backdrop:bg-black/90">
      {/* Keys are handled here (not on the viewport) so arrows, +/-, 0 and B also work while a toolbar or prev/next button has focus. */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- keyboard layer only; display:contents adds no box */}
      <div className="contents" onKeyDown={handleKeyDown}>
        <div
          ref={viewportRef}
          data-autofocus
          tabIndex={-1}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={handleDoubleClick}
          className={`flex h-full w-full touch-none items-center justify-center overflow-hidden outline-none ${
            view.scale > MIN_SCALE ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
          }`}
        >
          <span
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
            className="relative block"
          >
            <img src={url} alt="" draggable={false} className="block max-h-[100dvh] max-w-[100vw] select-none" />
            {(showBoxes || (showClash && clashBox)) && (
              <PhotoPlateBoxes
                candidates={showBoxes ? candidates : []}
                active={active}
                clashBox={showClash ? clashBox : null}
              />
            )}
          </span>
        </div>

        <div className="absolute top-3 right-3 flex items-center gap-2">
          {clashBox && onToggleClash && (
            <button
              type="button"
              onClick={onToggleClash}
              aria-pressed={showClash}
              aria-label={showClash ? t('photo.mismatch.boxHide') : t('photo.mismatch.boxShow')}
              title={showClash ? t('photo.mismatch.boxHide') : t('photo.mismatch.boxShow')}
              className={`${buttonClass} ${showClash ? '' : 'opacity-60'}`}
            >
              🔎
            </button>
          )}
          {candidates.length > 0 && (
            <button
              type="button"
              onClick={() => setShowBoxes(v => !v)}
              aria-pressed={showBoxes}
              aria-label={showBoxes ? t('photo.boxesHide') : t('photo.boxesShow')}
              title={showBoxes ? t('photo.boxesHide') : t('photo.boxesShow')}
              className={`${buttonClass} ${showBoxes ? '' : 'opacity-60'}`}
            >
              🏷
            </button>
          )}
          <button
            type="button"
            onClick={() => handleZoomButton(1 / BUTTON_STEP)}
            aria-label={t('photo.zoomOut')}
            className={buttonClass}
          >
            −
          </button>
          <button type="button" onClick={() => setView(FIT)} aria-label={t('photo.zoomReset')} className={buttonClass}>
            ⤢
          </button>
          <button
            type="button"
            onClick={() => handleZoomButton(BUTTON_STEP)}
            aria-label={t('photo.zoomIn')}
            className={buttonClass}
          >
            +
          </button>
          <button type="button" data-modal-close aria-label={t('photo.zoomClose')} className={buttonClass}>
            ✕
          </button>
        </div>

        {canNavigate &&
          ([-1, 1] as const).map(step => (
            <button
              key={step}
              type="button"
              onClick={step < 0 ? onPrev : onNext}
              onPointerDown={e => e.stopPropagation()}
              aria-label={t(step < 0 ? 'uaAuctions.hero.prev' : 'uaAuctions.hero.next')}
              className={`${buttonClass} absolute top-1/2 -translate-y-1/2 ${step < 0 ? 'left-3' : 'right-3'}`}
            >
              {step < 0 ? '‹' : '›'}
            </button>
          ))}

        {position && (
          <p className="pointer-events-none absolute top-3 left-3 rounded-full bg-black/60 px-3 py-1 text-xs text-white">
            {position.n} / {position.total}
          </p>
        )}

        <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs text-white">
          {t('photo.zoomHint')}
        </p>
      </div>
    </Modal>
  )
}
