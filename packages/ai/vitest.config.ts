import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'ai',
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // The model test downloads / loads ~120 MB of weights on the first run.
    testTimeout: 300_000,
    hookTimeout: 300_000
  }
})
