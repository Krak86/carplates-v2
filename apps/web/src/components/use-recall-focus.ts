import { useEffect, useState } from 'react'

import { recallRowId } from '@/components/RdwRecalls.helpers'
import type { RecallFocus, RecallHitTarget } from '@/components/RdwRecalls.helpers'
import { scrollElementIntoView } from '@/lib/share-section'

/** Lets the market group finish its 300 ms open animation (and the list its expansion) before the row is measured. */
export const RECALL_JUMP_DELAY_MS = 350
export const RECALL_HIGHLIGHT_MS = 2500
/** Re-check interval while the row is missing or still moving, and how long to wait for it before giving up. */
export const RECALL_JUMP_RETRY_MS = 100
export const RECALL_JUMP_GIVE_UP_MS = 2500

/**
 * "Show in list" for the Recalls block: `show(target)` records the request; the lists open their group / expand past the
 * preview from `focus` (derived in render), then this hook opens the row's `<details>`, scrolls to it and keeps
 * `highlightedId` set for a moment. The scroll waits until the row exists and has stopped moving (the group animation and
 * the list expansion can outlast the first delay, which made the first click miss). A target missing from the lists is a no-op.
 */
export function useRecallFocus(): {
  focus: RecallFocus | null
  highlightedId: string | null
  show: (target: RecallHitTarget) => void
} {
  const [focus, setFocus] = useState<RecallFocus | null>(null)
  // Nonce whose highlight has run out; the highlight itself is derived, so no state is set in an effect body.
  const [doneNonce, setDoneNonce] = useState(0)
  const nonce = focus?.nonce ?? 0
  const row = focus ? recallRowId(focus.market, focus.code) : null

  useEffect(() => {
    if (!row) return
    let jump: ReturnType<typeof setTimeout>
    let lastTop: number | null = null
    let waited = RECALL_JUMP_DELAY_MS
    const attempt = (): void => {
      const el = document.getElementById(row)
      if (el) {
        el.querySelector('details')?.setAttribute('open', '')
        const top = el.getBoundingClientRect().top + window.scrollY
        if (top === lastTop) {
          scrollElementIntoView(el)
          return
        }
        lastTop = top
      }
      if (waited >= RECALL_JUMP_GIVE_UP_MS) return
      waited += RECALL_JUMP_RETRY_MS
      jump = setTimeout(attempt, RECALL_JUMP_RETRY_MS)
    }
    jump = setTimeout(attempt, RECALL_JUMP_DELAY_MS)
    const done = setTimeout(() => setDoneNonce(nonce), RECALL_JUMP_DELAY_MS + RECALL_HIGHLIGHT_MS)
    return () => {
      clearTimeout(jump)
      clearTimeout(done)
    }
  }, [row, nonce])

  return {
    focus,
    highlightedId: nonce > doneNonce ? row : null,
    show: target => setFocus(prev => ({ ...target, nonce: (prev?.nonce ?? 0) + 1 }))
  }
}
