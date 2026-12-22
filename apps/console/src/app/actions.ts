'use server'

import { updateTag } from 'next/cache'
import { draftMode, headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { checkAdmin } from '@/lib/admin-check'
import { getApiConfig } from '@/lib/api'
import { gqlMutate } from '@/lib/apollo'
import { getAuth } from '@/lib/auth'
import { CURATION_TAG, parseReviewForm, REVIEW_MUTATION, reviewResultSchema, reviewVariables } from '@/lib/curation'
import type { ReviewState } from '@/lib/curation'
import { getSessionUser } from '@/lib/session'
import { PREVIEW_PATH } from '@/lib/stories'

/** Starts the Google flow. Public by nature (nobody is signed in yet); the admin check runs in the OAuth callback. */
export async function signInWithGoogle(): Promise<void> {
  const { url } = await getAuth().api.signInSocial({
    body: { provider: 'google', callbackURL: '/', errorCallbackURL: '/sign-in' },
    headers: await headers()
  })
  redirect(url ?? '/sign-in?error=sign_in_failed')
}

/** Ends the session cookie. Idempotent and harmless without a session, so no further check. */
export async function signOut(): Promise<void> {
  await getAuth().api.signOut({ headers: await headers() })
  redirect('/sign-in')
}

/** Leaves Draft Mode (deletes the bypass cookie). Idempotent and harmless without a session, like `signOut`, so no further check. */
export async function exitPreview(): Promise<void> {
  const draft = await draftMode()
  draft.disable()
  redirect(PREVIEW_PATH)
}

/**
 * Approves or rejects one wiki photo candidate (the curation page). Authenticates and authorizes **inside** itself, like every
 * Server Action: the session cookie, then a fresh `/api/admin/check` (the stateless session cannot be revoked, so an admin removed
 * in the API stops here at once). The form is `safeParse`d; the write carries the session email as `actingEmail` for the audit.
 * Failures come back as a generic message (never the cause); success expires the queue so the next render drops the photo.
 */
export async function reviewCandidate(_previous: ReviewState, formData: FormData): Promise<ReviewState> {
  const user = await getSessionUser()
  if (!user) redirect('/sign-in')
  if ((await checkAdmin(user.email, getApiConfig())) !== 'admin') return { error: 'You are not allowed to do this.' }

  const input = parseReviewForm(formData)
  if (!input) return { error: 'The form is not valid. Reload the page and try again.' }

  try {
    await gqlMutate({
      mutation: REVIEW_MUTATION,
      schema: reviewResultSchema,
      variables: reviewVariables(input),
      actingEmail: user.email
    })
  } catch (error) {
    console.error('console review failed:', error instanceof Error ? error.message : 'unknown error')
    return { error: 'Could not save the decision. The photo may be gone: reload the page.' }
  }
  updateTag(CURATION_TAG)
  return { error: null }
}
