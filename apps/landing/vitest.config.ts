import { defineConfig } from 'vitest/config'

// Pure modules only (env, loaders' mapping, blocks renderer, i18n helpers): nothing here imports `astro:*`.
export default defineConfig({
  test: { name: 'landing', environment: 'node', include: ['src/**/*.test.{ts,tsx}'] }
})
