import { useMutation, useQueryClient } from '@tanstack/vue-query'

import type { Make } from '@/lib/makes'
import { cmsKeys } from '@/lib/query-keys'
import { buildStoryDraft, createStoryDraft } from '@/lib/story-draft'

/**
 * Creates the prefilled draft of a make. On success every `cms` query is invalidated (the brand slugs, so the gap disappears, and
 * the counts and lists, which have one more draft); the returned promise keeps the mutation pending until they have refetched.
 */
export function useCreateStoryDraft() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (make: Make) => createStoryDraft(buildStoryDraft(make)),
    onSuccess: () => client.invalidateQueries({ queryKey: cmsKeys.all })
  })
}
