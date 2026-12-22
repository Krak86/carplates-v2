---
paths:
  - 'apps/**'
  - 'packages/**'
  - 'scripts/**'
  - 'e2e/**'
---

# Imports (every JS/TS app)

- **Order**: external packages (node builtins, third-party, `@carplates/*` workspace packages) → **one blank line** → internal (own code) → styles / position-sensitive side-effect imports. Lint: `import-rules/no-external-after-internal` (`eslint-rules/import-order.mjs`, autofixes the blank line; `eslint --fix`). `apps/admin-ng` uses `import-x/order` for the same result.
- **Internal = `@/` (= the app's `src`)** in `apps/web`, `apps/admin-ng`, `apps/api`, `apps/landing`; `apps/admin-vue` uses the same `@/` (create-vue's alias). In the app's own folder `./sibling` is fine; `../` is not (`no-restricted-imports`; web/admin-ng error, api/landing warn).
- **api and landing migrate file by file**: new files use `@/`; **when you edit a file, convert its `../` imports and fix its import block** (no bulk rewrites). api keeps the `.js` suffix on `@/…/x.js`; `tsc-alias` rewrites `dist/` in the build, `tsx` and Vitest resolve the alias themselves.
- **Relative only, grouping still applies**: `apps/cms` (Strapi compiles the server with plain `tsc` and nothing rewrites an alias, so `@/` would fail at runtime), `packages/*` and `scripts/` (other apps consume them as source, where `@/` would resolve to the consumer's `src`). Files `e2e/` imports (`apps/api/src/test/e2e-session.ts`, `int-setup.ts`) must not use `@/` either.
- A new alias needs the same three places: `tsconfig.json` `paths`, the bundler or test runner (`vitest` `resolve.alias`, Vite/Astro read `paths` themselves), and for compiled Node code a rewrite step.
