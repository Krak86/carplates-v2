import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vitest/config'

// Pure modules only (env, helpers): nothing here imports `next/*`. `server-only` is stubbed so server modules can be imported.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'server-only': fileURLToPath(new URL('./src/test/server-only.ts', import.meta.url))
    }
  },
  test: { name: 'console', environment: 'node', include: ['src/**/*.test.{ts,tsx}'] }
})
