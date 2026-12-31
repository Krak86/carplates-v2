import type { ReactNode } from 'react'

import { cn } from '@/lib/cn'

export default function Chevron({ open }: { open: boolean }): ReactNode {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={cn(
        'size-3 shrink-0 transition-transform duration-300 motion-reduce:transition-none',
        open && 'rotate-90'
      )}
    >
      <path d="M5 3l6 5-6 5" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  )
}
