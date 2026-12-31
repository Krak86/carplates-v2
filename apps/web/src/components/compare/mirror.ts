import type { CSSProperties } from 'react'

import { SIDE_COLOR } from './visuals'

/** The mirrored layout of the compare blocks: car A reads toward the middle from the left, car B from the right. */
export const SIDE_ALIGN = ['pr-2 text-right', 'pl-2 text-left'] as const

/** The car's colour on the edge facing the middle. */
export const sideEdge = (side: 0 | 1): CSSProperties =>
  side === 0 ? { borderRight: `3px solid ${SIDE_COLOR[0]}` } : { borderLeft: `3px solid ${SIDE_COLOR[1]}` }
