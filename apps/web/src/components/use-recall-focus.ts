import { useEffect, useState } from 'react'

import { recallRowId } from '@/components/RdwRecalls.helpers'
import type { RecallFocus, RecallHitTarget } from '@/components/RdwRecalls.helpers'
import { scrollElementIntoView } from '@/lib/share-section'

/** Lets the market group finish its 300 ms open animation (and the list its expansion) before the row is measured. */
export const RECALL_JUMP_DELAY_MS = 350
export const RECALL_HIGHLIGHT_MS = 2500

/**
 * "Show in list" for the Recalls block: `show(target)` records the request; the lists open their group / expand past the
 * preview from `focus` (derived in render), then this hook opens the row's `<details>`, scrolls to it and keeps
 * `highlightedId` set for a moment. A target missing from the lists is a no-op.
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
    const jump = setTimeout(() => {
      const el = document.getElementById(row)
      if (!el) return
      el.querySelector('details')?.setAttribute('open', '')
      scrollElementIntoView(el)
    }, RECALL_JUMP_DELAY_MS)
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
