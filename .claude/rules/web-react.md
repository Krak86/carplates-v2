---
paths:
  - 'apps/web/**'
---

# apps/web (React)

- `apps/web` uses `@/` imports (no relative `.js`).
- Statics → `feature/helpers.ts` + `feature/types.ts`; side effects / data fetching → a `use-[feature]-actions.ts` hook.
- **i18n: per-language lazy packs** (`i18n/packs.ts`; read `docs/features-reference.md` "Language dictionaries" first; `packs.test.ts` enforces pack `owners`/`keep`). Routes load packs via `lazyWithPacks`; a language with gaps needs a `DELTAS` entry; tests `await i18nReady`, never `import '@/i18n'`.
- **Zod `jitless`**: `@/lib/zod-config` stays the first import of `main.tsx`, own chunk (else CSP `eval`).
- **Offline / PWA**: editing `schemas.ts` discards saved offline data; contracts in their own file (`vdb.ts`, `rdw.ts`, `account.ts`, `fx.ts`)
  don't - new fields there are `.nullable().optional()`. A new offline-capable `/api/*` query goes into `lib/offline-cache.ts`.
- **Third-party `<iframe>`: always `sandbox={EMBED_SANDBOX}` + `referrerPolicy`** (`lib/iframe-sandbox.ts`); `target="_blank"` links need `rel` (lint-enforced, use `ExternalLink`).
- URLs live in `apps/web/src/lib/api.ts`.
- Below-the-fold sections, new routes: see the `new-public-route` skill.
- UI strings use "-" not an em dash.

## Performance (React Compiler)

- **Derive during render** when computable from props/state - no `useState` + `useEffect` pair.
- Effects are for external systems (localStorage, DOM, SDKs) only. **No synchronous `setState` in an effect body** and **no ref
  reads/writes during render** (both lint rules are off - enforce by hand). A `setTimeout` effect returns `clearTimeout`.
- Write values/functions plain (the compiler memoizes). Keep `useMemo`/`useCallback` only for narrower deps, imperative consumers
  or compiler-skipped components - and then with complete deps (`preserve-manual-memoization` is an error).
- `!!value` for a positive check; props type is `Props`; `type` over `interface`.
