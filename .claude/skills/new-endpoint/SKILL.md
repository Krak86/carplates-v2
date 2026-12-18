---
name: new-endpoint
description: Checklist for adding or changing an /api/* route in apps/api - throttling, Zod pipes, @Inject, edge cache headers + Cloudflare rule, public API doc, MCP tools.
when_to_use: Use when adding a new API endpoint or controller route, making an endpoint cacheable, or exposing registry-derived data publicly or through the MCP server.
---

## Edge cache

A new cacheable `/api/*` endpoint: `common/cache.ts` headers (`ROLLUP_CACHE`, `STATS_CACHE`, `LOSSES_CACHE`, …) + a Cloudflare Cache Rule (+ `PUBLIC_API_PATH_PREFIXES` if public). Details: `docs/features-reference.md` "Edge cache", `docs/deploy.md`. All layers (browser to Postgres) in one table: `docs/features-reference.md` "Cache layers".

## New endpoint

A new `/api/*` route: `@Throttle` for anything enumerable, a Zod pipe on every input, an `@Inject(Token)` on every dependency, and a `ROLLUP_CACHE` / `STATS_CACHE` header if cacheable (see "Edge cache"). If it is registry-derived, aggregate and non-enumerable, decide whether it joins `PUBLIC_API_PATH_PREFIXES` (`openapi/public-doc.ts`, extend `public-doc.test.ts`) **and the MCP tools** (`apps/api/src/mcp/tools.ts` `TOOL_NAMES` + `TOOL_DESCRIPTIONS` + shape, `mcp.service.ts`, a test in `mcp.service.test.ts`; no per-vehicle or scraped-source fields). Re-publish the MCP Registry entry when the tool list changes, and update the `/mcp` page (`routes/mcp/helpers.ts` `MCP_TOOLS`, `mcp.tool.*`).

An offline-capable query also goes into `apps/web/src/lib/offline-cache.ts`. Finish with the `docs-after-feature` skill.

Library skills for the code itself (vendored, rules win): `nestjs-feature` (controller/service/repository shape, status codes), `nestjs-testing`, `postgres-best-practices` for the query; `mcp-builder` for a new MCP tool. See `.claude/rules/api-nest.md` for the overrides.
