import { defineConfig, devices } from '@playwright/test'

const PORT = 3217
const BASE_URL = `http://127.0.0.1:${PORT}`
const isCI = !!process.env.CI

// The slow accessibility specs (axe over every page x theme, reflow, focus) run in a11y.yml via `pnpm e2e:a11y`. ci.yml sets
// E2E_SUITE=smoke to leave them out so they do not gate deploys; a plain local `pnpm e2e` runs everything.
const A11Y_SPECS = ['**/a11y*.spec.ts', '**/reflow.spec.ts', '**/dialog-focus.spec.ts']

// Runs the production build (api serves the SPA) on the dedicated `carplates_test` DB with the synthetic seed.
// Build first: `pnpm build && pnpm e2e` (docs/TESTING_PLAN.md step 4).
export default defineConfig({
  testDir: 'tests',
  testIgnore: process.env.E2E_SUITE === 'smoke' ? A11Y_SPECS : undefined,
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  // CI stays on 1 worker unless a workflow sets E2E_WORKERS (a11y.yml does: read-only axe/reflow specs on a 4-vCPU runner).
  workers: process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : isCI ? 1 : undefined,
  reporter: isCI
    ? [['github'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/report.json' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry'
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } }
  ],
  webServer: {
    command: 'node scripts/start-server.ts',
    url: `${BASE_URL}/healthz`,
    env: { E2E_PORT: String(PORT) },
    reuseExistingServer: !isCI,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe'
  }
})
