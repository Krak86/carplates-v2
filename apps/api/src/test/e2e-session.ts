/**
 * A signed-in user for the Playwright e2e run (`e2e/`): one `app.users` row plus one long-lived `app.sessions` row whose token is
 * fixed, so the browser fixture can set the `carsua_sid` cookie without a login flow. Only `e2e/scripts/start-server.ts` calls it,
 * after `setup()` has asserted the DB is `carplates_test`; the token is worthless anywhere else.
 */
import { createHash } from 'node:crypto'

import { Pool } from 'pg'

// Mirrors `auth/session-cookie.ts` (`SESSION_COOKIE`, `hashSessionToken`); not imported because Node's type stripping (run by
// `e2e/scripts/start-server.ts`) cannot resolve this repo's `.js`-suffixed relative imports to `.ts` files.
export const E2E_SESSION_COOKIE = 'carsua_sid'
const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex')
export const E2E_SESSION_TOKEN = 'e2e-test-session-token-not-a-secret-0001'
export const E2E_USER_EMAIL = 'e2e-user@example.test'
const E2E_USER_ID = '00000000-0000-4000-8000-0000000000e2'
const SESSION_DAYS = 30

export async function seedE2eSession(databaseUrl: string): Promise<void> {
  const pool = new Pool({ connectionString: databaseUrl })
  try {
    await pool.query(
      `INSERT INTO app.users (id, email, name, role, lang) VALUES ($1, $2, 'E2E User', 'user', 'en')
       ON CONFLICT (id) DO UPDATE SET deletion_scheduled_at = NULL`,
      [E2E_USER_ID, E2E_USER_EMAIL]
    )
    await pool.query(
      `INSERT INTO app.sessions (token_hash, user_id, user_agent, method, expires_at, auth_at, last_seen_at)
       VALUES ($1, $2, 'e2e', 'e2e', now() + make_interval(days => $3), now(), now())
       ON CONFLICT (token_hash) DO UPDATE SET expires_at = EXCLUDED.expires_at, auth_at = now()`,
      [hashToken(E2E_SESSION_TOKEN), E2E_USER_ID, SESSION_DAYS]
    )
  } finally {
    await pool.end()
  }
}
