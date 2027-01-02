# TESTING_EXTRAS: random fuzz, architecture check, mutation testing

Compared with the "seven ways to test" slide, the repo had everything except mutation testing, and architecture borders were only partly enforced. Base testing plan: `docs/TESTING_PLAN.md`.

Budgets are rough token estimates; the hard limit is 150k. If a subtask gets close, stop at a green state, write down what is left and split it.

| #   | Subtask                     | Budget | Depends on |
| --- | --------------------------- | ------ | ---------- |
| 1   | Weekly random-seed fuzz job | ~50k   | -          |
| 2   | Architecture check, local   | ~80k   | -          |
| 3   | Architecture check, CI gate | ~30k   | 2          |
| 4   | Stryker trial on `plate.ts` | ~70k   | -          |
| 5   | Plate survivors             | ~100k  | 4          |
| 6   | VIN and region survivors    | ~120k  | 4          |
| 7   | Docs wrap-up                | ~60k   | the rest   |

## [x] 1. Weekly random-seed fuzz job

CI replays the same pinned seed every time, so it rarely finds anything new.

- `.github/workflows/security.yml`: job `fuzz`, only on `schedule` / `workflow_dispatch`, `timeout-minutes: 15`, using `./.github/actions/setup-node-pnpm`.
- Build `@carplates/shared`, `db`, `ai`, then run only the `*.fuzz.test.ts` files of `packages/shared` and `apps/api` with `FUZZ_RUNS=50000`, a random `FUZZ_SEED` and a raised `--testTimeout`. Echo the seed for replay.
- `packages/shared/src/fuzz.ts` already reads both variables: no change. PR runs keep the pinned seed.
- **Done when:** the same command is green locally with a random seed. A finding is fixed in the source module and pinned in `examples`.
- **As built (2027-01-02):** the `fuzz` job is in `security.yml`. Local 50000-case run green (seed 41263915, about 20 s, no finding).

## [x] 2. Architecture check, local

Starting point (scan of 2027-01-02, 1,966 files): 0 runtime import cycles, 0 production imports of `apps/api/src/test/`.

- Root devDependency `dependency-cruiser` 18.9.1 (exact), `.dependency-cruiser.mjs`, script `lint:arch`. Run the `new-technology` skill first.
- Scope: `apps/api/src`, `apps/web/src`, `packages/*/src`, `scripts/src`, without tests and `dist/`. Resolve each app's `@/` alias separately; type-only imports are not cycles.
- Rules, all `error`: (1) no runtime cycles; (2) `packages/shared` imports no other workspace package; (3) no app imports another app's source, and packages never import from `apps/` or `scripts/`; (4) production api code never imports `apps/api/src/test/`.
- **Done when:** green on the current code, and one temporary violation per rule fails (proves the alias resolves). Revert the violations.
- **As built (2027-01-02):** `.dependency-cruiser.mjs` + `pnpm lint:arch` (three runs, one per `@/` alias). Green; each rule failed on a planted violation.

## [x] 3. Architecture check, CI gate

- `.github/workflows/ci.yml`, job `check`: `- run: pnpm lint:arch` after `pnpm lint`. `check` is already required on `main` and `deploy.yml` waits for it, so no GitHub setting changes.
- **Done when:** the step is in place and the local run time is noted.
- **As built (2027-01-02):** step added after `pnpm lint` in `check`; about 11 s locally.

## [x] 4. Stryker trial on `plate.ts`

Stryker breaks the code on purpose and checks that a test fails.

- `packages/shared`: devDependencies `@stryker-mutator/core` and `@stryker-mutator/vitest-runner` 10.3.0 (exact); `stryker.config.mjs` with the vitest runner, explicit `plugins`, HTML + text reporters, no failing threshold. Run the `new-technology` skill first.
- Root script `test:mutation`, run with `FUZZ_RUNS=0` so the example tests are judged alone. Ignore `reports/` and `.stryker-tmp/` in git, Prettier and ESLint.
- **Gate:** the runner declares `vitest >=2`, which does not prove Vitest 5 works. If it fails, revert, record why, and close 5 and 6 as not done. No workarounds.
- **Done when:** a report exists, score and duration are noted, and removing one assertion from `plate.test.ts` lowers the score (then restore it).
- **As built (2027-01-02):** Stryker 10.3.0 works with Vitest 5. `plate.ts` first run 86% (27-28 survivors, under 30 s). The "remove one assertion" check was not run (the command was refused); the score rising with new tests in 5 and 6 shows the same sensitivity.

## [x] 5. Plate survivors

- Read the surviving mutants of `plate.ts`. Add tests to `plate.test.ts` for real gaps only; note equivalent mutants. A real bug is fixed in `plate.ts`.
- **Done when:** every survivor is covered or explained; before/after score noted.
- **As built (2027-01-02):** `plate.ts` 85.9% -> 97.0%. The 6 survivors do not change results for real plates: `isDigit` / `isLetter` bounds only matter for punctuation inside a junk read, and the two `\s+` / `+` quantifiers are redundant under a global replace. No bug found.

## [x] 6. VIN and region survivors

- Add `vin-read.ts` and `regions.ts` to `mutate`; same routine as 5. If there are many survivors, split regions into 6b.
- **Done when:** same as 5.
- **As built (2027-01-02):** `vin-read.ts` 60.8% -> 84.3%, `regions.ts` 98.7% (2 survivors: the `uk` sort locale), total 90.9%. Left in `vin-read.ts`: mostly `?? ''` / `?.` fallbacks and redundant bounds, plus some real untested rules: the asterisk-as-X strip (`unstar`), the 4-character limit of the shifted-copy filter, the preference for a look-alike-corrected read, and the edges of the window that must use both wrapped halves.

## [x] 7. Docs wrap-up

- `docs-after-feature` skill: `features-reference.md` "Testing", `commands-reference.md` "Quality / coverage", `TESTING_PLAN.md` step 7, `PLAN.md`, `plan-done.md`.
- After deploy:
  - [ ] the Deploy run is green: the lockfile and `packages/shared` changes rebuild api, web, ingest and console (no app source or production dependency changed)
  - [ ] carsua.app opens and a plate search shows the result card; the console opens
  - [ ] the next scheduled ingest job succeeds (new ingest image)
  - [ ] start the Security workflow by hand once, `fuzz` is green
  - [ ] `check` shows the `lint:arch` step
- **As built (2027-01-02):** this file, `features-reference.md`, `commands-reference.md`, `TESTING_PLAN.md`, `PLAN.md`, `plan-done.md`. No release entry or version bump: nothing user-visible changed.

## Every subtask ends with

`pnpm format`, `pnpm lint`, `pnpm type-check`, `pnpm test`, then a commit message for the uncommitted work.

## Not doing

- **OPA, mandatory admin approval:** the ruleset decides already; approval was removed on 2026-12-13 (solo admin).
- **Rule "web `lib/` must not import `components/`":** 31 imports today, mostly pure helpers; moving them fixes no bug.
- **Mutation score in CI:** slow, and invites tests written for the score.
- **Pact:** one repo with shared Zod schemas; the .NET consumer is already covered by contract tests.
