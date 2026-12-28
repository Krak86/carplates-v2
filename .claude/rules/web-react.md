---
paths:
  - 'apps/web/**'
---

# apps/web (React)

- `apps/web` uses `@/` imports (no relative `.js`); import order and grouping: `ts-imports.md`.
- Statics → `feature/helpers.ts` + `feature/types.ts`; side effects / data fetching → a `use-[feature]-actions.ts` hook.
- **i18n: per-language lazy packs** (`i18n/packs.ts`; read `docs/features-reference.md` "Language dictionaries" first; `packs.test.ts` enforces pack `owners`/`keep`). Routes load packs via `lazyWithPacks`; a language with gaps needs a `DELTAS` entry; tests `await i18nReady`, never `import '@/i18n'`.
- **Zod `jitless`**: `@/lib/zod-config` stays the first import of `main.tsx`, own chunk (else CSP `eval`).
- **Offline / PWA**: editing `schemas.ts` discards saved offline data; contracts in their own file (`vdb.ts`, `rdw.ts`, `account.ts`, `fx.ts`)
  don't - new fields there are `.nullable().optional()`. A new offline-capable `/api/*` query goes into `lib/offline-cache.ts`.
- **Third-party `<iframe>`: always `sandbox={EMBED_SANDBOX}` + `referrerPolicy`** (`lib/iframe-sandbox.ts`); `target="_blank"` links need `rel` (lint-enforced, use `ExternalLink`).
- URLs live in `apps/web/src/lib/api.ts`.
- File size: pre-check with `shrinkImage(file, UPLOAD_LIMITS.<kind>)` / `checkUploadSize` from `@carplates/shared`, no local byte constants.
- Below-the-fold sections, new routes: see the `react-new-public-route` skill.
- UI strings use "-" not an em dash.

## Performance (React Compiler)

- **Derive during render** when computable from props/state - no `useState` + `useEffect` pair.
- Effects are for external systems (localStorage, DOM, SDKs) only. **No synchronous `setState` in an effect body** and **no ref
  reads/writes during render** (both are lint errors: `react-hooks/set-state-in-effect`, `react-hooks/refs`). Update a "latest value" ref in an effect, not in render. An effect that really syncs with an external system (camera restart, router) may keep one `// eslint-disable-next-line react-hooks/set-state-in-effect -- <reason>`. A `setTimeout` effect returns `clearTimeout`.
- Write values/functions plain (the compiler memoizes). Keep `useMemo`/`useCallback` only for narrower deps, imperative consumers
  or compiler-skipped components - and then with complete deps (`preserve-manual-memoization` is an error).
- `!!value` for a positive check; props type is `Props`; `type` over `interface`.

## Library skills (vendored, `docs/vendored-skills.md`) - these rules win

- `vercel-react-best-practices` (waterfalls, bundle size, rendering, JS micro-rules; Next/RSC and manual-memo rules removed) and `vercel-react-composition-patterns`. **React Compiler wins on memoization**; use `React.lazy` / `lazyWithPacks`, not `next/dynamic`.
- `react-router`: apps/web is **Declarative mode** (`<BrowserRouter>` in `main.tsx`); do not apply Framework/Data-mode patterns (loaders, actions, `createBrowserRouter`). The skill reads the docs shipped in `node_modules/react-router/docs`.
- `transformers-js` skill (`apps/web` OPUS-MT translation + Depth Anything: `lib/local-translate.ts`, `lib/hero-depth.worker.ts`; `packages/ai` embedder): web models download on-device into Cache Storage `transformers-cache` (`lib/local-models.ts` flags and clear path must stay in sync); the API embedder is `localOnly` (read-only container, no Hugging Face access: keep `env.allowRemoteModels = false`). Never add the skill's CDN `<script type="module">` import (CSP, pins); call `dispose()` on pipelines you create.
- TanStack Table 9 ships its own version-pinned skills: read `node_modules/@tanstack/react-table/skills/*/SKILL.md` before changing a table. Do not run `@tanstack/intent install` (it installs hooks and edits CLAUDE.md).
- `playwright-cli` complements the chrome-devtools MCP for browser checks; on Windows run `npx @playwright/cli`.
- **Vite 8 gotchas** (adapted from claudiocebpaz/vite-react-best-practices, unvetted single author, verify against the Vite 8 docs before relying on them): `vite build` does not type-check (`pnpm type-check`); a CJS `default` import can resolve to `module.exports` under Rolldown (use named imports); `build.commonjsOptions` is a no-op and `optimizeDeps.esbuildOptions` is deprecated (`rolldownOptions`); an open tab can request a chunk a new deploy deleted: `apps/web` handles `vite:preloadError` with one guarded reload (`lib/preload-error.ts`, installed in `main.tsx`).
