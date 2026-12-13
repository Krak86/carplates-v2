/**
 * webServer for Playwright: prepares the dedicated test DB (same guard + migrations + synthetic seed as `pnpm test:int`),
 * then boots the built api, which also serves `apps/web/dist`. Run by Node's type stripping, hence the `.ts` import.
 */
import { fileURLToPath, pathToFileURL } from 'node:url'

import { seedE2eSession } from '../../apps/api/src/test/e2e-session.ts'
import setup, { testDatabaseUrl } from '../../apps/api/src/test/int-setup.ts'

await setup()
await seedE2eSession(testDatabaseUrl()) // a signed-in user for the a11y spec (e2e/fixtures/auth.ts)

const webDist = fileURLToPath(new URL('../../apps/web/dist', import.meta.url))
const port = process.env.E2E_PORT ?? '3217'

Object.assign(process.env, {
  NODE_ENV: 'development', // production demands real mail/DB secrets (env.ts); the e2e api is local only
  PORT: port,
  DATABASE_URL: testDatabaseUrl(),
  WEB_DIST_DIR: webDist,
  PUBLIC_SITE_URL: `http://localhost:${port}`,
  THROTTLE_DISABLED: 'true',
  // NHTSA is a live third party: point it at a closed local port so its blocks fail fast (502, section hides) instead of flaking on the network.
  NHTSA_BASE_URL: 'http://127.0.0.1:1',
  RACE_RACE_IDLE_SECONDS: process.env.RACE_RACE_IDLE_SECONDS ?? '10', // the parked-player kick takes 10 s, not 45
  RACE_FINISH_KM: process.env.RACE_FINISH_KM ?? '0.1', // the racer e2e finishes a race in seconds, not after 10 km
  NHTSA_SAFETY_RATINGS_BASE_URL: 'http://127.0.0.1:1'
})

await import(pathToFileURL(fileURLToPath(new URL('../../apps/api/dist/main.js', import.meta.url))).href) // side effect: listens
