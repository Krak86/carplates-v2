'use client'

import { useActionState } from 'react'

import { reviewCandidate } from '@/app/actions'
import { Button } from '@/components/ui/button'
import type { CurationCandidate, ReviewState } from '@/lib/curation'

const IDLE: ReviewState = { error: null }

/**
 * Approve / reject one candidate. Only the key and the decision travel; the Server Action authenticates and re-validates
 * them. On success the action expires the queue and the page re-renders without this photo.
 */
export function ReviewForm({ candidate }: { candidate: Pick<CurationCandidate, 'brand' | 'model' | 'title'> }) {
  const [state, action, pending] = useActionState(reviewCandidate, IDLE)
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="brand" value={candidate.brand} />
      <input type="hidden" name="model" value={candidate.model} />
      <input type="hidden" name="title" value={candidate.title} />
      <div className="flex gap-2">
        <Button type="submit" name="decision" value="approved" variant="outline" size="sm" disabled={pending}>
          Approve
        </Button>
        <Button type="submit" name="decision" value="rejected" variant="destructive" size="sm" disabled={pending}>
          Reject
        </Button>
        {pending ? <span className="text-muted-foreground self-center text-xs">Saving...</span> : null}
      </div>
      {state.error ? (
        <p role="alert" className="text-destructive text-xs">
          {state.error}
        </p>
      ) : null}
    </form>
  )
}
