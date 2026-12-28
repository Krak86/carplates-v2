---
paths:
  - 'apps/**'
  - 'packages/**'
  - 'scripts/**'
  - 'e2e/**'
---

# TypeScript code (every JS/TS app)

- **A literal union + its runtime list: derive one** (`as const` array + `(typeof XS)[number]`). **`DEFAULT_*` stay explicit, never `LIST[0]`.**
- URLs / env vars live in one module (`apps/web/src/lib/api.ts`, `apps/api/src/env.ts`). Remove unused code.
- Zod for **all** cross-boundary data (API responses, env, CSV rows, route params); `?.` / `??` for anything that crossed one.
- Tests: colocated `*.test.ts(x)`; Vitest 5 (`vi.*`, never Jest APIs; `vitest run`, not watch).
