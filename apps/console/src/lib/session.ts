import 'server-only'

import { headers } from 'next/headers'
import { cache } from 'react'

import { getAuth } from '@/lib/auth'
import { parseSessionUser } from '@/lib/session-user'
import type { SessionUser } from '@/lib/session-user'

/** The signed-in admin, or `null`. Reads the request cookies, so call it behind `<Suspense>` and never inside `use cache`. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const requestHeaders = await headers() // first: request-time work must not run during prerender
  const session = await getAuth().api.getSession({ headers: requestHeaders })
  return parseSessionUser(session)
})
