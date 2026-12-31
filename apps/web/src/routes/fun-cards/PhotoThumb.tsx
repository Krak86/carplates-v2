import { useEffect, useRef, type ReactNode } from 'react'

type Props = {
  photo: HTMLCanvasElement
  label: string
  className?: string
}

/** A small live copy of the card photo, for where the card preview is scrolled out of view. */
export default function PhotoThumb({ photo, label, className }: Props): ReactNode {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // The canvas is a DOM external system: copy the photo whenever it changes.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.width = photo.width
    canvas.height = photo.height
    canvas.getContext('2d')?.drawImage(photo, 0, 0)
  }, [photo])

  return <canvas ref={canvasRef} role="img" aria-label={label} className={className} />
}
