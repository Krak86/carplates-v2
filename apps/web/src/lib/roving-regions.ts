import { useState } from 'react'
import type { FocusEvent, KeyboardEvent } from 'react'

/** Attribute that marks a map shape as one stop of the roving group. */
export const REGION_KEY_ATTR = 'data-region-key'

export type Direction = 'left' | 'right' | 'up' | 'down'

export type RegionPoint = { key: string; x: number; y: number }

const ARROWS: Record<string, Direction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down'
}

/** The region nearest to `from` in a direction: forward distance plus twice the sideways drift; null at the edge. */
export function pickNeighbor(points: readonly RegionPoint[], from: string, dir: Direction): string | null {
  const origin = points.find(p => p.key === from)
  if (!origin) return null
  let best: { key: string; score: number } | null = null
  for (const p of points) {
    if (p.key === from) continue
    const dx = p.x - origin.x
    const dy = p.y - origin.y
    const forward = dir === 'right' ? dx : dir === 'left' ? -dx : dir === 'down' ? dy : -dy
    const side = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx)
    if (forward <= 0) continue
    const score = forward + 2 * side
    if (!best || score < best.score) best = { key: p.key, score }
  }
  return best?.key ?? null
}

/**
 * One Tab stop for a map made of many shapes (WCAG 2.1.1): arrows move to the nearest shape in that direction,
 * Home / End jump to the first / last. Shapes carry `data-region-key` and `tabIndex={tabIndexFor(key)}`; put
 * `onKeyDown` and `onFocus` on their common container.
 */
export function useRovingRegions(keys: readonly string[], preferred?: string | null) {
  const [active, setActive] = useState<string | null>(null)
  const current = active && keys.includes(active) ? active : preferred && keys.includes(preferred) ? preferred : keys[0]

  const onKeyDown = (e: KeyboardEvent<Element>): void => {
    const dir = ARROWS[e.key]
    const isEdge = e.key === 'Home' || e.key === 'End'
    if (!dir && !isEdge) return
    const target = (e.target as Element).closest(`[${REGION_KEY_ATTR}]`)
    if (!target) return
    const nodes = [...e.currentTarget.querySelectorAll(`[${REGION_KEY_ATTR}]`)]
    const points = nodes.flatMap(node => {
      const rect = node.getBoundingClientRect()
      const key = node.getAttribute(REGION_KEY_ATTR)
      return key ? [{ key, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }] : []
    })
    const from = target.getAttribute(REGION_KEY_ATTR) ?? ''
    const next = dir ? pickNeighbor(points, from, dir) : (points[e.key === 'Home' ? 0 : points.length - 1]?.key ?? null)
    e.preventDefault()
    if (!next) return
    setActive(next)
    const node = nodes.find(n => n.getAttribute(REGION_KEY_ATTR) === next)
    if (node instanceof HTMLElement || node instanceof SVGElement) node.focus()
  }

  const onFocus = (e: FocusEvent<Element>): void => {
    const key = (e.target as Element).closest?.(`[${REGION_KEY_ATTR}]`)?.getAttribute(REGION_KEY_ATTR)
    if (key) setActive(key)
  }

  return { tabIndexFor: (key: string): 0 | -1 => (key === current ? 0 : -1), onKeyDown, onFocus }
}
