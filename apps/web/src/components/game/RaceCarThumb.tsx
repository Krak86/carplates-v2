import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import type { CarBody } from '@/lib/racer/config'
import { carThumb } from '@/lib/racer/car-thumb'

type Props = {
  body: CarBody
  color: string
  className?: string
}

/** A small rear-view render of a car; an emoji until the sprite is drawn or when the body has none. */
export default function RaceCarThumb({ body, color, className = '' }: Props): ReactNode {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [drawn, setDrawn] = useState(false)

  useEffect(() => {
    let stale = false
    void carThumb(body, color).then(img => {
      const el = canvas.current
      const ctx = el?.getContext('2d')
      if (stale || !el || !ctx) return
      ctx.clearRect(0, 0, el.width, el.height)
      if (img) {
        const scale = Math.min(el.width / img.width, el.height / img.height)
        const w = img.width * scale
        const h = img.height * scale
        ctx.drawImage(img, (el.width - w) / 2, el.height - h, w, h)
      }
      setDrawn(!!img)
    })
    return () => {
      stale = true
    }
  }, [body, color])

  return (
    <span className={`relative inline-flex items-end justify-center ${className}`} aria-hidden>
      <canvas ref={canvas} width={160} height={120} className="h-full w-full object-contain" />
      {!drawn && <span className="absolute inset-0 flex items-center justify-center text-2xl">🚗</span>}
    </span>
  )
}
