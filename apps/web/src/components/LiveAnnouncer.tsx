import type { ReactNode } from 'react'

import { useAnnouncerStore } from '@/store/announcer-store'

const REPEAT_MARK = String.fromCodePoint(0xa0)

/**
 * The single polite live region for route titles and search state (WCAG 4.1.3). Always mounted (a region added with
 * its text is often not announced); a trailing no-break space on every other message makes a repeated text change.
 */
export default function LiveAnnouncer(): ReactNode {
  const text = useAnnouncerStore(s => s.text)
  const seq = useAnnouncerStore(s => s.seq)
  return (
    <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
      {text ? (seq % 2 ? text : text + REPEAT_MARK) : ''}
    </div>
  )
}
