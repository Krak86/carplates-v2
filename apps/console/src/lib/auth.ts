import 'server-only'

import { betterAuth } from 'better-auth'
import { nextCookies } from 'better-auth/next-js'

import { admitUser } from '@/lib/admission'
import { checkAdmin } from '@/lib/admin-check'
import { getEnv } from '@/lib/env'

/** Session life, also the lifetime of the encrypted cookie: no refresh, so an admin signs in again (and is re-checked) every 8 hours. */
const SESSION_SECONDS = 60 * 60 * 8

function createAuth() {
  const env = getEnv()
  return betterAuth({
    appName: 'Cars UA console',
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    // No `database`: Better Auth runs stateless. The session lives only in an encrypted (JWE) cookie.
    socialProviders: {
      google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, prompt: 'select_account' }
    },
    session: {
      expiresIn: SESSION_SECONDS,
      cookieCache: { enabled: true, maxAge: SESSION_SECONDS, strategy: 'jwe', refreshCache: false }
    },
    // The OAuth state rides in a cookie; the provider's tokens are not kept (the console never calls Google again).
    account: { storeStateStrategy: 'cookie', storeAccountCookie: false },
    user: {
      // Runs in the OAuth callback before a user or session exists; a refusal redirects to the error URL with no session cookie.
      validateUserInfo: ({ user }) =>
        admitUser(user, email => checkAdmin(email, { apiUrl: env.API_URL, serviceToken: env.CONSOLE_SERVICE_TOKEN }))
    },
    plugins: [nextCookies()] // keep last: lets Server Actions set cookies
  })
}

let auth: ReturnType<typeof createAuth> | undefined

/** Built on first use so `next build` does not need the secrets. Holds config only, never request data. */
export function getAuth() {
  auth ??= createAuth()
  return auth
}
