---
paths:
  - 'apps/console/**'
---

# apps/console (Next.js 16 admin console on Vercel Hobby)

Plan: `docs/stack-expansion-plan.md` Phase 6 and PLAN.md boxes 6.0-6.8 (read the section first). Skills: `vercel-next-best-practices` (RSC / Server Actions), `vercel-react-best-practices` (client-side rules only), `vercel-composition-patterns`, `apollo-client` (from 6.3), `graphql-operations`. MCP: `next-devtools` (`nextjs_index` against `next dev`, port 3200), `shadcn`, `chrome-devtools` for the browser. **These rules win over the vendored skills.**

- **Read the bundled docs first**: the Next in `node_modules` is newer than any model's memory (`AGENTS.md`, written by `next dev`, says the same). Look in `apps/console/node_modules/next/dist/docs/` (`app/getting-started`, `app/guides`, `app/api-reference`) before writing Cache Components, `use cache`, Server Actions or Draft Mode code.
- Layout like the other apps: `src/` + `@/*` alias (= `src`), no `../` imports (`import-rules` + `no-restricted-imports` in `eslint.config.mjs`). Own toolchain: the root ESLint ignores `apps/console/**`, lint is `pnpm --filter @carplates/console lint` (Next's flat config + our rules). The package is named `@carplates/console` because `console` is a reserved npm name.
- Exact pins (no `^`/`~`) for `next`, `eslint-config-next`, `tailwindcss`, `@tailwindcss/turbopack`, `shadcn`, `cn`, `tw-animate-css`; `react`, `react-dom`, `zod`, `typescript` (~6.0.3, Next accepts it) and `vitest` from `catalog:`; `@apollo/client` from `catalog:` when 6.3 adds it. `next` stays on 16.5.x until the plan says otherwise. `eslint-config-next` peers `typescript <6.1` like `typescript-eslint`.
- **Cache Components and Partial Prefetching are on** (`next.config.ts`, scaffold defaults). Cross-request caching is `use cache` + `cacheLife` + `cacheTag`, revalidated by `revalidateTag` / `updateTag` in a Server Action. Never cache a function that reads `cookies()` / `headers()` or the session: the signed-in admin's data is not shared state. Request-time data (session, searchParams) goes behind `<Suspense>`.
- Server only: `lib/api.ts` (6.3) holds the service token and talks to the API; start it with `import 'server-only'` (pin that package when 6.3 adds it; no `NEXT_PUBLIC_` for any secret, a token never reaches a client component). Env vars are read **only** in `src/lib/env.ts` (a Zod schema parsed once); URLs live in `src/lib/` next to it, never inline. Every Server Action authenticates and authorizes **inside** itself (Better Auth session + `GET /api/admin/check`) and `safeParse`s its input with Zod; no `any`.
- Zod for **all** data that crosses a boundary: API and GraphQL responses, Strapi payloads, form data, route params, `searchParams`. `?.` / `??` only after that parse. Shared schemas come from `@carplates/shared`, never re-declared here (`normalizePlate` and the regions especially).
- **UI text**: "-" not an em dash (comments may keep it). Language is English like the other admins.
- **Styling**: Tailwind 4 + shadcn (`components.json`, style `base-nova`, `@/components/ui`; add components with the `shadcn` MCP / `pnpm dlx shadcn@4.24.1 add`, then pin any new dependency it adds). Colors in `src/app/globals.css` are an sRGB hex fallback followed by the wide-gamut `oklch` value inside `@supports (color: oklch(0 0 0))`; new tokens get both. Dark follows the OS (`@custom-variant dark` is the media query, no `.dark` class). System font stack, no `next/font/google` (no build-time network fetch, nothing to allow in a CSP).
- **Metadata**: the whole console is `robots: noindex`; no sitemap, no analytics.
- Types: strict, `noUncheckedIndexedAccess`, `type` over `interface`, no `any` (use `unknown`).
- Tests: Vitest through `vitest run` (`vi.*`, never Jest APIs), colocated `*.test.ts(x)`, pure modules only (nothing that imports `next/*` server APIs); run with `NODE_ENV=test` (this shell exports `production`). `next build` needs the opposite: no `NODE_ENV` override. Checks: `type-check` (`next typegen && tsc --noEmit`), `lint`, `test`, `build`.
- `pnpm --filter @carplates/console dev` serves on **3200** (3000 is the API, 3100 is local Loki). `next dev` rewrites `AGENTS.md`'s block: commit the change, do not fight it.
- Deploy is Vercel (git-based, Root Directory `apps/console`, Phase 6.7), not `deploy.yml`; the `console` job in `.github/workflows/apps.yml` is the PR check.
