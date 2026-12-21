import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vitest/config'

// Pure modules only (env, loaders' mapping, blocks renderer, i18n helpers): nothing here imports `astro:*`.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { name: 'landing', environment: 'node', include: ['src/**/*.test.{ts,tsx}'] }
})
