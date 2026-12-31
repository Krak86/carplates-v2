---
paths:
  - 'apps/cms/**'
---

# apps/cms (Strapi 5, VPS)

Plan: `docs/stack-expansion-plan.md` Phase 3 (read the section and its Handoff first). Skills: `strapi-docs-mcp` (look Strapi API up, never answer from memory), `strapi-version-upgrade`. **These rules win over the vendored skills.**

- **Outside the pnpm workspace**: `!apps/cms` is excluded, root ESLint ignores it, the CMS has its **own npm lockfile** (`package-lock.json`). Use `npm`, never `pnpm`, inside `apps/cms`; no `workspace:` deps, no import from `@carsua/*`.
- **Imports**: relative, no `@/` alias (Strapi's server build never rewrites it); external → blank line → internal still applies (`ts-imports.md`).
- **Exact pins**: every `@strapi/*` and plugin dependency is an exact version (no `^`, `~`, `latest`); upgrades go through `@strapi/upgrade` and are recorded in `PLAN.md` "Version pins". All `@strapi/*` packages share one version.
- **Audit overrides** (`overrides` in `apps/cms/package.json`) pin patched transitive versions. `react-router-dom` / `react-router` are **7.x although `@strapi/admin` peers `^6`** (`npm ls` shows `invalid`, expected; `$react-router-dom` keeps the override equal to the direct dependency). After any `@strapi/*` bump re-check the admin in a browser (login, content manager create + save, unsaved-changes dialog, settings, media library) and drop an override once Strapi no longer needs it. Accepted advisories live in `apps/cms/osv-scanner.toml` (zod, domutils 2 via webpack build-error formatting, html-minifier-terser via the unused webpack bundler; each expires).
- **Never read or write `apps/cms/.env`** (generated secrets, git-ignored). Config comes from compose env and `apps/cms/.env.example` (names only, no values). New env vars follow the `vps-deploy-change` skill.
- **Own database only**: DB `strapi`, role `strapi`; it has no access to the `registry` / `app` schemas (`infra/postgres/init-strapi.sh`). The dev Postgres holds real data: never reset, truncate or drop anything there.
- **Everything optional**: `apps/web` and `apps/api` never depend on the CMS; the CMS is behind flags (upload provider, webhooks, MCP are off by default).
- **Media never on the VPS disk** in prod (Cloudflare R2 via the S3 provider); the local provider is dev only.
- **Public API is read-only**: the `public` role gets only `find` / `findOne` on published content; builds use an API token. No write permission on public. **One write route exists**: data-story `create` (the Vue admin quick-create through `apps/api`, `CMS_STORY_CREATE_TOKEN`), carrying `global::draft-create-only` (a content API token only, an explicit `status=draft`: a Strapi 5 REST create **without** `status` publishes, so a token with `create` could publish; the api always sends `status=draft`); `schema.test.ts` lists it as the only exception to "find / findOne only". Drafts: every public route carries `global::published-only` (Strapi 5 serves `?status=draft` to anyone with `find`), public registration is turned off on boot. After touching routes, permissions or content types run `npm run check:api` in `apps/cms` (boots the app on :1338 against DB `strapi`, needs the dev Postgres, cleans up its own entries).
- **Strapi's own MCP server** (`mcp.enabled` in `config/server.ts`, endpoint `/mcp`, admin-token auth) is dev-only: keep it off in prod config, never commit the token (register it with `claude mcp add --scope local`).
- Media size limit is `UPLOAD_SIZE_LIMIT_BYTES` (`hardening-config.ts`, formidable + plugin); Caddy cms `max_size` must stay above it and <= 100 MB (`apps/api/src/csp/upload-walls.test.ts`).
- UI strings in content/admin: use `-` not an em dash.
