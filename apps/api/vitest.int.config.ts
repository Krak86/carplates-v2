import { fileURLToPath } from 'node:url'

import { defineProject } from 'vitest/config'

// Postgres integration project: `pnpm test:int` (needs `pnpm db:up`). Kept out of the default `pnpm test`.
export default defineProject({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    name: 'api-int',
    environment: 'node',
    include: ['src/**/*.int.test.ts'],
    globalSetup: ['src/test/int-setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    fileParallelism: false
  }
})
