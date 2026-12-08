import { lazy, Suspense, useRef } from 'react'
import type { CSSProperties, ReactNode, RefObject } from 'react'

import type { PoseState } from './types'
import { useHeroPose } from './use-hero-pose'

const HeroDepthCanvas = lazy(() => import('./HeroDepthCanvas'))

type Props = {
  container: RefObject<HTMLElement | null>
  imageKey: string
  recolorKey: string
  paintHex: string | null
  /** Draw the WebGL relief (the depth model is allowed and has not failed). */
  depth: boolean
  /** The relief is on screen: the CSS tilt eases out and the relief takes the parallax over. */
  depthReady: boolean
  gyro: boolean
  lightLatched: boolean
  onDepthReady: (key: string) => void
  onFail: () => void
}

/**
 * Everything that runs only while a hero effect is on (so the eager part stays a button): the pose loop, the level-0 glare
 * layer (CSS vars on the hero box) and, in depth mode, the lazy WebGL canvas.
 */
export default function HeroFxLayer({
  container,
  imageKey,
  recolorKey,
  paintHex,
  depth,
  depthReady,
  gyro,
  lightLatched,
  onDepthReady,
  onFail
}: Props): ReactNode {
  const frame = useRef<(() => void) | null>(null)
  const pose: RefObject<PoseState> = useHeroPose({
    container,
    enabled: true,
    cssTilt: !depthReady,
    gyro,
    lightLatched,
    onFrame: frame
  })
  // The depth session hands over its draw function: the pose loop calls it after every update (no loop of its own).
  const registerFrame = (draw: (() => void) | null): void => {
    frame.current = draw
  }

  return (
    <>
      <span
        aria-hidden
        className="hero-fx-glare pointer-events-none absolute inset-0 rounded-lg"
        style={paintHex ? ({ '--hero-tint': paintHex } as CSSProperties) : undefined}
      />
      {depth && (
        <Suspense fallback={null}>
          <HeroDepthCanvas
            container={container}
            pose={pose}
            registerFrame={registerFrame}
            imageKey={imageKey}
            recolorKey={recolorKey}
            paintHex={paintHex}
            onReady={onDepthReady}
            onFail={onFail}
          />
        </Suspense>
      )}
    </>
  )
}
