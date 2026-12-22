'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { getAuth } from '@/lib/auth'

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
