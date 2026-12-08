import { coverRect } from '@/components/wiki-recolor.helpers'

import { estimateDepth, readPixels } from './depth-engine'
import { createDepthRenderer } from './depth-renderer'
import type { DepthRenderer } from './depth-renderer'
import type { PoseState } from './types'

const MAX_DPR = 2
const REVEAL_MS = 450
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3)

type Options = {
  canvas: HTMLCanvasElement
  /** The hero box: holds the photo `img` and, when the colour filter is on, its canvas. */
  box: HTMLElement
  img: HTMLImageElement
  pose: { current: PoseState }
  tint: readonly [number, number, number]
  /** Hands the draw function to the pose loop (called with null on dispose). */
  registerFrame: (draw: (() => void) | null) => void
  onReady: () => void
  onFail: () => void
}

function tryCreate(canvas: HTMLCanvasElement): DepthRenderer | null {
  try {
    return createDepthRenderer(canvas)
  } catch {
    return null
  }
}

/**
 * One photo's relief: estimates its depth, composes the photo as the box shows it (cropped like `object-fit: cover`, colour
 * filter on top) into the WebGL canvas, fades the relief in and redraws on every pose frame and resize. Returns the dispose
 * function. Anything failing (no WebGL2, no depth) calls `onFail` and leaves the plain photo on screen.
 */
export function startDepthSession(options: Options): () => void {
  const { canvas, box, img, pose, tint, registerFrame, onReady, onFail } = options
  const renderer = tryCreate(canvas)
  if (!renderer) {
    onFail()
    return () => undefined
  }
  const source = document.createElement('canvas')
  const sourceCtx = source.getContext('2d')
  const state = { cancelled: false, extrude: 0, hasDepth: false, revealFrom: 0, revealRaf: 0 }

  const draw = (): void => {
    if (state.cancelled) return
    renderer.draw(pose.current, state.extrude, tint, (box.clientWidth || 1) / (box.clientHeight || 1))
  }

  const compose = (): void => {
    const cw = box.clientWidth
    const ch = box.clientHeight
    if (!sourceCtx || !cw || !ch) return
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)
    const w = Math.round(cw * dpr)
    const h = Math.round(ch * dpr)
    canvas.width = w
    canvas.height = h
    source.width = w
    source.height = h
    const { sx, sy, sw, sh } = coverRect(img.naturalWidth, img.naturalHeight, cw, ch)
    sourceCtx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h)
    const recolor = box.querySelector<HTMLCanvasElement>('canvas[data-testid="wiki-recolor-canvas"][data-ready="true"]')
    if (recolor) sourceCtx.drawImage(recolor, 0, 0, w, h)
    renderer.setSource(source)
    if (state.hasDepth) renderer.setBox(cw, ch)
    draw()
  }

  const reveal = (now: number): void => {
    state.revealRaf = 0
    state.revealFrom ||= now
    const t = Math.min(1, (now - state.revealFrom) / REVEAL_MS)
    state.extrude = easeOutCubic(t)
    draw()
    if (t < 1 && !state.cancelled) state.revealRaf = requestAnimationFrame(reveal)
  }

  registerFrame(draw)
  const observer = new ResizeObserver(compose)
  observer.observe(box)
  estimateDepth(img.currentSrc || img.src, () => readPixels(img))
    .then(map => {
      if (state.cancelled) return
      renderer.setDepth(map)
      state.hasDepth = true
      compose()
      canvas.dataset.ready = 'true'
      onReady()
      state.revealRaf = requestAnimationFrame(reveal)
    })
    .catch(() => {
      if (!state.cancelled) onFail()
    })

  return (): void => {
    state.cancelled = true
    if (state.revealRaf) cancelAnimationFrame(state.revealRaf)
    observer.disconnect()
    registerFrame(null)
    renderer.dispose()
  }
}
