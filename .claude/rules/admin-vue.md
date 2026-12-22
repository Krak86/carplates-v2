---
paths:
  - 'apps/admin-vue/**'
---

# apps/admin-vue (Vue 3.5 content admin)

Plan: `docs/stack-expansion-plan.md` Phase 4 and PLAN.md "Phase 4" steps 4.1-4.8 (read the section first). Skills: `vue-best-practices` (code), `vue-router-best-practices`, `vue-pinia-best-practices`, `vue-testing-best-practices`, `create-adaptable-composable`. **These rules win over the vendored skills.**

- Static SPA at `/admin-vue/` (`base` in `vite.config.ts`, router uses `import.meta.env.BASE_URL`), no SSR, own Vite build, never imports from `apps/web`. Shared code only through `@carplates/shared` and `packages/graphql`.
- Exact pins (no `^`/`~`), `typescript`, `vite` and `vitest` from `catalog:`. Vue 3.5 stable only (3.6 Vapor is rc). `eslint-plugin-vue` / `vue-tsc` follow the 24 h `minimumReleaseAge`: pin the newest version older than a day.
- **Always** Composition API with `<script setup lang="ts">` (`vue/block-lang` enforces `ts`); no Options API. Component names are multi-word (`vue/multi-word-component-names`); views end in `View`.
- Same-origin like the Angular admin: dev proxies in `vite.config.ts` (`/api` -> :3000 for the session cookie, `/cms` -> :1337 with the prefix stripped, because the CMS CORS allows only `https://carsua.app`). Never hard-code hosts: every URL lives in `src/lib/urls.ts`.
- Data: TanStack Vue Query (Apollo's Vue binding is beta, do not add it). Zod for **every** REST/GraphQL response; GraphQL documents through codegen `TypedDocumentNode` + `fetch`.
- **Imports** (`imports.md`): own code through `@/` (= `src`), never `./` or `../` (enforced by `import-x/order` + `no-restricted-imports`; `eslint . --fix` regroups). The alias lives in `tsconfig.json` `paths` and `vite.config.ts` `resolve.alias` (Vitest reads the Vite config).
- **State**: Pinia setup stores for cross-page state (the signed-in admin); server data lives in Vue Query, not in a store. Keep transformations pure.
- **Accessibility**: must pass axe and WCAG AA (focus management, contrast, ARIA); the visible text is the accessible name of a button (no differing `aria-label`, WCAG 2.5.3). `eslint-plugin-vuejs-accessibility` (`flat/recommended`) is on; run axe (light + dark) on every new page. The layout owns the one `<main>`: a view renders a `<section>`, never its own `<main>`.
- **Styling**: plain CSS in `src/styles.css` (admin-ng design tokens, dark follows the OS, P3 `oklch` primary with an sRGB fallback). No Tailwind: add it only if a later page needs more than a few classes.
- **Auth**: `useAuthStore` (`stores/auth.ts`) loads `GET /api/auth/me` once from `App.vue`; `App.vue` gates the whole app (loading / API failed / non-admin / layout), so there is no router guard yet. Add a `beforeEach` guard only for a per-route rule (4.7).
- Types: strict, no `any` (use `unknown`), `type` over `interface`. UI text: "-" not an em dash (comments may keep it).
- Tests: Vitest through `vitest run` (`vi.fn` / `vi.mock`, never Jest APIs), `@vue/test-utils` + jsdom; colocated `*.test.ts`. Run with `NODE_ENV=test` (this shell exports `production`).
- **CSP**: the site policy has no `'unsafe-eval'` and no inline script. Vite precompiles templates (never import the `vue` runtime-compiler build). `@/core/zod-config` (`z.config({ jitless: true })`) is the **first import of `main.ts`**, as in `apps/admin-ng`; keep it first. Check a production build under the real Caddyfile before 4.8 ships: console empty, no `securitypolicyviolation`.
- Never spawn jobs from the API for admin actions: the queue + VPS cron design is in Phase 2 step 7.
