import { lazy, Suspense, useEffect, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { useTranslation } from 'react-i18next'

import LoadErrorBoundary from '@/components/LoadErrorBoundary'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { requestTiltPermission } from '@/lib/device-orientation'
import { useUiStore } from '@/store/ui-store'
import type { HeroFxMode } from '@/store/ui-store'

import { isDepthModelCached, useDepthStatus, warmDepthModel } from './depth-engine'

const HeroFxLayer = lazy(() => import('./HeroFxLayer'))
const HeroEffectsDialog = lazy(() => import('./HeroEffectsDialog'))

type Props = {
  /** The hero box (position: relative): the effects measure the pointer against it and draw inside it. */
  container: RefObject<HTMLElement | null>
  /** The photo on screen (its URL) and the state of the colour filter on it: a change recomposes the relief. */
  imageKey: string
  recolorKey: string
  /** Paint hex of the registry colour: tints the glare. */
  paintHex: string | null
}

const chipClass =
  'flex min-h-6 items-center gap-1 rounded bg-black/70 px-1.5 text-[0.625rem] text-white/90 hover:text-white aria-pressed:bg-[var(--color-primary)] aria-pressed:text-[var(--color-primary-fg)]'

/**
 * The "3D effects" chip of a hero photo and, once the visitor opted in, the effects themselves (tilt, glare, sway, gyroscope;
 * with the on-device depth model also the 3D relief and cursor light). Only this chip is eager: the effect code, the WebGL
 * renderer, the dialog and the model are separate chunks fetched on the first use; the model only after the visitor agreed.
 */
export default function HeroFx({ container, imageKey, recolorKey, paintHex }: Props): ReactNode {
  const { t } = useTranslation()
  const mode = useUiStore(s => s.heroFx)
  const setHeroFx = useUiStore(s => s.setHeroFx)
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const status = useDepthStatus()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const [gyroAllowed, setGyroAllowed] = useState(false)
  const [latched, setLatched] = useState(false)
  const [readyKey, setReadyKey] = useState<string | null>(null)

  // Android and desktop need no prompt; iOS refuses without a tap (the dialog's choice asks again from the tap).
  useEffect(() => {
    if (mode === 'off') return
    void requestTiltPermission().then(setGyroAllowed)
  }, [mode])

  if (reduced) return null

  const key = `${imageKey}|${recolorKey}`
  const depth = mode === 'depth' && !failed
  const depthReady = depth && readyKey === key

  const pick = (next: HeroFxMode): void => {
    setFailed(false)
    setHeroFx(next)
    // Called straight from the click: iOS only shows its motion prompt for a tap.
    if (next !== 'off') void requestTiltPermission().then(setGyroAllowed)
    if (next === 'depth') warmDepthModel()
  }

  let label = t(mode === 'off' ? 'heroFx.button' : 'heroFx.buttonOn')
  if (failed) label = t('heroFx.failed')
  else if (depth && !depthReady) {
    label =
      status.phase === 'loading' && status.progress !== null
        ? t('heroFx.loading', { percent: status.progress })
        : t('heroFx.computing')
  }

  return (
    <>
      {mode !== 'off' && (
        <LoadErrorBoundary compact>
          <Suspense fallback={null}>
            <HeroFxLayer
              container={container}
              imageKey={imageKey}
              recolorKey={recolorKey}
              paintHex={paintHex}
              depth={depth}
              depthReady={depthReady}
              gyro={gyroAllowed}
              lightLatched={latched}
              onDepthReady={setReadyKey}
              onFail={() => setFailed(true)}
            />
          </Suspense>
        </LoadErrorBoundary>
      )}
      <div className="absolute top-9 right-2 flex items-center gap-1.5">
        {depthReady && (
          <button
            type="button"
            aria-pressed={latched}
            aria-label={t('heroFx.lightToggle')}
            title={t('heroFx.lightToggleHint')}
            onClick={() => setLatched(on => !on)}
            className={chipClass}
          >
            <span aria-hidden>💡</span>
          </button>
        )}
        <button
          type="button"
          aria-pressed={mode !== 'off' && !failed}
          onClick={() => setDialogOpen(true)}
          className={chipClass}
        >
          <span aria-hidden>✨</span>
          {label}
        </button>
      </div>
      {dialogOpen && (
        <LoadErrorBoundary compact>
          <Suspense fallback={null}>
            <HeroEffectsDialog
              current={mode}
              cached={isDepthModelCached()}
              onPick={pick}
              onClose={() => setDialogOpen(false)}
            />
          </Suspense>
        </LoadErrorBoundary>
      )}
    </>
  )
}
