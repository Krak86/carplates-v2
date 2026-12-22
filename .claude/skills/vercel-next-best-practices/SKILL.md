---
name: vercel-next-best-practices
description: Next.js App Router and React Server Components performance rules from Vercel Engineering (waterfalls, Suspense streaming, Server Actions auth, RSC serialization, per-request caching). Use when writing, reviewing or refactoring code in apps/console (Server Components, Server Actions, Route Handlers, data fetching on the server).
license: MIT
metadata:
  author: vercel
  version: "1.0.0"
---

> **Vendored upstream skill** - `vercel-labs/agent-skills`@18e8440 (MIT, declared in the upstream SKILL.md; the repo has no LICENSE file), fetched 2026-12-22.
> This is the Next/RSC half that `vercel-react-best-practices` dropped (12 of the 14 rules: `server-cache-lru` and `rendering-hydration-no-flicker` removed, see the carsua notes). Upstream's own SKILL.md, README, REFERENCE.md and metadata.json are not copied; the index below is ours.
> Carsua rules win over anything below: `console-next.md`. Refresh from upstream instead of editing the rules; see `docs/vendored-skills.md`. The client-side rules (bundle, re-render, JS micro-optimizations) are in `vercel-react-best-practices`.

# Vercel Next.js / RSC best practices

## When to apply

- Writing or reviewing Server Components, Server Actions, Route Handlers or `use cache` functions in `apps/console`
- Fetching data on the server (API, GraphQL, Strapi) and passing it to client components
- Deciding where a Suspense boundary goes

## Rules

### Eliminating waterfalls (CRITICAL)

- `async-api-routes` - Start independent promises early, await late (Route Handlers and Server Actions)
- `server-parallel-fetching` - Restructure components so sibling fetches run together
- `server-parallel-nested-fetching` - Chain dependent fetches inside each item's promise
- `async-suspense-boundaries` - Stream the shell, suspend only the part that needs data

### Server-side performance and safety

- `server-auth-actions` - **CRITICAL**: a Server Action is a public endpoint, authenticate and authorize inside it
- `server-no-shared-module-state` - **HIGH**: never keep request data in module variables
- `server-serialization` - **HIGH**: pass only the fields a client component uses
- `server-hoist-static-io` - **HIGH**: read fonts, templates, static config once at module level
- `server-cache-react` - `React.cache()` for per-request deduplication of non-fetch work
- `server-dedup-props` - Do not send the same data twice across the RSC boundary
- `server-after-nonblocking` - `after()` for audit logging and other post-response work

### Rendering

- `rendering-hydration-suppress-warning` - `suppressHydrationWarning` only for expected server/client differences

## carsua notes (override the rule files)

- **`server-auth-actions`**: in the console "authenticate" means the Better Auth session **and** the admin allowlist check against `GET /api/admin/check` (Phase 6.2), and "validate" means a Zod `safeParse` of the action input (never `any`/`unknown` straight into the API call). Do it inside every action, even though the layout also gates the page. The `verifySession()` / `unauthorized()` helpers in the examples are placeholders for our own `lib/` module.
- **`server-cache-react`**: with Cache Components on, cross-request caching is `use cache` + `cacheLife` + `cacheTag` (revalidated with `revalidateTag` / `updateTag`), not an in-memory LRU (that rule was removed). `React.cache()` stays for per-request dedup of non-`fetch` work. `use cache` arguments and return values must be serializable, and a cached function must not read `cookies()` / `headers()` (read them outside and pass values in): the signed-in admin's data is never cached under a shared key.
- **`server-hoist-static-io`**: module-level state is shared across requests on Vercel (Fluid Compute); only immutable assets, as the rule says.
- **`server-after-nonblocking`**: the admin audit trail is written by the API (acting-email header), not by the console; use `after()` for console-side telemetry only.
- **Examples** use `db.user...` and `better-all`: ours is a REST/GraphQL API behind `lib/api.ts`, no database access and no `better-all` dependency (use `Promise.all`).
- **Removed**: `server-cache-lru` (a per-instance in-memory cache fights `use cache` and hides stale data), `rendering-hydration-no-flicker` (inline `dangerouslySetInnerHTML` script; the console follows the OS theme in CSS and keeps no client-side theme state, and a script-src policy would block it).
