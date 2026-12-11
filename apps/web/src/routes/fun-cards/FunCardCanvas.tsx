import { useEffect, useRef, type ReactNode } from 'react'

import { useCardMotion } from '@/hooks/useCardMotion'
import { cn } from '@/lib/cn'

import { CARD_SIZE, renderCard, type CardPhoto, type RenderInput } from './render'

/** Swing at the card's edge in drunk mode (the result cards use 1). */
export const DRUNK_TILT_DEG = 12

type Props = {
  input: RenderInput
  photo: CardPhoto
  drunk: boolean
}

// The preview is the export canvas itself (same `renderCard`), so what you see is what you save, watermark included.
export default function FunCardCanvas({ input, photo, drunk }: Props): ReactNode {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const motionRef = useCardMotion<HTMLDivElement>(drunk, DRUNK_TILT_DEG)
  const size = CARD_SIZE[input.doc]

  // The canvas is a DOM external system: draw whenever the input changes.
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (ctx) renderCard(ctx, input, photo)
  }, [input, photo])

  return (
    <div className={cn('mx-auto w-full max-w-2xl', drunk && 'fun-card-sway')}>
      <div
        ref={motionRef}
        className="relative isolate transform-[perspective(var(--tilt-perspective,1200px))_rotateX(var(--tilt-x,0deg))_rotateY(var(--tilt-y,0deg))] transition-transform duration-200 ease-out will-change-transform"
      >
        <canvas
          key={input.doc}
          ref={canvasRef}
          width={size.width}
          height={size.height}
          className="block h-auto w-full rounded-[3.5%] shadow-2xl"
          role="img"
          aria-label={input.fields.plate ?? input.fields.surnameLat ?? input.doc}
        />
        {drunk && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[3.5%] mix-blend-soft-light motion-reduce:hidden"
            style={{
              background:
                'radial-gradient(circle at var(--glow-x, 50%) var(--glow-y, 30%), rgb(255 255 255 / 0.7), transparent 55%)'
            }}
          />
        )}
      </div>
    </div>
  )
}
