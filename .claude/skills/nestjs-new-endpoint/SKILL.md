---
name: nestjs-new-endpoint
description: Checklist for adding or changing an /api/* route in apps/api - throttling, Zod pipes, @Inject, edge cache headers + Cloudflare rule, public API doc, MCP tools.
when_to_use: Use when adding a new API endpoint or controller route, making an endpoint cacheable, or exposing registry-derived data publicly or through the MCP server.
---

## Edge cache

A new cacheable `/api/*` endpoint: `common/cache.ts` headers (`ROLLUP_CACHE`, `STATS_CACHE`, `LOSSES_CACHE`, …) + a Cloudflare Cache Rule (+ `PUBLIC_API_PATH_PREFIXES` if public). Details: `docs/features-reference.md` "Edge cache", `docs/deploy.md`. All layers (browser to Postgres) in one table: `docs/features-reference.md` "Cache layers".

## New endpoint

A new `/api/*` route: `@Throttle` for anything enumerable, a Zod pipe on every input, an `@Inject(Token)` on every dependency, and a `ROLLUP_CACHE` / `STATS_CACHE` header if cacheable (see "Edge cache"). If it is registry-derived, aggregate and non-enumerable, decide whether it joins `PUBLIC_API_PATH_PREFIXES` (`openapi/public-doc.ts`, extend `public-doc.test.ts`) **and the MCP tools** (`apps/api/src/mcp/tools.ts` `TOOL_NAMES` + `TOOL_DESCRIPTIONS` + shape, `mcp.service.ts`, a test in `mcp.service.test.ts`; no per-vehicle or scraped-source fields). Re-publish the MCP Registry entry when the tool list changes, and update the `/mcp` page (`routes/mcp/helpers.ts` `MCP_TOOLS`, `mcp.tool.*`).

An offline-capable query also goes into `apps/web/src/lib/offline-cache.ts`. Finish with the `docs-after-feature` skill.

## Without its key

A route behind an optional key, flag or upstream (Pixabay, Alarm, RIA, ALPR, R2, Gemini, ...) must answer a **typed 503** (a JSON body from the exception filter) or an empty result when it is not configured or the upstream is down, never another 5xx and never a crash; read it through `env.ts` gates, and `fetchJson` for the upstream. `pnpm smoke:local` (API running, ideally with no `apps/api/.env`) GETs every documented route and fails on any other 5xx; a new route needs a sample value in `scripts/src/local/smoke-lib.ts` `SAMPLE_VALUES` only when it has a path or required query parameter whose name is not there yet (otherwise it is listed as skipped). Add the route's unset behaviour to "Without keys" in `docs/local-setup.md` when it has a key.

## File uploads

A route that takes a file (multipart): never a bare `@fastify/multipart` cap. Add an entry to `UPLOAD_LIMITS` (`packages/shared/src/uploadLimits.ts`, `{ minBytes, maxBytes }`, photos floor 1 KiB), read the file with `readUpload(req, UPLOAD_LIMITS.<kind>)` (size + magic-byte MIME, never the client type), and on the web pass the same entry to `shrinkImage(file, range)` so a bad file is refused before the upload. Keep `API_MULTIPART_MAX_BYTES`, Caddy `request_body` and the ALPR `MAX_UPLOAD_BYTES` above it (`apps/api/src/csp/upload-walls.test.ts` fails otherwise); add a row to `docs/features-reference.md` "Upload size limits". No byte literals elsewhere.

Library skills for the code itself (vendored, rules win): `nestjs-feature` (controller/service/repository shape, status codes), `nestjs-testing`, `postgres-best-practices` for the query; `mcp-builder` for a new MCP tool. See `.claude/rules/api-nest.md` for the overrides.
