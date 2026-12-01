import { defineConfig, devices } from '@playwright/test'

const PORT = 3217
const BASE_URL = `http://127.0.0.1:${PORT}`
const isCI = !!process.env.CI

// Runs the production build (api serves the SPA) on the dedicated `carplates_test` DB with the synthetic seed.
// Build first: `pnpm build && pnpm e2e` (docs/TESTING_PLAN.md step 4).
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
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
