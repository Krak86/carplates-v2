import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vitest/config'

// Pure modules only (env, helpers): nothing here imports `next/*`.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { name: 'console', environment: 'node', include: ['src/**/*.test.{ts,tsx}'] }
})
