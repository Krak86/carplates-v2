import type { BrowserContext } from '@playwright/test'

import { E2E_SESSION_COOKIE, E2E_SESSION_TOKEN } from '../../apps/api/src/test/e2e-session.ts'

/** Signs the context in as the e2e user seeded by `e2e/scripts/start-server.ts` (test DB only): sets the httpOnly session cookie. */
export async function signIn(context: BrowserContext, baseURL: string): Promise<void> {
  await context.addCookies([{ name: E2E_SESSION_COOKIE, value: E2E_SESSION_TOKEN, url: baseURL, httpOnly: true }])
}
