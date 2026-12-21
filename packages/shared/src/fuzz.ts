import { z } from 'zod'

/**
 * Settings for the property-based `*.fuzz.test.ts` files (fast-check) in `packages/shared` and `apps/api`.
 * Test-only: no runtime code imports this module, and it does not import fast-check itself. The environment is an argument
 * because the package build has no Node types: a fuzz test calls `readFuzzSettings(process.env)` and passes
 * `{ numRuns, seed }` to `fc.assert`, gating its suite on `enabled`.
 *
 * - `FUZZ_RUNS`: cases per property (default 1000). `0` is the kill switch: every fuzz suite is skipped.
 * - `FUZZ_SEED`: fast-check seed (default pinned, so CI is reproducible). Use a random one for a local hunt and pin a
 *   failing case as an `examples` entry together with its fix (docs/pentest-lab.md "Fuzzing").
 */
export const DEFAULT_FUZZ_RUNS = 1000
export const DEFAULT_FUZZ_SEED = 20261221

export type FuzzSettings = { enabled: boolean; numRuns: number; seed: number }

const nonNegativeInt = (value: string | undefined, fallback: number): number =>
  // `||`: an empty variable counts as unset (it would otherwise coerce to 0 and switch the suite off by accident).
  z.coerce
    .number()
    .int()
    .nonnegative()
    .catch(fallback)
    .parse(value || fallback)

export function readFuzzSettings(env: Readonly<Record<string, string | undefined>>): FuzzSettings {
  const numRuns = nonNegativeInt(env.FUZZ_RUNS, DEFAULT_FUZZ_RUNS)
  return { enabled: numRuns > 0, numRuns, seed: nonNegativeInt(env.FUZZ_SEED, DEFAULT_FUZZ_SEED) }
}
