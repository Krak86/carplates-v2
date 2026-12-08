import { useEffect, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'

import { startDepthSession } from './depth-session'
import { glareTint } from './helpers'
import type { PoseState } from './types'

type Props = {
  /** The hero box: holds the `<img data-hero-fx>` this draws, and the colour-filter canvas when it is on. */
  container: RefObject<HTMLElement | null>
  pose: RefObject<PoseState>
  /** Hands the draw function to the pose loop, which calls it after every update (null on unmount). */
  registerFrame: (draw: (() => void) | null) => void
  /** Remounts the canvas for another photo (a canvas cannot get a new GL context after one was disposed with it). */
  imageKey: string
  /** Remounts it when the colour filter shows / hides, so the photo is composed again. */
  recolorKey: string
  paintHex: string | null
  /** The relief is on screen (called with `imageKey|recolorKey`). */
  onReady: (key: string) => void
  /** Depth or WebGL failed (offline and not cached, blocked, no WebGL2): the caller keeps level 0 only. */
  onFail: () => void
}

/**
 * The 3D relief of the hero photo (level 3): a WebGL2 canvas over the `<img>` (see `depth-session.ts`). Invisible until its
 * first frame, so the plain photo stays on screen while the model loads, and it stays the fallback when anything fails.
 */
export default function HeroDepthCanvas({
  container,
  pose,
  registerFrame,
  imageKey,
  recolorKey,
  paintHex,
  onReady,
  onFail
}: Props): ReactNode {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // The callbacks may change identity on every parent render; the session must not be rebuilt for that.
  const callbacks = useRef({ onReady, onFail, registerFrame })
  useEffect(() => {
    callbacks.current = { onReady, onFail, registerFrame }
  }, [onReady, onFail, registerFrame])

  useEffect(() => {
    const canvas = canvasRef.current
    const box = container.current
    const img = box?.querySelector<HTMLImageElement>('img[data-hero-fx]')
    if (!canvas || !box || !img?.naturalWidth) return
    return startDepthSession({
      canvas,
      box,
      img,
      pose,
      tint: glareTint(paintHex),
      registerFrame: draw => callbacks.current.registerFrame(draw),
      onReady: () => callbacks.current.onReady(`${imageKey}|${recolorKey}`),
      onFail: () => callbacks.current.onFail()
    })
  }, [container, pose, imageKey, recolorKey, paintHex])

  return (
    <canvas
      key={`${imageKey}|${recolorKey}`}
      ref={canvasRef}
      aria-hidden
      data-testid="hero-depth-canvas"
      className="pointer-events-none absolute inset-0 h-full w-full rounded-lg opacity-0 transition-opacity duration-300 data-[ready=true]:opacity-100"
    />
  )
}
