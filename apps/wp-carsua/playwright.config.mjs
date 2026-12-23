import process from 'node:process'

import { defineConfig, devices } from '@playwright/test'

// Not the port of `npm run playground`: the tests must never reuse a server that lacks the stub.
const BASE_URL = 'http://127.0.0.1:9401'
const isCI = !!process.env.CI

// WordPress from blueprint.json with the unpacked plugin zip (`npm run build && npm run zip` first) and the carsua API stub.
export default defineConfig({
  testDir: 'tests/e2e',
  // One Playground site, shared by every test.
  workers: 1,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: BASE_URL,
    locale: 'en-US',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: [
      'wp-playground-cli server --wp=7.2 --php=8.3 --port=9401 --blueprint=blueprint.json',
      '--mount-dir ./dist/unpacked/carsua /wordpress/wp-content/plugins/carsua',
      '--mount-dir ./tests/playground /wordpress/wp-content/mu-plugins'
    ].join(' '),
    // Not `url`: the auto-login redirects a client without cookies forever. A busy port never prints this line.
    wait: { stdout: /WordPress is running on http:\/\/127\.0\.0\.1:9401/ },
    // The first start downloads WordPress.
    timeout: 300_000,
    stdout: 'pipe',
    stderr: 'pipe'
  }
})
