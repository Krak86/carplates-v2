import { lazy, Suspense, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'

import type { PoseState } from './types'
import { useHeroPose } from './use-hero-pose'

const HeroDepthCanvas = lazy(() => import('./HeroDepthCanvas'))

type Props = {
  container: RefObject<HTMLElement | null>
  imageKey: string
  recolorKey: string
  paintHex: string | null
  gyro: boolean
  lightLatched: boolean
  onDepthReady: (key: string) => void
  onFail: () => void
}

/**
 * Everything that runs only while a hero effect is on (so the eager part stays a button): the pose loop and the lazy
 * WebGL canvas.
 */
export default function HeroFxLayer({
  container,
  imageKey,
  recolorKey,
  paintHex,
  gyro,
  lightLatched,
  onDepthReady,
  onFail
}: Props): ReactNode {
  const frame = useRef<(() => void) | null>(null)
  const pose: RefObject<PoseState> = useHeroPose({
    container,
    enabled: true,
    gyro,
    lightLatched,
    onFrame: frame
  })
  // The depth session hands over its draw function: the pose loop calls it after every update (no loop of its own).
  const registerFrame = (draw: (() => void) | null): void => {
    frame.current = draw
  }

  return (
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
  )
}
