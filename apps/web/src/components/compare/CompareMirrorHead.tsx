import type { CSSProperties, ReactNode } from 'react'

import { cn } from '@/lib/cn'

import { SIDE_ALIGN } from './mirror'
import { SIDE_COLOR } from './visuals'

type Names = readonly [string, string]

const underline = (side: 0 | 1): CSSProperties => ({ borderBottom: `3px solid ${SIDE_COLOR[side]}` })

/** Column heads of a mirrored table: car A | measure | car B. Rows are `<td> <th scope="row"> <td>`. */
export default function CompareMirrorHead({ names, middle }: { names: Names; middle: string }): ReactNode {
  const head = (side: 0 | 1): ReactNode => (
    <th scope="col" className={cn('pb-1 font-semibold break-words', SIDE_ALIGN[side])} style={underline(side)}>
      {names[side]}
    </th>
  )
  return (
    <>
      <colgroup>
        <col className="w-[35%]" />
        <col className="w-[30%]" />
        <col className="w-[35%]" />
      </colgroup>
      <thead>
        <tr>
          {head(0)}
          <th scope="col">
            <span className="sr-only">{middle}</span>
          </th>
          {head(1)}
        </tr>
      </thead>
    </>
  )
}

/** The two car names over blocks that are not tables; every value under them repeats its name for screen readers. */
export function SideNames({ names }: { names: Names }): ReactNode {
  return (
    <div className="mb-2 grid grid-cols-2 text-base font-semibold" aria-hidden>
      {([0, 1] as const).map(side => (
        <span key={side} className={cn('pb-1 break-words', SIDE_ALIGN[side])} style={underline(side)}>
          {names[side]}
        </span>
      ))}
    </div>
  )
}
