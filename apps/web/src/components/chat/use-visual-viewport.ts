import { useEffect, useState } from 'react'

type Box = { height: number; top: number }

/**
 * The visible area of the page (`window.visualViewport`): it shrinks when a phone's on-screen keyboard opens and grows
 * back when it closes. `100dvh` does not follow the keyboard on Chrome Android (it overlays), and after it closes the
 * sheet kept a stale height, leaving a gap below the input. `null` = no API, so the CSS fallback (`100dvh`) applies.
 */
export function useVisualViewport(): Box | null {
  const [box, setBox] = useState<Box | null>(null)

  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = (): void => {
      // Full height again (keyboard closed): drop the override so `dvh` takes over, never a stale pixel value.
      const full = Math.abs(vv.height - window.innerHeight) < 1 && vv.offsetTop === 0
      setBox(full ? null : { height: Math.round(vv.height), top: Math.round(vv.offsetTop) })
    }
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return (): void => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])

  return box
}
