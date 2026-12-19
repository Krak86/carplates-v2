# Stack expansion: GraphQL + Apollo, Angular, Vue, Strapi, Astro, Next.js, WordPress (learning playground)

> Status (2026-12-17): Phase U is on prod since 2026-12-16 (24 h Sentry watch ends 2026-12-17 evening); phases 0-7 not started, Phase 8 (security verification) is the last step after all of them. Phase U (upgrade gate) comes first. Tick the boxes in PLAN.md "Stack expansion" as phases land.

## Decisions log

- 2026-12-18: **Phase 8 = the last phase: a security verification of everything the expansion added**, run after phases 0-7 are all done (or consciously dropped). It is the closing gate of the plan, like Phase U is the opening one.
- 2026-12-12: GraphQL server = Apollo Server 6 + Pothos + our own Fastify handler (not `@nestjs/apollo`: it peers Apollo Server 5, which is EOL 2027-06-10).
- 2026-12-12: Vue admin uses TanStack Vue Query (Apollo's Vue binding is beta). Angular and Next use Apollo Client 4.
- 2026-12-12: Strapi lives in the repo but outside the pnpm workspace (own npm lockfile).
- 2026-12-12: Angular + Vue admins are static files served by Caddy on the VPS. Landing on Cloudflare Pages, console on Vercel Hobby.
- 2026-12-12: Phase U (upgrade libs, TS 6.0, Nest 12 spike, verify all current apps) is a hard gate before anything new starts.
- 2026-12-17: **Admins get a manual "Run refresh" button** (Angular admin, Phase 2 step 7), built as a job-request queue: the `refreshDerived` GraphQL mutation only inserts a request row; a VPS cron worker (every minute, a cheap check that does nothing when the queue is empty) runs it in the `ingest` image. The API never spawns processes. The button is not about automatic updates: those stay on the existing cron jobs.
- 2026-12-18: **GraphiQL is vendored, not a CDN import map (supersedes the `graphiql.html` + import map wording of the 2026-12-17 entry below).** GraphiQL 6.1.1 pulls Monaco, which needs web workers; the site CSP has no `worker-src` (falls back to `script-src 'self'`, `blob:` blocked), so a CDN needs a CSP exception and puts third-party script on the origin that holds the admin session. An esbuild bundle of GraphiQL + the workers as same-origin files (`apps/admin-ng/public/graphiql/`, git-ignored, built before `ng build`) needed **no CSP or Caddy change**, verified in a browser under the real Caddyfile. Cost: a 6.2 MB admin-only bundle, `monaco-editor` pinned by a workspace override, and the page repeats the admin check.
- 2026-12-17: **Admin-only GraphiQL = the cheapest option: one static `graphiql.html` in the Angular admin (Phase 2 step 11), no API code.** Same origin as `/api` through Caddy, so the admin session cookie works; prod introspection stays off (the page loads the committed `schema.graphql`). Checked locally 2026-12-17: a browser address-bar GET to `/api/graphql` is refused by Apollo's CSRF prevention (`BAD_REQUEST`, expected); a `fetch` POST with `content-type: application/json` works (109 makes). Bruno/Altair/Postman cover local use until step 11.
- 2026-12-13: WordPress = a `carsua` partner plugin (block + shortcode for dealer/forum/insurance sites) + a demo WP site on the VPS, not a second CMS (Strapi + Astro keep that job). WordPress Playground for dev and CI. AI: Claude Code builds the plugin, the WP MCP Adapter lets it run the demo site. Phase 7, independent of phases 1-6, so it may be pulled earlier.

## Context

Goal: learn new tech on the latest versions while reusing the current stack: pnpm monorepo, `@carplates/shared` (Zod, `normalizePlate`), NestJS API, Postgres, Caddy and Cloudflare on the VPS, and the GitHub Actions deploy chain. Each new app has a real carsua job and is **optional and safe to break**: `apps/web` + `apps/api` never depend on it, and everything sits behind flags (the same rule as `docs/microservices-plan.md`). Reference: nexity.build runs Next.js 16.4 + Sanity at `/admin` + tag revalidation on Vercel. We copy that pattern with Strapi.

## 1. One repo: everything lives in this monorepo

| Piece                          | Where                          | Note                                                                                                                                                                                                                                                                                |
| ------------------------------ | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GraphQL server (Apollo Server) | inside `apps/api/src/graphql/` | not a new app, a module behind `GRAPHQL_ENABLED`                                                                                                                                                                                                                                    |
| GraphQL schema + codegen types | `packages/graphql`             | shared by the Angular, Vue and Next clients                                                                                                                                                                                                                                         |
| Angular admin                  | `apps/admin-ng`                | pnpm workspace package                                                                                                                                                                                                                                                              |
| Vue admin                      | `apps/admin-vue`               | pnpm workspace package                                                                                                                                                                                                                                                              |
| Strapi CMS                     | `apps/cms`                     | **in the repo, but its own npm lockfile, excluded from the pnpm workspace** (`'!apps/cms'`). Strapi's admin pins React 18 + styled-components and is known to be fragile under pnpm's strict layout. Plan B if it installs cleanly with pnpm 12: make it a normal workspace package |
| Astro landing                  | `apps/landing`                 | Cloudflare Pages builds it from the monorepo (root dir `apps/landing`)                                                                                                                                                                                                              |
| Next console                   | `apps/console`                 | Vercel builds it from the monorepo (Root Directory `apps/console`)                                                                                                                                                                                                                  |
| WordPress plugin               | `apps/wp-carsua`               | PHP plugin + a `@wordpress/scripts` block build. Excluded from the pnpm workspace like `apps/cms` (`'!apps/wp-carsua'`, own npm lockfile + `composer.json`), unless step 7.1 shows a workspace package works cleanly                                                                |

No second repo is needed: Vercel and Cloudflare Pages both build a subfolder of a monorepo, and our own CI is path-filtered (section 5).

## 2. Versions checked on npm (2026-12-12), conflicts and Plan B

Our base: Node 24.21, pnpm 12.3.4, TS 5.9, Nest 11 (pinned by `nestjs-zod` 5.6.0, still `^10 || ^11`), React 19.3, Vite 8.4, Zod 4.6, Fastify 5.

| Lib (latest)                                                                                         | Fits?                                                                                          | Plan A                                                                                                                                                              | Plan B                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `@apollo/server` **6.0.0** (GA 2026-12-10; **v5 deprecated the same day, EOL 2027-06-10**)           | ✅ Node ≥22.18, needs graphql ≥17.1, ESM-only                                                  | **6.0.x**                                                                                                                                                           | 5.5.x + `@nestjs/apollo` 13.4.5 (works today, but dies in June 2027)                                                                    |
| `graphql` **17.1**                                                                                   | ✅ with Apollo Server 6 (Apollo Client 4, codegen 8, apollo-angular and Pothos all accept 17)  | **17.1**                                                                                                                                                            | 16.x only with the Plan B server                                                                                                        |
| `@nestjs/apollo` 14.2 / 13.4                                                                         | ❌ both peer `@apollo/server ^5` (14 also needs Nest 12). No AS6 support yet                   | **not used**                                                                                                                                                        | Plan B above. Switch to it later if it gains AS6 support and we want decorators                                                         |
| `@as-integrations/fastify` 3.1                                                                       | ❌ peers AS `^4 \|\| ^5`                                                                       | **not used**: our own ~50-line Fastify handler on AS6's public `server.executeHTTPGraphQLRequest()` (that's how every integration is built, and it's a good lesson) | `@apollo/server/standalone` on an internal port behind Caddy `/api/graphql`                                                             |
| Schema builder: **Pothos 4.18** + `plugin-zod` 4.3, `plugin-dataloader` 4.5, `plugin-scope-auth` 4.6 | ✅ graphql 17, Zod 4                                                                           | code-first, fully typed, **no decorators**, so no `design:type` problem under `tsx`/esbuild. Reuses our Zod schemas                                                 | `@nestjs/graphql` 13.4.5 decorators (only with Plan B)                                                                                  |
| graphql-armor rules `max-depth` 2.4, `cost-limit` 2.4, `max-aliases` 2.6                             | ✅ plain validation rules (the `graphql-armor` umbrella peers AS ≤5, so use the rule packages) | AS6 `validationRules`                                                                                                                                               | `graphql-depth-limit` 1.1                                                                                                               |
| `dataloader` 2.2                                                                                     | ✅                                                                                             | N+1 batching                                                                                                                                                        | -                                                                                                                                       |
| `@apollo/client` **4.3**                                                                             | ✅                                                                                             | Angular + Next clients                                                                                                                                              | -                                                                                                                                       |
| `apollo-angular` **14.2**                                                                            | ✅ Angular 22 + Apollo Client 4.2+                                                             | yes                                                                                                                                                                 | -                                                                                                                                       |
| `@angular/*` **22.3**                                                                                | ⚠️ needs **TS `>=6.0 <6.1`**, Node `^24.15` ✅                                                 | `apps/admin-ng` gets its own `typescript ~6.0` (pnpm isolates it). typescript-eslint 8.75 accepts `<6.1`, so 6.0 is fine                                            | Angular 21 (TS 5.9), if TS 6.0 breaks something                                                                                         |
| `vue` **3.5.47** (3.6 still `rc.19`)                                                                 | ✅                                                                                             | **3.5 stable** + Vite 8 + `@vitejs/plugin-vue` 6.1 + Pinia 4.1                                                                                                      | Vapor mode (3.6 rc) only as a later experiment branch                                                                                   |
| `@vue/apollo-composable` 5.0 **beta** (4.x = Apollo 3)                                               | ❌ no stable for Apollo 4                                                                      | **TanStack Vue Query 5.108** (same mental model as web) + codegen `TypedDocumentNode` + a small typed `fetch`                                                       | `@urql/vue` 2.1                                                                                                                         |
| `@strapi/strapi` **5.66**                                                                            | ✅ Node `>=22 <=26`, own React 18                                                              | 5.66 exact, Postgres via `pg`                                                                                                                                       | Postgres 18 untested by Strapi → its own DB on the same container is cheap to drop. If it breaks: `postgres:17` sidecar only for Strapi |
| `astro` **7.5** + `@astrojs/react` 7.1 + `@astrojs/cloudflare` 15                                    | ✅ Node `>=22.23.4`, React 19                                                                  | yes                                                                                                                                                                 | static output only (no adapter)                                                                                                         |
| `next` **16.5**                                                                                      | ✅ React 19                                                                                    | yes                                                                                                                                                                 | -                                                                                                                                       |
| Auth for Next                                                                                        | `next-auth` latest = 4.24 (v5 still beta)                                                      | **Better Auth 1.7** (Next 16, React 19, Drizzle 0.45 peers OK; Google + stateless/cookie session)                                                                   | `next-auth` 4.24 (stable, Next 16 peer)                                                                                                 |
| `@graphql-codegen/cli` 8 + `client-preset` 7                                                         | ✅ Node `>=22.18`                                                                              | yes                                                                                                                                                                 | -                                                                                                                                       |
| `turbo` 2.11                                                                                         | ✅                                                                                             | optional, later                                                                                                                                                     | pnpm `--filter ...[origin/main]` (already enough)                                                                                       |
| WordPress core + PHP 8.x (Docker `wordpress:<ver>-php8.x-fpm`)                                       | not checked yet                                                                                | **check at build time** (step 0.2), pin the exact image tag                                                                                                         | latest stable 6.x on the PHP version the plugin tests pass on                                                                           |
| `@wordpress/scripts`, `@wordpress/create-block`, `@wp-playground/cli`                                | not checked yet                                                                                | **check at build time**, exact pins                                                                                                                                 | block built by hand with Vite (no `wp-scripts`)                                                                                         |
| WordPress Abilities API + MCP Adapter, official WP AI plugin / client                                | not checked yet (young, fast-moving)                                                           | **check at build time**: only if the adapter supports our WP version                                                                                                | skip MCP, drive WP through WP-CLI + REST with an application password                                                                   |

Root TS stays 5.9 (the PLAN.md pin). Optional side quest: the root could move to TS 6.0, which typescript-eslint now allows (`<6.1`). Only Angular needs 6.0.

Step 0.2 below re-runs this check (`npm view <pkg> version peerDependencies engines`) right before each phase. Exact versions are pinned, never `latest`, and recorded in PLAN.md "Version pins".

## First action after approval: the task's own md file

1. Create **`docs/stack-expansion-plan.md`**: this whole plan (versions table, blockers, Apollo notes, Phase U gate, phases 0-6 with their small steps, access, hosting limits, CI, verification), plus a "Decisions log" (2026-12-12: Apollo Server 6 + Pothos, Vue → TanStack, Strapi outside the pnpm workspace, upgrade gate first).
2. Add a short **PLAN.md** section "Stack expansion (plan 2026-12-12)" linking to it, with one `[ ]` box per phase (U, 0-6), the same style as "Microservices + RabbitMQ + Kafka".
3. Format with Prettier. Then start Phase U.

## Blockers in one glance

| Item                                                  | Blocks a new app?                      | What it is                                                                                                                               |
| ----------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **TS 6.0**                                            | No                                     | Not a blocker, an easy upgrade (U1). typescript-eslint allows `<6.1`. Angular 22 _needs_ 6.0, so either do U1 or give Angular a local TS |
| **TS 6.1+ / 7**                                       | No                                     | Still blocked by typescript-eslint. Nothing in this plan needs it                                                                        |
| **Nest 12**                                           | **No** (since the AS6 + Pothos switch) | Blocked by `nestjs-zod` (Nest ≤11). Only our own optional upgrade (U2 spike)                                                             |
| `@nestjs/apollo`, `@as-integrations/fastify` lack AS6 | No                                     | Worked around with our own handler                                                                                                       |
| Vue Apollo only beta                                  | No                                     | Vue uses TanStack Vue Query                                                                                                              |
| Vue 3.6 Vapor rc                                      | No                                     | Use 3.5 stable                                                                                                                           |

So nothing hard-blocks the new apps. The only real held-back upgrade is Nest 12, and that one is about our existing API, not the new stack.

## 2a. Apollo: where it runs (and why it needs GraphQL)

- **Backend**: Apollo Server **6** (the latest; v5 hits EOL 2027-06-10) inside a Nest module in `apps/api`, with the schema built by Pothos. It is the GraphQL engine (parse, validate, execute).
- **Frontend**: Apollo Client 4 in **Angular** (`apollo-angular`) and **Next** (RSC integration). **Vue** uses TanStack Vue Query, because Apollo's Vue binding is still beta.
- Without GraphQL? No, not in practice. Both Apollo Server and Apollo Client are GraphQL-only. Apollo Client can wrap REST through `apollo-link-rest`, but that link is legacy, so for REST keep TanStack Query (as in `apps/web`). Apollo is what you learn _for_ GraphQL: normalized cache, typed documents, optimistic updates.

## 2b. Phase U: upgrade our own libs first (time-boxed), new apps don't wait on it

Checked 2026-12-12. The only real blocker is **Nest 12**: `nestjs-zod` 5.6.0 (last release Nov 2026, no Nest 12 prerelease) peers `@nestjs/common ^10 || ^11`, and the API uses it in 55 files (149 `createZodDto`, `ZodValidationPipe`, `cleanupOpenApiDoc`). Everything else either fits already or is a cheap bump.

| Step | Upgrade                                                                                                                                                                                   | Risk   | How to verify                                                                                                  | If it fails (Plan B)                                                                                                                                  |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| U1   | **TypeScript 5.9 → 6.0.x** in all packages (one pnpm catalog entry). typescript-eslint 8.75 allows `<6.1`. Matches Angular 22's `>=6.0 <6.1`, so the whole repo uses one TS               | low    | `pnpm type-check && pnpm lint && pnpm lint:types && pnpm test && pnpm build && pnpm test:int && pnpm e2e:fast` | revert. Stay on 5.9, and `apps/admin-ng` alone uses TS 6.0 (pnpm isolates it)                                                                         |
| U2   | **Nest 11 → 12 spike** on a branch: bump all `@nestjs/*` + `@nestjs/swagger` 12, let `nestjs-zod` through with `peerDependencyRules.allowedVersions` (its range may just be conservative) | medium | same as U1 + OpenAPI doc diff (`openapi/public-doc.test.ts`) + manual smoke on `pnpm preview:prod`             | **time-box 1 session**. If red: stay on Nest 11 and watch nestjs-zod. GraphQL doesn't care: Apollo Server 6 + Pothos don't depend on the Nest version |
| -    | Not upgraded on purpose: **Vue 3.6 Vapor** (rc), **Node 26**, **TS 6.1+/7**, **Drizzle 1.0** (PLAN.md pins)                                                                               | -      | -                                                                                                              | revisit triggers go in PLAN.md "Version pins"                                                                                                         |

### Phase U is a hard gate: nothing new starts until it's done and verified

Order:

- **U0**: `pnpm outdated -r`. Bump everything that is not pinned (one commit per Dependabot-style group). Re-read PLAN.md "Version pins" first.
- **U1**: TS 6.0.
- **U2**: Nest 12 spike (time-boxed).
- **U4**: update the PLAN.md "Version pins" table + `.github/dependabot.yml` ignores for whatever moved or stayed pinned (with the reason and the revisit trigger).

**Gate checklist**, all green after U0-U2 on the current apps (web, api, shared, db, ai, scripts, e2e, ALPR untouched):

1. `pnpm build`, `pnpm type-check`, `pnpm lint`, `pnpm lint:types`, `pnpm format:check`
2. `pnpm test`, `pnpm test:int`, `pnpm e2e`, `pnpm e2e:a11y`
3. `pnpm preview:prod` smoke: plate + VIN lookup, admin tabs, chat, MCP endpoint, OpenAPI doc diff (`openapi/public-doc.test.ts`)
4. Merge to `main` (the only deploy; CI re-runs on the merged result; `stage` is just a working branch, there is no staging environment) → 24 h with no new Sentry issues and steady error rates in the admin Logs tab
5. Commit message + PLAN.md box ticked → only then Phase 0

If U2 (Nest 12) is red after the time-box, the gate still passes with Nest 11 kept and recorded as a pin. Nothing in the new apps depends on it. Plan C (replace `nestjs-zod` with an in-house shim) becomes its own backlog item. Long-term Plan C for Nest 12, only if nestjs-zod stays stale for months: replace it with an in-house `createZodDto` + pipe + `z.toJSONSchema()` for OpenAPI (a separate refactor task, not part of this plan).

## 3. Order: related apps go together, each phase deploys and is tested before the next

```
Phase U  GATE: bump libs (U0), TS 6.0 (U1), Nest 12 spike (U2),
         pins doc (U4) → verify all current apps + deploy + 24 h      no new host
Phase 0  Prep (repo, CI skeleton, auth plumbing)                     no new host
Phase 1  GraphQL in API  ─┐ same deploy (VPS)                         VPS
Phase 2  Angular admin   ─┘ consumes GraphQL (Apollo Angular)         VPS (Caddy static)
Phase 3  Strapi CMS      ─┐                                           VPS
Phase 4  Vue admin       ─┤ consumes Strapi REST + GraphQL            VPS (Caddy static)
Phase 5  Astro landing   ─┘ consumes Strapi + API, rebuilt on publish Cloudflare Pages
Phase 6  Next console       consumes API admin + GraphQL + Strapi     Vercel
Phase 7  WordPress plugin   links/embeds carsua, needs nothing above  VPS (demo site) + Playground
Phase 8  GATE: security verification of everything above            no new host
```

Why this order: phases 1-2 need no outside account and teach the GraphQL server and client end to end. Phases 3-5 make up the content chain. Next comes last because it uses everything before it and adds the only new outside host.

### Phase 0 - Prep

1. (The doc already exists from the first action.) Tick boxes in `docs/stack-expansion-plan.md` as steps land.
2. Re-run the npm version check **and the `new-technology` check** (vendor skills / MCP for the phase's tech; record in `docs/vendored-skills.md`), then add pnpm **catalog** entries for the shared versions: `react`, `react-dom`, `zod`, `graphql`, `@apollo/client`, `vite`.
3. `pnpm-workspace.yaml`: add `'!apps/cms'`. Root `dev` → filter web+api+shared, plus `dev:ng`, `dev:vue`, `dev:cms`, `dev:landing`, `dev:console`.
4. Root ESLint: ignore the `apps/admin-ng`, `admin-vue`, `landing`, `console` and `cms` folders. Each app lints itself.
5. API: `ServiceTokenGuard` (header `x-service-token`, env `CONSOLE_SERVICE_TOKEN` in `env.ts`) + `GET /api/admin/check?email=` (is the email `role='admin'`?) with a unit test. Follow the the matching `.claude/skills/` checklist new-endpoint item.
6. CI skeleton: `.github/workflows/apps.yml` (section 5) + an extra paths list in `deploy.yml` for the new VPS pieces.

**Built 2026-12-17** (steps 2-6, see PLAN.md "Stack expansion"): catalog (`react`, `react-dom`, `zod`, `graphql`, `@apollo/client`, `vite`), `!apps/cms`, `dev:*` scripts, ESLint ignores, `ServiceTokenGuard` + `GET /api/admin/check`, `apps.yml` skeleton. Not built: the `deploy.yml` extra paths list (comes with Phases 2-3 together with `deploy-admins.yml` / `deploy-cms.yml`), a real-Postgres int test for `/api/admin/check`.

How `apps.yml` relates to deploys: it runs on `pull_request` only, in parallel with `ci.yml` / `a11y.yml`, and each app job starts only when its paths changed (all skipped until the folders exist). It never deploys. VPS pieces (admins, cms) deploy through `deploy.yml` on push to `main` with their own reusable workflow; landing deploys via Cloudflare Pages and console via Vercel, never through our workflows.

### Phase 1 - GraphQL in `apps/api`

1. Add `@apollo/server@6.0.x`, `graphql@17.1`, `@pothos/core` + `plugin-zod`/`plugin-dataloader`/`plugin-scope-auth`, the armor rule packages, `dataloader` (exact pins; the 24 h `minimumReleaseAge` gate is already passed).
2. `src/graphql/graphql.module.ts`: `GraphqlService` builds the Pothos schema + `new ApolloServer({ schema, validationRules })`, `await server.start()` in `onModuleInit`. `fastify-handler.ts` registers `GET|POST /api/graphql` on the Fastify instance via `HttpAdapterHost` (no `@Res()`), maps the request → `executeHTTPGraphQLRequest` → reply (status, headers, body), with a unit test. Registered only when `GRAPHQL_ENABLED`. Context = `{ sessionUser, loaders }` from the existing session cookie logic.
3. First type + query: `Make { id, name, models }` → the resolver calls the existing catalog service (taken from Nest DI and passed into the schema builder). `printSchema` → `packages/graphql/schema.graphql`.
4. Smoke test: `curl -X POST /api/graphql -d '{"query":"{ makes { name } }"}'` + an int test.
5. Add `Model`, `PlateLookup(plate)` (input through `normalizePlate`), `RegionStats`, `Recall`, each reusing services in `catalog`, `plate`, `stats`, `rdw`/`ca-recalls`.
6. DataLoader for `Make.models` / `Model.recalls` (request-scoped). Test: the query count stays flat.
7. Security: armor (depth ≤ 8, cost limit, alias limit), introspection + landing page off in prod, throttler, CSP for `/api/graphql`.
8. Admin side: `ingestRuns`, `dataStatus`, `queueStats` queries + `refreshDerived` mutation, guarded by Pothos `scope-auth` (`admin` scope = `sessionUser.role === 'admin'` or a valid service token), wrapping the existing admin services.
9. `packages/graphql`: committed `schema.graphql` + `codegen.ts`, and a CI check that the schema snapshot is up to date.
10. Deploy (normal api deploy, flag on) → check with a prod `curl`, then the depth-limit rejection.

**Built 2026-12-17** (steps 1-4, see PLAN.md "Stack expansion"): `@apollo/server` 6.0.0, `@pothos/core` 4.18.1, `graphql` (catalog) pinned in `apps/api`; `@apollo/protobufjs` set to `false` in `allowBuilds` (postinstall is only an optional version check, like `protobufjs`). `src/graphql/`: `schema.ts` (`buildSchema({ catalog })`, no Nest needed, `Make` + `Model` + `makes`), `fastify-handler.ts` (`handleGraphql`, uses Apollo's `HeaderMap`, rejects incremental delivery), `graphql.service.ts` (starts Apollo in `onModuleInit`, registers `GET|POST /api/graphql` via `HttpAdapterHost`, context `{ sessionUser }`, introspection off in production), `GRAPHQL_ENABLED` in `env.ts` (off by default). Tests: `fastify-handler.test.ts` (Fastify `inject`), `graphql.int.test.ts` (real Nest + Postgres; the flag is set in `vi.hoisted` because `loadEnv` caches).

**Built 2026-12-17, second half** (steps 5-9): `Model { recalls }`, `Recall`, `PlateLookup` (input through `normalizePlate`, no VIN, null when unknown), `RegionStats`, `make(id)`; `loaders.ts` (request-scoped `dataloader` 2.2.3: each make and each model's recalls is read once per request); `limits.ts` = depth 8, 15 aliases, cost 1000 (list fields x10, so `makes { models { recalls } }` is refused and `make(id) { ... }` is not). **Deviations from the plan:** (1) armor packages are not used: they depend on `graphql@16`, which would put two realms next to our 17.1 (`Cannot use GraphQLList from another module or realm`), so the three rules are ours, structural, no `instanceof`. (2) The route stays a bare Fastify route (api-nest rule: no `@Res()`), so `AppThrottlerGuard` cannot apply; `GraphqlService.limit` calls the same `ThrottlerStorage` (60/min per IP, `GRAPHQL_THROTTLE`). (3) CSP: the Caddy site policy skips `/api/graphql`, which has its own `default-src 'none'`. Admin: Pothos `scope-auth` 4.6.0, scope `admin` = session role admin or a valid `x-service-token`; `ingestRuns` (`registry.job_runs`), `dataStatus`, `queueStats` (nullable so one denied field does not null the response; error code `FORBIDDEN`). **`refreshDerived` is not built**: it exists only as a `scripts/` CLI that spawns 16 `tsx` processes in the `ingest` image; the API image has neither. **Decision 2026-12-17: built with Phase 2 step 7 as a manual admin button** (see the Phase 2 list below for the pieces). `packages/graphql/schema.graphql` is printed by `pnpm --filter @carplates/api graphql:schema`; `schema-snapshot.test.ts` (child process, because graphql 17's ESM/CJS dual build breaks `printSchema` under vitest) is the CI check. `codegen.ts` waits for Phase 2 (nothing to generate without documents). Env: `GRAPHQL_ENABLED` is a repo variable, wired in `deploy-api.yml` + `sync-env.sh`.

### Phase 2 - Angular admin `apps/admin-ng` (ingest and jobs dashboard)

1. `ng new admin-ng --standalone --zoneless --style=css --ssr=false` inside `apps/`, TS `~6.0` (the root catalog after U1, else a local devDep), Vitest runner, base href `/admin-ng/`.
2. Dev proxy `/api` → local API, so the session cookie works same-origin in dev.
3. Auth shell: `GET /api/auth/me`. Not admin → "Sign in on carsua.app" link. Admin → layout (sidebar, header).
4. `provideApollo` (apollo-angular 14) + codegen typed documents from `packages/graphql`.
5. Page 1: Data status table (`dataStatus` query, signals, `@for`/`@if`, `httpResource` for REST bits).
6. Page 2: Ingest runs list + detail route (router `withComponentInputBinding`).
7. Page 3: "Run refresh" button → `refreshDerived` mutation, optimistic UI, toast. The backend pieces land in the same step (the button is the only consumer):
   - `scripts/src/jobs.ts`: a `derived-refresh` job (`tsx src/derived-refresh-cli.ts`, a thin CLI around the existing `refreshDerived()`; timeout from the slowest observed run + margin) so `run-job.ts` logs it in `job_runs` like every other job. Add it to the `run-ingest.sh` usage line.
   - Migration `registry.job_requests` (`id`, `job` text, `requested_by` text, `requested_at`, `claimed_at`, `status` `queued|running|done|failed`) with a partial unique index on `(job) WHERE status IN ('queued','running')` so double clicks collapse (map `23505` to "already queued", not a 500). Backward-compatible (new table).
   - `refreshDerived(job: JobName!)` mutation (scope `admin`): job must be in a small allowlist (`derived-refresh` first; others later only if wanted), inserts the row, returns it. No process spawning, no Docker socket in the API. A Zod-validated enum, an audit line (who and when) in the log.
   - `jobRequests` admin query (or extend `ingestRuns`) so the UI polls queued/running/done.
   - VPS: `infra/vps/run-queued-job.sh` (sources `lib.sh`, claims one queued row with `UPDATE ... WHERE id = (SELECT ... FOR UPDATE SKIP LOCKED) RETURNING`, calls `run-ingest.sh <job>`, writes done/failed) + a crontab line in `infra/vps/ingest.cron` (`* * * * *`, with `flock` so runs never overlap) + the script in the deploy workflow `paths` (`deploy-change` skill). Idle cost is one tiny query a minute.
   - Tests: mutation refused for non-admin, allowlist enforced, double request collapses (int test with real Postgres), schema snapshot regenerated.
8. Signal Forms filter bar (date range, source). Tailwind v4 with the same tokens as `global.css`.
9. Tests (Vitest + Angular testing), `@angular-eslint`, i18n optional (uk/en).
10. Deploy: CI builds `dist/admin-ng/browser` → VPS volume → Caddy `handle_path /admin-ng/*` with `try_files {path} /index.html` + CSP headers (`csp/caddyfile-headers.test.ts`). Test on prod: an admin sees data, a non-admin gets 403.
11. **Admin GraphiQL playground (last GraphQL step, optional; built 2026-12-18, local, not deployed).** An "API playground" sidebar link opens route `playground`, an iframe of the vendored `graphiql/index.html` (`apps/admin-ng/graphiql/`: `main.tsx`, `index.html`, `build.mjs`, worker entries; bundled by esbuild 0.28.2 into git-ignored `public/graphiql/`, which `ng build` copies; the admin `build`/`dev`/`watch` scripts run `build:graphiql` first). GraphiQL 6.1.1 + `@graphiql/toolkit` 1.1.0 + react/react-dom (catalog) + Monaco 0.57.0 / `monaco-graphql` 2.0.1 workers (classic same-origin workers via `globalThis.MonacoEnvironment`). The fetcher is `createGraphiQLFetcher({ url: '/api/graphql', enableIncrementalDelivery: false, fetch })` where `fetch` adds `credentials: 'include'` (toolkit 1.1 has no `credentials` option). `schema` is `buildSchema(<committed packages/graphql/schema.graphql>)`, embedded by esbuild's `text` loader (the `schema` prop takes a `GraphQLSchema`), so prod introspection stays off and the schema cannot drift from the contract. Rules held: the link and route sit behind the shell's admin check, and the page repeats it (`/api/auth/me`, zod `jitless`) so a direct URL shows the sign-in link to a non-admin; the API still answers `FORBIDDEN` on admin fields; armor limits and throttle untouched. Test: an admin runs `{ makes { name } }` and `{ ingestRuns { job status } }`; a non-admin gets the sign-in link and the public queries only.
    - **Checked on npm 2026-12-18 (before building):** the latest GraphiQL is **6.1.1**, not 5. Peers `react ^18 || ^19`, `graphql ^16.11.0 || ^17.0.0` (our `graphql` 17.1.0 fits); `@graphiql/toolkit` 1.1.0 (same graphql peer). The query builder, history, collections and doc explorer are built into 6 (`@graphiql/plugin-*`), so **`@graphiql/plugin-explorer` 5.1.5 is obsolete** (peers `@graphiql/react ^0.39`, graphql 17 only as an alpha): do not add it. `@graphiql/react` 1.2.0 pulls **`monaco-editor` (>=0.56 <0.59) + `monaco-graphql`**, so the page runs Monaco **web workers**; the site CSP has no `worker-src` (falls back to `script-src 'self'`, so `blob:` workers are blocked). Decided 2026-12-18: **vendor** (see the decisions log); the CSP needed no exception. Two peers to know: `monaco-graphql` 2.0.1 wants `monaco-editor` `<0.58` while `@graphiql/react` allows `<0.59` and auto-installs 0.58.0, so a workspace override pins 0.57.0 (one Monaco in the bundle); pnpm also left a dangling link for a direct `monaco-graphql` dependency until `monaco-editor` was a direct dependency too. The plan said to start after step 10 is live; steps 1-11 are on `stage` only.

**Built 2026-12-18 (steps 4-10, local, not deployed):** see PLAN.md "Stack expansion" Phase 2 for the full list. Deviations from the list above: (1) step 7 reuses the existing `scripts/src/refresh-derived.ts` as the CLI (no `derived-refresh-cli.ts`); (2) `run-queued-job.sh` does not source `lib.sh` (it takes the 15 min deploy lock, a long job would block deploys); (3) double clicks collapse with `INSERT ... ON CONFLICT DO NOTHING` instead of mapping `23505`; (4) the GraphQL enum is `DERIVED_REFRESH` (names cannot hold a hyphen); (5) step 10 ships the admin inside the web deploy component (no fifth component), with no old-chunk merge (admin tab reload is fine); (6) the Angular production build must keep `inlineCritical: false` (its inline script is blocked by the site CSP). Open: the after-deploy checks (step 11, GraphiQL, was built the same day).

**Verified locally 2026-12-18 (steps 4-10; steps 1-10 are committed on `stage`, not on `main`, so not deployed):** dev DB (real data, migration 0120 applied), `pnpm dev:ng` + the dev API. Admin session: Data status, Ingest runs (job filter, date range, range error, detail deep link), Run refresh (click = queued row + toast; the button disables while queued or running; a row queued behind the UI's back = "already queued" toast and the real row adopted; the 5 s poll follows queued, running, failed or done and re-enables the button), anonymous = "Sign in on carsua.app" and `FORBIDDEN` from the API. axe (wcag2a/2aa/21aa/22aa + best-practice) = 0 violations on all four pages in light and dark; keyboard: DOM order, focus rings, no positive tabindex. Production build served by the real Caddyfile in `caddy:2.11.9` (a copy with `tls`/Cloudflare swapped, same CSP and `/admin-ng` block): `/admin-ng` 301 to `/admin-ng/`, deep links return `index.html`, no inline script or style, app works under the site CSP. The worker `run-queued-job.sh` ran by hand against the dev DB (empty queue, success, name outside the allowlist, failing job, stale `running`). Gates green: `format:check`, `lint`, admin lint, admin specs (16), `type-check`, schema check, unit 4315, int 79, `pnpm build`, `preview:prod` (on :3001), `install --frozen-lockfile --lockfile-only`. **Four bugs found and fixed by running it for real** (none showed in tests or `caddy adapt`): (1) Caddy sent `no-cache` on hashed js/css (matcher order), now two disjoint matchers; (2) zod's JIT probe tripped the CSP (`eval` console issue + a Sentry report per load), now `@/core/zod-config` first in `main.ts`; (3) the worker exited 1 every minute on an empty queue (`UPDATE 0` command tag), now `psql -q`; (4) the toast's "x" button had a different accessible name ("Dismiss"), now a visible "Dismiss". Also fixed prettier drift in three unrelated tracked files and `.angular` added to `.prettierignore`.

**Verified locally 2026-12-18 (step 11):** dev (`ng serve` :4200 + dev API :3000, real data) and the production build served by the real Caddyfile in `caddy:2.11.9` (copy with `tls`/Cloudflare and the upstream swapped, `dist` mounted at `/srv/admin-ng/current`, container removed afterwards). Admin: GraphiQL loads on `/admin-ng/playground` (iframe) and on its own URL, `28 types` from the embedded schema, `{ makes { name } }` and `{ ingestRuns { job status } }` return data. Under the site CSP: `securitypolicyviolation` list empty, `json`/`graphql`/`editor` workers, `main.js`/`main.css`, the codicon font (file) and `data:` fonts all load from `self`; the only console entry is Chrome's "form field needs id or name" hint for Monaco's hidden IME `<textarea>` (third-party DOM, left alone). Non-admin (isolated browser context): sign-in link on both URLs; anonymous API call: public queries fine, `ingestRuns` `FORBIDDEN`. Cache headers: hashed Angular js immutable, `graphiql/*` (unhashed names, plus one hashed font) `no-cache`. Keyboard: sidebar links then the iframe, first stop "Run operation", no positive tabindex. axe (wcag2a/2aa/21aa/22aa) = 0 violations on the host page and the GraphiQL page, light and dark; with `best-practice` the GraphiQL page has two moderate findings (`landmark-banner-is-top-level`, `landmark-contentinfo-is-top-level`: GraphiQL's own banner and footer sit inside the `<main>` the host page needs for `landmark-one-main` / `page-has-heading-one`; without the wrapper it was 5). Found while building: keystrokes sent to an iframe by the browser tool do not reach Monaco (test the standalone URL); Monaco auto-closes braces, so typed `}` doubles. Gates: `format:check`, `lint`, admin lint, admin specs (17), `test` (4318), `test:int` (79), `graphql:schema:check`, `type-check` (admin-ng now has one: `tsc -p graphiql/tsconfig.json`), `install --frozen-lockfile --lockfile-only` (no duplicate `allowBuilds`), `pnpm build`, admin `pnpm build` (initial 903.55 kB, warn 950).

### Phase 3 - Strapi `apps/cms` (VPS)

1. `npx create-strapi@5.66.0 apps/cms --no-run --dbclient=postgres --typescript` (npm, own lockfile).
   _2026-12-18: blocked by the permission check; pin is `create-strapi@5.67.0` (latest, 2026-12-16, older than `minimumReleaseAge`). Run in a terminal with `STRAPI_TELEMETRY_DISABLED=true`: `npx create-strapi@5.67.0 apps/cms --no-run --skip-cloud --no-example --no-git-init --use-npm --typescript --dbclient=postgres --dbhost=localhost --dbport=5432 --dbname=strapi --dbusername=strapi --dbpassword=strapi --dbssl=false`._
2. DB: an `infra/postgres` init script creates DB `strapi` + role `strapi` (no access to the `registry`/`app` schemas). Local compose service `cms`.
   - [x] DB script done 2026-12-18: `infra/postgres/init-strapi.sh` (idempotent; initdb hook for fresh volumes, `pnpm cms:db` / `deploy-cms.sh` pipe it into an existing one). Verified: second run OK, `strapi` refused on the app DB. Not done: the compose service `cms` (needs step 1).
3. Content types: `Article`, `DataStory` (brand/region slug, blocks, cover), `LandingBlock`, `Faq`, with i18n uk/ru/en (Strapi i18n plugin).
4. Upload provider → Cloudflare R2 (S3 provider). Media never lands on the VPS disk.
5. Roles: public API = read-only `find`/`findOne` on published content. An API token for builds (Astro, Next).
6. Webhook on publish → Cloudflare Pages deploy hook (used in phase 5) + Next `revalidateTag` endpoint (phase 6).
7. Prod: `docker-compose.prod.yml` service `cms` (exact image tag, mem limit ~768 MB, `stop_grace_period`, JSON logs, healthcheck), `infra/vps/deploy-cms.sh`, Caddy vhost `cms.carsua.app`, Cloudflare Access on `/admin`.
8. Test: create + publish an article; `GET https://cms.carsua.app/api/articles` returns it; `/admin` asks for the Access login.

**Status (2026-12-19):** step 1 (scaffold) and the local compose service are done; the rest of Phase 3 is split into small steps 3.1-3.9 in PLAN.md (one per session, tick each before the next).

**AI tooling (2026-12-19):** vendored `strapi/skills` (`strapi-docs-mcp`, `strapi-version-upgrade`), rules in `.claude/rules/cms-strapi.md`, `strapi-docs` MCP (docs lookup, OAuth) in `.mcp.json`. Strapi's built-in MCP server (`mcp.enabled` in `config/server.ts`, `/mcp`, admin-token Bearer) only works inside a **running** app and manages content entries and media (no content types, roles or scaffolding), so it cannot replace step 1; use it afterwards, dev only, to test steps 3-5 (token via `claude mcp add --scope local`, never committed). Step 1 stays an owner terminal command.

**Handoff (2026-12-19, updated after 3.5):** done = steps 3.1 (scaffold `apps/cms`, create-strapi 5.67.0, exact pins, own lockfile, build passes), 3.2 (`apps/cms/Dockerfile`, dev compose service `cms` behind profile `cms`, `pnpm cms:up` / `cms:down`, healthy on the dev DB `strapi`), 3.3 (content types `article` / `data-story` / `landing-block` / `faq`, `src/bootstrap/{locales,permissions}.ts`; booted with `STRAPI_PLUGIN_I18N_INIT_LOCALE_CODE=uk`: locales uk/ru/en, default uk, public role find/findOne on the 4 types only) and 3.3b (admin branding in `src/admin/app.tsx`: main-app logo, brand blue, "Cars UA CMS" titles in en/uk/ru, favicon), 3.4 (Vitest 5.1.2 exact pin in `apps/cms`, `npm test` = `vitest run`, 50 tests after 3.5 (38 after 3.4): `src/bootstrap/{locales,permissions}.test.ts` with fake stores + `src/api/schema.test.ts`; the router test mocks `@strapi/strapi` because the real `createCoreRouter` needs a booted `strapi` global; `npm test` runs in the apps.yml cms job), plus the DB script (`infra/postgres/init-strapi.sh`, `pnpm cms:db`). Local admin: http://localhost:1337/admin after `pnpm cms:up` (first visit creates the admin user, none is seeded). 3.5 (local API check) is done too (also `src/policies/published-only.ts`, `src/utils/published-only.ts`, `src/bootstrap/registration.ts`, router `config` on the 4 types): `npm run check:api` in `apps/cms` (`scripts/api-check.mjs`, boots the app in-process on :1338, anonymous read-only checks, cleans up its own entries) found and fixed two holes (`?status=draft` served drafts to anonymous visitors: policy `global::published-only`; public registration was on: `src/bootstrap/registration.ts`); re-run it after any change to routes, permissions or content types. Note for 3.6+: the Postgres role `strapi` has CONNECTION LIMIT 20 and the running dev `cms` container holds ~12, so any second Strapi process needs `DATABASE_POOL_MAX` <= 4 (`pnpm cms:up` rebuilds the container with the 3.5 fixes). **3.6 (upload provider) is done too (2026-12-19):** `@strapi/provider-upload-aws-s3` 5.67.0, `apps/cms/src/utils/upload-config.ts` (pure, 17 tests, 67 in total), `UPLOAD_PROVIDER=local|aws-s3` (default local), R2 names `CMS_R2_ACCESS_KEY_ID` / `CMS_R2_SECRET_ACCESS_KEY` / `CMS_R2_BUCKET` / `CMS_R2_ENDPOINT` / `CMS_R2_PUBLIC_URL` (own prefix: `R2_*` are the backups'), documented with the build API token note in `docs/deploy.md` "Strapi CMS media on R2". For 3.8: the compose / `env/cms.env` must carry these names plus `UPLOAD_PROVIDER=aws-s3`, `deploy-cms.yml` maps `CMS_R2_ENDPOINT` from the existing `R2_ENDPOINT` secret, all Environment-scoped. Not tested against a real bucket yet (first upload after the 3.8 deploy). Next: 3.7 to 3.9 as listed in PLAN.md (one per session, tick each). 3.10 (cross-link `carsua.app/admin` and `cms.carsua.app/admin`, same tab) waits for the 3.8 deploy. Strapi docs: the `strapi-docs` MCP needs OAuth (may be unavailable non-interactively) and `docs.strapi.io/cms/admin-panel-customization/options` 404s; read the installed `apps/cms/node_modules/@strapi/*` `.d.ts` files for exact 5.67.0 APIs. Constraints: never read or write any `.env*` file (auto-mode denies `.env.example` too; env names go in compose files and `docs/deploy.md`); the dev DB holds real data (24.7M rows), never reset it; `strapi` role only touches DB `strapi`; the Strapi built-in MCP cannot scaffold or edit content types (dev-only, step 3.9). Step 3.8 (prod, `deploy-change` skill): `docker-compose.prod.yml` `cms`, `deploy-cms.yml` + `deploy.yml` paths, `infra/vps/deploy-cms.sh` that pipes `init-strapi.sh` with `STRAPI_DB_PASSWORD`, `lib.sh` tag seed + `prune_images`, Caddy vhost, `docs/deploy.md`; the runtime container is `read_only` friendly (tmpfs for `.tmp` and `public/uploads`). The prod Postgres volume is existing, so initdb hooks never run there.

### Phase 4 - Vue admin `apps/admin-vue` (content dashboard)

1. `pnpm create vue@latest` → Vue 3.5, TS, Router, Pinia, Vitest, ESLint. `base: '/admin-vue/'`, proxy `/api` + `/cms`.
2. Auth shell (same `/api/auth/me` check as Angular).
3. TanStack Vue Query + a typed Strapi client (Zod schemas for Strapi responses).
4. Page 1: drafts and publish queue (Strapi REST).
5. Page 2: "content gaps", meaning top brands from our GraphQL (`makes` + stats) with no `DataStory`. GraphQL via codegen `TypedDocumentNode` + fetch.
6. Page 3: quick-create a DataStory draft prefilled from API stats.
7. Tests + deploy, same as Angular (`/admin-vue/`, Caddy static). Test on prod.

### Phase 5 - Astro landing `apps/landing` (Cloudflare Pages)

0. Agent tooling (`new-technology`): add the Astro docs MCP (`https://mcp.docs.astro.build/mcp`, kapa, `type: http`) to `.mcp.json`, and look for an Astro skill.
1. `pnpm create astro@latest` (7.5), static output, `@astrojs/react` for islands, `@astrojs/sitemap`.
2. Content Layer loaders: `articles`/`dataStories` from Strapi (API token), `makes`/`regionStats` from our API, validated with Zod.
3. Pages: `/` landing, `/stories/[slug]`, `/brands/[make]`, `/regions/[region]` (uses `@carplates/shared` regions), language routes uk/ru/en.
4. One React island (a stats chart) to learn islands (`client:visible`).
5. SEO: canonical/hreflang, OG images, JSON-LD. Lighthouse ≥ 95.
6. Cloudflare Pages project: root `apps/landing`, build `pnpm --filter @carplates/landing... build`, **build watch paths** `apps/landing/**`, `packages/shared/**`. Custom domain (e.g. `data.carsua.app`). The deploy hook URL goes into the Strapi webhook.
7. Test: publish in Strapi → Pages rebuild → story is live.

### Phase 6 - Next console `apps/console` (Vercel Hobby)

0. Agent tooling (`new-technology`): add `next-devtools-mcp` (pinned exact; connects to the dev server's `/_next/mcp`) to `.mcp.json`; the `shadcn` MCP entry already there serves this phase.
1. `create-next-app@16.5` (App Router, TS, Tailwind 4, Turbopack) + shadcn.
2. Better Auth: Google provider, stateless session. The sign-in callback calls `GET /api/admin/check` with the service token, and non-admins are refused.
3. `lib/api.ts`: server-only fetch to the API (service token + acting email header for audit) + Apollo Client 4 for RSC (`@apollo/client-integration-nextjs`, check the version in step 0.2).
4. Page 1: dashboard via RSC + `use cache` + `cacheTag('stats')`.
5. Page 2: curation queue (wiki image candidates approve/reject) via Server Actions → API admin endpoints → `revalidateTag`.
6. Page 3: Strapi draft preview (Draft Mode) of stories before publish.
7. Vercel project: Root Directory `apps/console`, **Ignored Build Step** `git diff --quiet HEAD^ HEAD -- apps/console packages/shared packages/graphql`. Env: API URL, service token, Google keys.
8. Test: an allowlisted admin logs in and approves a candidate, the API reflects it. A non-admin is refused.

### Phase 7 - WordPress plugin `apps/wp-carsua` + demo site (VPS)

Why: partner sites (dealers, forums, insurance blogs, see `docs/assistant-plan.md`) are often WordPress. A plugin is real distribution, and it teaches PHP/WP block development without duplicating Strapi's CMS job. Independent of phases 1-6 (v1 only links to carsua.app), so it can start any time after Phase U.

**Plugin v1 (works today, no widget needed)**

1. Scaffold `apps/wp-carsua` with `npx @wordpress/create-block` (dynamic block, PHP render). Decide here: workspace package or excluded like `apps/cms`. Plugin header, `readme.txt`, uk/ru/en text domain.
2. Block "carsua: check plate/VIN" + shortcode `[carsua_check]`: a small form that opens the carsua.app plate/VIN page in a new tab (`rel="noopener"`, `?ref=wp-<host>` for attribution). The plugin does only a light format check and **never re-implements `normalizePlate`** (carsua normalizes on arrival).
3. Optional block "carsua: region stats": server-side `wp_remote_get` to a **public aggregate** endpoint from the public OpenAPI doc (no per-plate data), cached in a transient for 24 h, output escaped (`esc_html` / `wp_kses`).
4. Settings page (Settings API): language, theme (light/dark/auto), enabled blocks. Nonces + `sanitize_*` on every input.

**Plugin v2 (after the embed widget from `assistant-plan.md` ships)**

5. The block renders the carsua iframe widget (`/embed/assistant?view=…&lang=…&theme=…&q=…`) the way `embed.js` does. CORS stays closed. Block attributes map 1:1 to the widget parameters.

**Demo site on the VPS**

6. `infra/docker-compose.prod.yml`: `wp` (exact `wordpress:<ver>-php8.x-fpm` tag, mem limit ~384 MB, healthcheck, JSON logs) and `wp-db` (MariaDB exact tag, own volume, ~256 MB). Never touches the carsua Postgres. `infra/vps/deploy-wp.sh` installs the plugin from the CI artifact.
7. Caddy vhost `wp.carsua.app` (`php_fastcgi`, CSP block covered by `csp/caddyfile-headers.test.ts`) behind Cloudflare. **Cloudflare Access on `/wp-admin` and `/wp-login.php`** (same allowlist as Strapi, phase 3.7). XML-RPC off. Core minor auto-updates on, plugins pinned.
8. Backups: `mysqldump` + `wp-content/uploads` added to `backup.sh`, with a Healthchecks ping.

**Where AI helps**

9. **Building**: Claude Code writes the plugin (PHP to WordPress Coding Standards, the React block-editor UI, tests, the Playground blueprint).
10. **Running the site**: install the WordPress Abilities API + MCP Adapter on the demo site, so Claude Code connects to `wp.carsua.app` as an MCP server (application-password auth, behind Access). It drafts and publishes demo posts using the block, manages pages and reads plugin settings. The plugin registers one ability `carsua/insert-check-block` to learn the Abilities API.
11. **In-editor AI (optional)**: the official WP AI plugin/client with an Anthropic key kept in the VPS `.env` (git-ignored, never committed): summaries, alt text, title suggestions for demo content.

**CI + tests**

12. `apps.yml` job `wp-carsua` (paths `apps/wp-carsua/**`): `composer install`, `phpcs` (WPCS) + PHPStan (WordPress extension), `wp-scripts` build + lint, then a **Playground e2e**: `@wp-playground/cli` boots WP from `blueprint.json` with the built plugin, Playwright inserts the block and checks the form opens the right carsua URL and the stats block renders.
13. Release: CI uploads the plugin zip as a workflow artifact. Submitting to the wordpress.org directory (review + SVN account) is a later, optional decision.

### Phase 8 - Security verification (last, after every other phase)

Why: each phase adds an attack surface (a public GraphQL endpoint, a CMS, a service token to Vercel, static admins, a WordPress site). Each phase has its own checks in section 7, but nobody looks at the whole. This is the closing gate: the plan is not finished until it passes. Start it only when phases 0-7 are done or consciously dropped (note the dropped ones in the Decisions log and skip their rows).

1. **Inventory**: list every new public entry point (GraphQL `/api/graphql`, `/admin-ng/`, `/admin-vue/`, `cms.carsua.app`, `wp.carsua.app`, the Pages landing, the Vercel console, `/api/admin/check`, the job-request queue) and every new secret (service token, Strapi keys, WP application password, Anthropic key, Cloudflare/Vercel tokens) with where it lives and who can read it.
2. **Re-run `docs/security-checklist.md`** (sections 2-5 and the section 7 pre-deploy gate) against the new surface, then the `security-review` skill on the whole stack diff (`main` before Phase 0 .. now).
3. **GraphQL**: depth/complexity/alias limits reject abusive queries, introspection and GraphiQL are admin-only (or off) in prod, no field returns another user's data, rate limit on, errors leak no stack traces or SQL, batching limited.
4. **Admin access**: a non-admin and an anonymous user get 403/401 on every admin route and mutation (`refreshDerived`, the job queue, the admins' static pages' data), the service token is rejected without the acting email, Cloudflare Access really blocks `/admin` (Strapi) and `/wp-admin` + `/wp-login.php` + XML-RPC from outside the allowlist.
5. **Headers and CSP**: `csp/caddyfile-headers.test.ts` green for every vhost, no `unsafe-inline`/`unsafe-eval` added by a new app without a recorded reason, CORS closed where it should be, cookies `HttpOnly`/`Secure`/`SameSite`, CSRF on the mutations.
6. **Dependencies and images**: `pnpm audit` (and `npm audit` for Strapi, `composer audit` for the plugin) have no unresolved high/critical, every new image and lib is pinned to an exact version, Dependabot covers the new apps and Dockerfiles.
7. **Hosts and secrets**: nothing committed (secret scan over the history of the new paths), new containers non-root with memory limits, `wp-db`/Strapi DB not reachable from outside, backups encrypted and the restore tested, Vercel/Cloudflare tokens least-privilege and rotated once.
8. **Black-box pass on prod**: a scan of the new hostnames (e.g. ZAP baseline against each public URL, `nuclei` safe templates, `securityheaders`/SSL Labs grade), only against our own domains.
9. **Result**: findings go into `docs/security-checklist.md` section 1 with severity; fix high/critical before ticking the box; record the date and outcome in PLAN.md and here.

## 4. Admin access (manual to start, one source of truth)

The source of truth is `role='admin'` on the user (today's `AdminGuard`, `apps/api/src/auth/session.guard.ts`). Grant it by hand, as now.

- Angular + Vue (same origin, VPS): the normal carsua login cookie → `AdminGuard`. Nothing new to manage.
- Strapi `/admin`: Strapi's own admin users (invite by email) **+** a Cloudflare Access email allowlist.
- Next console (Vercel, other domain): Google login checked against `role='admin'` through `/api/admin/check`. API calls use the service token + acting email.
- WordPress demo `/wp-admin`: WP's own admin user (strong password in the VPS `.env`) **+** a Cloudflare Access email allowlist. MCP uses a WP application password, also behind Access.
- Later: an "Admins" tab (grant/revoke + audit table).

## 5. Hosting and outside limits (check the pricing pages at build time)

| App                                                                        | Host                             | Limits that matter                                                                                                                                                            |
| -------------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| web, api (+GraphQL), Postgres, ALPR, Angular + Vue admins (static), Strapi | VPS                              | Strapi ~400-700 MB RAM. The admins are just files                                                                                                                             |
| Strapi media                                                               | Cloudflare R2 free               | 10 GB, 1M write / 10M read ops a month, no egress fees                                                                                                                        |
| Astro landing                                                              | Cloudflare Pages free            | unlimited static traffic, 500 builds/month, 1 concurrent build, 20 min build, 20k files, 25 MiB per file. SSR = Workers: 100k requests/day, 10 ms CPU                         |
| Next console                                                               | Vercel Hobby (free, not a trial) | **non-commercial only**, 1 member, ~100 GB transfer, ~1M function calls, ~4 h active CPU a month. Paused (not billed) when over. Plan B: VPS `output: 'standalone'` (~200 MB) |
| Strapi `/admin` gate                                                       | Cloudflare Zero Trust free       | ≤ 50 users                                                                                                                                                                    |
| WordPress demo site (`wp` + `wp-db`)                                       | VPS                              | ~150-300 MB for php-fpm + ~200 MB MariaDB (SQLite would save that), fits the 12 GB Contabo box. Plugin dev/CI uses WordPress Playground (free, no host)                       |

## 6. CI: build only what changed

- **Tooling**: each app has its own build tool and output (React = Vite 8, Angular = Angular CLI, Vue = Vite 8 own config, Astro = Astro CLI, Next = Turbopack, Strapi = its CLI). Nothing shares a bundle. Shared code is only `@carplates/shared` + `packages/graphql`.
- **PR checks**: the new `.github/workflows/apps.yml` has one job per app, each gated by `dorny/paths-filter` (pin the SHA, like the other actions):
  - `admin-ng`: `apps/admin-ng/**`, `packages/graphql/**`, `packages/shared/**`
  - `admin-vue`: `apps/admin-vue/**`, `packages/graphql/**`, `packages/shared/**`
  - `cms`: `apps/cms/**` (npm ci + build + Strapi tests)
  - `landing` / `console`: their folders + shared (lint, type-check, test, build only; deploys happen on CF/Vercel)
  - `wp-carsua`: `apps/wp-carsua/**` (composer + phpcs + PHPStan, wp-scripts build, Playground e2e)

  Each job runs `./.github/actions/setup-node-pnpm` with `filter: '@carplates/<app>...'` (installs only that app + its deps), then lint/test/build. The existing `ci.yml` keeps its scope (web/api/packages): the root `vitest` projects and ESLint don't include the new apps, so editing one line of Vue never runs the React/API suite, and vice versa.

- **Deploys**: `deploy.yml` (push to main) gets `apps/admin-ng/**`, `apps/admin-vue/**`, `apps/cms/**` in `paths` and new components `admins` and `cms` in its "auto = what changed" logic, with new reusable `deploy-admins.yml` / `deploy-cms.yml`. Shell goes in `infra/ci/*.sh` (.claude/rules). Landing and console are deployed by Cloudflare Pages (build watch paths) and Vercel (ignored build step), never by our workflow.
- Optional later: Turborepo remote cache. `pnpm --filter ...[origin/main]` already gives "only changed + dependents".

## 7. Verification (per phase, before starting the next)

- `pnpm --filter <app> lint test build` green locally and in `apps.yml`. Root `pnpm type-check && pnpm lint && pnpm test` unchanged.
- Phase 1: GraphQL int tests + depth-limit rejection + prod curl. Phase 2/4: prod admin sees data, non-admin gets 403. Phase 3: publish → REST returns it. Phase 5: publish → Pages rebuild → page live, Lighthouse ≥ 95 (chrome-devtools MCP). Phase 6: admin login + a curation action round-trips, non-admin refused. Phase 7: Playground e2e green in CI; on `wp.carsua.app` a post with the block opens the right carsua page; `/wp-admin` asks for the Access login; `xmlrpc.php` returns 403/404; Claude Code lists and drafts a post through the WP MCP server.
- Phase 8 (last): the security checklist above passes for the whole expansion; high/critical findings are fixed before the plan counts as done.
- Regression: `pnpm e2e:fast` on the main site with all new flags off. A one-line change in `apps/admin-vue` triggers only the `admin-vue` job (check the Actions run).
