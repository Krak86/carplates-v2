# MCP server for AI agents - plan

Status: **phase 1a built 2026-12-11** (endpoint + `search_knowledge` / `similar_models`; stats / catalog tools, discovery, docs still open). Decided: a **remote** MCP endpoint (option 1 below), phase 1 = public stats + knowledge
search. Open: phase 2 (plate / VIN tools). Backlog boxes live in PLAN.md "MCP server".

Context: until now the stance was "no MCP" (`assistant-plan.md`, `features-reference.md` "Agent discovery": no per-vehicle endpoints in
`llms.txt` or the public OpenAPI). Agents already find the public stats through `/.well-known/ard.json` +
`/.well-known/openapi.json` (`apps/api/src/openapi/public-doc.ts`, `PUBLIC_API_PATH_PREFIXES`). This plan sets out what MCP adds, how it
would be shipped and which data may go out.

## What MCP gives us

- **Gain:** a Claude / ChatGPT / Cursor user adds one connector and can ask "how many Teslas were registered in Kyiv in 2026?". The agent
  gets typed tools instead of scraping HTML, and every answer links back to carsua.app. Also a discovery channel (MCP Registry,
  connector directories).
- **Cost:** one more public surface to rate-limit, monitor and keep in step with the API. Agents bring few page views (no ads, no PWA
  installs), so traffic will be small at first.
- **Verdict:** worth doing as a small remote endpoint (about 1-2 days). The plate / VIN question below is the real decision.

## Plate / VIN tools: pros and cons (phase 2, undecided)

|         | Pros                                                                                                          | Cons                                                                                                                                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Value   | The thing people actually want from an agent: "check this plate / VIN before I buy". Stats alone are a niche. | -                                                                                                                                                                                             |
| Data    | Registry rows are open data (data.gov.ua), VIN decode is NHTSA (public domain).                               | `PlateLookupResponse` also carries sections built on scraped / third-party sources (`legal-and-monetization.md`). The tool needs its own narrower response.                                   |
| Abuse   | Existing caps apply (`PLATE_LOOKUP_THROTTLE` 100/min, `VIN_DECODE_THROTTLE` 30/min in `common/throttle.ts`).  | MCP makes bulk enumeration easier to script. Agent traffic comes from a few cloud IPs, so a per-IP limit either throttles all users of one client together or lets a scraper hide among them. |
| Privacy | No owner names in the data.                                                                                   | Plate to car + region + history is still sensitive and can be joined with other sources.                                                                                                      |
| Traffic | Answers can carry a `carsua.app/<plate>` link.                                                                | The agent may answer without the user ever opening the site.                                                                                                                                  |
| Policy  | -                                                                                                             | Reverses the documented stance: `llms.txt`, the public OpenAPI rules, `assistant-plan.md`, `features-reference.md` all change.                                                                |

**Middle ground, if wanted:** `lookup_plate` / `decode_vin` returning **registry-only fields** (make, model, year, color, fuel, region,
last registration date, history count) plus the link. Nothing scraped. A tighter MCP cap (for example 20/min, 200/h) and **no list or
search-by-attribute tools**, so the data cannot be enumerated by query. Optional later: a free API key for these tools (per-key quota
instead of per-IP).

## Distribution: three options

1. **Remote MCP endpoint (Streamable HTTP), `https://carsua.app/api/mcp`.**
   - Users: Claude.ai / Desktop > Settings > Connectors > "Add custom connector" > paste the URL; Claude Code
     `claude mcp add --transport http carsua https://carsua.app/api/mcp`; ChatGPT developer-mode connectors, Cursor and VS Code accept a URL too.
   - Us: one more route in `apps/api`, deployed with the normal API deploy. No package to publish, everyone is always on the latest version.
   - Choose it when the data already lives on our server (it does) and the users are non-developers in chat apps.
