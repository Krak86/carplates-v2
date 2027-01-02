// Mutation testing: `pnpm test:mutation` (local only, docs/testing-extras-plan.md). Stryker changes the code on purpose
// and reports the changes that no test notices. No failing threshold: the report is for reading.
import process from 'node:process'

// The fuzz suites are off here, so the example tests are judged alone (set in code: an inline env prefix fails on Windows).
process.env.FUZZ_RUNS = '0'

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  plugins: ['@stryker-mutator/vitest-runner'],
  testRunner: 'vitest',
  mutate: ['src/plate.ts', 'src/vin-read.ts', 'src/regions.ts'],
  reporters: ['clear-text', 'html', 'progress']
}
