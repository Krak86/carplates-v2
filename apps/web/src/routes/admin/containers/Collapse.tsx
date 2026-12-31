import type { ReactNode } from 'react'

import { cn } from '@/lib/cn'

type Props = { id: string; open: boolean; children: ReactNode }

/** The height animates through the grid row; the content fades and slides on the compositor (opacity, translate). */
export default function Collapse({ id, open, children }: Props): ReactNode {
  return (
    <div
      id={id}
      inert={!open}
      className={cn(
        'grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none',
        open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
      )}
    >
      <div className="overflow-hidden">
        <div
          className={cn(
            'transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none',
            open ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'
          )}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