2. **npm stdio package (`npx -y carsua-mcp`).**
   - Users: paste a JSON block into their client config; the package runs locally and calls our public HTTP API.
   - Us: a separate package to version and publish (npm account, 2FA, provenance), and old versions stay installed. It still needs the
     public HTTP API underneath, so it only wraps option 1's data.
   - Choose it only for local-only work (user's files, offline) or clients without remote support. Neither applies, **skip it**. A
     remote-only server can still be listed in the MCP Registry without npm.
3. **WebMCP (`navigator.modelContext.registerTool` in the SPA).**
   - Users: a browser agent visiting carsua.app sees our tools while the tab is open.
   - Us: a little frontend code reusing the existing TanStack queries, no server surface. Experimental: reports (May to mid 2026) say no
     mainstream agent calls site tools yet, Chrome / Edge have it in preview or origin trial, and the name may move to
     `document.modelContext` (verify against the W3C draft first).
   - Choose it only as a cheap extra once a mainstream agent uses it. It does not replace option 1.

**Where to look when choosing:** modelcontextprotocol.io (spec, transports), registry.modelcontextprotocol.io, the Claude "custom
connectors" help page and the OpenAI connectors docs (which clients take remote URLs, auth needs), the WebMCP explainer
(github.com/webmachinelearning/webmcp) for browser status, and our own `legal-and-monetization.md` + `features-reference.md` "Agent
discovery" for what data may go out.

### How well-known servers ship (web research 2026-12-08, sources are vendor-adjacent blogs, treat as indicative)

| Server                   | Remote URL    | npm / local                 | Auth                         | Why                                                       |
| ------------------------ | ------------- | --------------------------- | ---------------------------- | --------------------------------------------------------- |
| GitHub (official)        | yes           | local binary / Docker       | OAuth or PAT                 | SaaS data; local build for enterprise setups              |
| Playwright (Microsoft)   | no            | `@playwright/mcp`           | none                         | drives a browser on the user's machine                    |
| Chrome DevTools (Google) | no            | `chrome-devtools-mcp`       | none                         | same, local Chrome                                        |
| Context7 (Upstash)       | yes           | `@upstash/context7-mcp` too | anonymous, optional free key | public read-only docs data: **closest match to carsua**   |
| Notion                   | yes (primary) | older npm package           | OAuth                        | moved to remote                                           |
| Linear                   | yes           | no                          | OAuth                        | SaaS data, remote only                                    |
| Cloudflare               | yes           | no                          | OAuth                        | SaaS data, remote only                                    |
| Stripe                   | yes           | `@stripe/mcp` too           | OAuth / API key              | remote for chat apps, npm for developers with a local key |
| Sentry                   | yes           | `@sentry/mcp-server` too    | OAuth / token                | same split                                                |
| Supabase                 | yes (primary) | older npm package           | OAuth                        | moved to remote                                           |

Patterns: data on the vendor's server means a remote URL (newer servers ship nothing else); npm-only is for tools that need the user's
machine (browser, files), which carsua does not; none of the ten ships WebMCP; auth is OAuth only where there is per-user data, so
carsua follows the **Context7 model** (anonymous, per-IP limits, optional free key later).

**Decision:** option 1 now, option 3 only as a later experiment, option 2 no.

## Vectors: reuse the Phase A work, build nothing new

- MCP needs no AI of our own: the **client's** model reasons and writes, we only return data. Phase B of `ai-chat-plan.md` (Gemini + SSE)
  is not needed. MCP is in effect Phase C ("registry tools in the chat") driven by someone else's LLM. This plan stays separate from
  `ai-chat-plan.md` because it depends only on the finished Phase A, and most of it is public-API policy, distribution and legal.
- The existing retrieval is what an agent needs. Tool `search_knowledge` wraps `SemanticSearchService`
  (`apps/api/src/semantic-search/semantic-search.service.ts`) with the input of `semanticSearchQuerySchema`
  (`packages/shared/src/semanticSearch.ts`: `q`, `lang`, optional `source` of `SEMANTIC_SOURCES` = help / law / catalog / recall, `limit`)
  and returns `SemanticHit` (title, snippet, url). No new tables, no re-indexing, no new embedder.
- `similar_models` wraps `SimilarModelsService` (stored vectors, no embedding).
- A query embedding costs CPU on every cache miss, so `MCP_THROTTLE` is no looser than `SEMANTIC_SEARCH_THROTTLE` (40/min, 300/h) for the
  whole route.
- New vector sources (for example A5 common faults) appear in the tool automatically. A source built on scraped text must be excluded
  from MCP (`legal-and-monetization.md`).

## Implementation backlog

1. Pin `@modelcontextprotocol/sdk` to the exact version current on implementation day (never `latest`).
2. `apps/api/src/mcp/`: `mcp.module.ts`, `mcp.service.ts` (builds the `McpServer`, registers tools), `tools.ts` (names, descriptions, Zod
   input schemas: one source for listing and validation), `helpers.ts`.
   - Stateless Streamable HTTP (`sessionIdGenerator: undefined`, `enableJsonResponse: true`): one request in, one JSON reply out, so it works
     behind Cloudflare and with several API replicas.
   - **As built:** a normal Nest controller (`mcp.controller.ts`) using the SDK's `WebStandardStreamableHTTPServerTransport` (Fetch `Request` in, `Response` out), NOT a raw Fastify route: a raw route would skip the Nest guards (throttle, origin). `@Res({ passthrough: true })` is used only to set the status (notification = 202). One `McpServer` + transport per request.
   - Path `/api/mcp`, so the global `ThrottlerGuard` counts it (`skipThrottle` only counts `/api/*`); add `MCP_THROTTLE` to
     `common/throttle.ts`. `OriginGuard` passes non-browser POSTs and blocks cross-site browser POSTs, which is what we want.
   - Env flag `MCP_ENABLED` in `apps/api/src/env.ts` (kill switch, like `MARKET_UA_ENABLED`).
3. Phase 1 tools call existing services directly (no HTTP self-calls): the set of `PUBLIC_API_PATH_PREFIXES` (stats brands / regions /
   monthly / growth / ev, wanted stats, auctions stats, catalog makes / models), plus `search_knowledge` and `similar_models`. Every result
   carries a `carsua.app` URL.
4. Phase 2 (only if approved): `lookup_plate` / `decode_vin` with `normalizePlate` from `@carplates/shared` and a registry-only Zod schema in
   its own shared file (`packages/shared/src/mcp.ts`, so saved offline data is not discarded), mapped from `PlateService.lookup` /
   `VinService`.
5. Discovery: endpoint in `.well-known/ard.json` + `ai-catalog.json` (keep identical), a line in `llms.txt`, a "For AI assistants" note on
   `/about` (ua / ru / en packs, no em dash), submit to the MCP Registry as a remote server.
6. Docs: the matching `.claude/skills/` checklist "new endpoint", `features-reference.md` section, `commands-reference.md` (local test).

## MCP Registry submission (after the first prod deploy)

Remote-only server, so no npm package. Steps: install `mcp-publisher` (github.com/modelcontextprotocol/registry), `mcp-publisher init` writes `server.json`
(`name` `com.carsua/carsua` or `app.carsua/carsua` as the reverse-DNS namespace, `description`, `version`, `remotes: [{ "type": "streamable-http", "url": "https://carsua.app/api/mcp" }]`),
then `mcp-publisher login dns` (a TXT record on carsua.app, or `login http` with a file under `/.well-known/`) proves the domain, then `mcp-publisher publish`.
Verify the field names against the registry's current `server.json` schema first (it is still moving). Re-publish when the tool list changes.

## Verification (when built)

- Unit `mcp.service.test.ts`: tool list matches `tools.ts`; bad input gives an MCP error; results carry a link; `search_knowledge` returns
  the same hits as `GET /api/search/semantic` for one query. Phase 2: no scraped-source fields in the response.
- Local: `npx @modelcontextprotocol/inspector` against `http://localhost:3000/api/mcp`, call each tool;
  `claude mcp add --transport http carsua-local http://localhost:3000/api/mcp` and ask a stats question.
- Throttle: loop past `MCP_THROTTLE` gives 429; `MCP_ENABLED=false` gives 404.
- After deploy: add the URL as a custom connector in Claude.ai, ask one question, confirm Cloudflare does not challenge the POST, Sentry quiet.

Checked 2026-12-11 against the registry docs: draft is `infra/mcp/server.json` (`$schema` `.../schemas/2025-12-11/server.schema.json`, `description` max 100 chars,
at least one of `packages` / `remotes` / HTTPS `websiteUrl`). Domain namespace is the reverse domain (`app.carsua/carsua`). DNS proof: Ed25519 key, apex TXT
`v=MCPv1; k=ed25519; p=<pubkey>` (not a selector subdomain), then `MCP_PRIVATE_KEY=<hex> mcp-publisher login dns --domain carsua.app`. HTTP proof: file at
`/.well-known/mcp-registry-auth` (no redirects, max 4096 bytes). Not yet verified against `server.schema.json` itself (required list, version regex).

## Answer size

Every tool answer stays under `MAX_RESULT_CHARS` (100k characters, `helpers.ts`); `jsonResult` returns an MCP error past it. `registry_stats` `overview` keeps the 50 biggest
brands and bodies (`brandCount` / `bodyCount` hold the full counts; topic `brands` has the 100 biggest). Measured on prod-size data 2026-12-11: overview 3.3 MB -> 21 KB; the
other tools were already 2-52 KB.

Published 2026-12-11 as `app.carsua/carsua` 1.0.0 (mcp-publisher from the registry GitHub releases, asset `mcp-publisher_windows_amd64.tar.gz`, NOT the `registry_*` assets, those are the registry server). Re-published 2026-12-14 as 1.1.0 (tools 7 -> 10; `description` must stay <= 100 chars, 99 now; `mcp-publisher` 1.8.31, `MCP_PRIVATE_KEY` is the HEX of the last 32 bytes of the PKCS8 PEM in `secrets/mcp-registry-key.pem`, not the PEM text: PowerShell `[Convert]::FromBase64String` of the body, take `$b[-32..-1]` as `x2` hex, length 64). To update: bump `version` in `infra/mcp/server.json`, run `mcp-publisher login dns --domain carsua.app` again, then `mcp-publisher publish`.
