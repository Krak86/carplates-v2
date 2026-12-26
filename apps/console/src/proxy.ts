import { getSessionCookie } from 'better-auth/cookies'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

/** Optimistic gate only (a cookie exists): the real session check is `getSessionUser()` in the page and in every Server Action. */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next()
  return NextResponse.redirect(new URL('/sign-in', request.url))
}

export const config = {
  matcher: ['/((?!api/auth|sign-in|_next/static|_next/image|favicon.ico|icon.png|apple-icon.png).*)']
}
