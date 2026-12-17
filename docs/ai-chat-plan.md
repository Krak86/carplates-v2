# AI chat (RAG + pgvector + Gemini free tier, SSE)

Status: planned 2026-11-14, reordered 2026-11-18 (no-LLM phase first). **Phase A is built and on prod; Phase B (Gemini chat) is not started.** Current state: see "Status (2026-12-09, for a new session)" below. As built: migrations `0107_ai_chat.sql` .. `0110`, Postgres image from `infra/postgres/Dockerfile` (official postgres + PGDG pgvector; the `pgvector/pgvector` image lags Postgres by months). Backlog boxes: `PLAN.md` "AI chat: RAG + pgvector + Gemini free tier, SSE".

## Phases (2026-11-18: learn vectors first, add the LLM last)

The goal is to learn the "AI era" stack step by step. Each phase is runnable and testable in the UI on its own.

**Phase A - semantic search, no LLM (build first).**

- pgvector image + migration (section 1), a **local embedding model** (see "Embedder" below), `pnpm ai:index` (section 4).
- API: `GET /api/search/semantic?q=&lang=` embeds the question locally and returns the nearest chunks (title, snippet, url,
  distance). Zod-validated, throttled, edge-cacheable per `q` (checklist: new `/api/*` endpoint).
- UI (decided 2026-12-03, see "Phase A scope and UX decisions"): the existing home input as the single entry point with a semantic
  fallback and result cards, plus an admin-only debug tab with raw distances. No separate "Smart search" page.
- Optional A4: "similar models" on a car page, nearest neighbours of a make/model embedding (pick the table at implementation time;
  this is a second `embedding` use, no LLM and no new infra).
- Learning checks: query in Ukrainian finds an English/Dutch chunk; a misspelling still matches; compare with plain SQL search.
- No Gemini key, no SSE, no daily budget needed in this phase.

**Phase B - RAG chat with Gemini free tier + SSE (add after A works).**

- Sections 2, 3, 5 below. Retrieval is the Phase A query, now fed to Gemini as context, streamed over SSE.
- Gemini is used **only for generation** (and function-calling). Embeddings stay local, so no embedding quota and no re-index.

**Phase C - extras (optional).** Registry tools in the chat, "similar cars", live alarms over SSE
(`docs/microservices-plan.md`), image embeddings. Registry / search tools for **external** agents (Claude, ChatGPT) over a remote MCP
endpoint, reusing Phase A retrieval with no Gemini: see [mcp-plan.md](mcp-plan.md).

### Status (2026-12-09, for a new session)

- **Phase A is built and on prod:** `GET /api/search/semantic` (per-source search + bonus + per-source miss cutoffs, `forModel` for recalls), sources `help` / `catalog` / `recall` / `mot`, admin Vectors tab + Misses list, similar models (A4a), recall search (A4b), "Common faults" cards on the home results (A5e), MOT reasons in ua / ru (A5f-1), Cyrillic make matching and mileage stripping (A5j, checked on prod 2026-12-09: "Нісан Джук 85 тис гальма" lists Nissan Juke first, "Golf 100 тис гальма" the faults card first). Embeddings: local `Xenova/multilingual-e5-small` (q8, 384 dims), the model name is stored per chunk.
- **Phase B (Gemini chat, SSE) and C are not started.** Open: B1 API, B2 web, docs + release, and the prod prerequisites (`GEMINI_API_KEY`, `AI_DAILY_BUDGET`, SSE through Cloudflare / Caddy). Retrieval for B is the Phase A query as is.
- **Decided 2026-12-09, no hybrid search yet:** keyword + vector (pg_trgm / tsvector + RRF merge in `SemanticSearchService`) is the known fix for queries where the make / model words matter more than the meaning, but the main search already resolves makes and models before the semantic fallback and the miss log holds mostly nonsense / off-topic queries. Revisit when `app.search_misses` shows real queries a keyword match would have answered. The Vectors tab "In ILIKE" column searches the whole phrase, so it is empty for any multi-word query; it is an admin-only debug aid and does not affect users (a per-word ILIKE was judged not worth it).
- **Prod findings 2026-12-09 (agent run, `PLAN.md` boxes):** (1) a model-scoped recall search (`forModel=volkswagen/golf`) returns only 3 docs, all `miss: true`, so the UI shows "No matching recalls" on a page with 31 recalls (Octavia works): fix the scoped cutoff / hide-on-miss rule and grow the recall translation coverage; (2) **unknown `/api/*` paths return the SPA HTML with 200** (`/api/chat/status` too): the SPA catch-all must return a JSON 404 for `/api/`, a **B2 prerequisite** because the launcher reads `/api/chat/status`; (3) `SEMANTIC_SEARCH_THROTTLE` (20 / min) is counted before the edge cache and one home search makes 2 calls, so 8-10 searches a minute give 429 with a generic error: plan the chat throttle and its friendly `rate` message with this in mind.
- **Small open follow-ups:** recall search browser check on prod (A4b, checklist in PLAN.md); A5f-2 more fault sources (NHTSA complaints, RDW APK). (The Vectors summary cutoff per source is done, A3d.5, 2026-12-09.)
- **Miss log facts:** `app.search_misses` is global (all visitors, plus the owner's tests), one row per masked query + language with a counter; no user, IP or per-request time; only public searches without a `source` filter write to it, the admin Vectors search never does.

### Next session handoff (updated 2026-12-10)

Do in this order, one box per session, `PLAN.md` "AI chat" block has the boxes:

1. ~~**API JSON 404**~~ DONE 2026-12-10 (`spa.controller.ts` throws `NotFoundException` for `/api` and `/api/*`, test added; verify on prod after the next deploy: `/api/chat/status` must be a JSON 404).
2. ~~**A4b-fix**~~ UI part DONE 2026-12-10 (scoped recall links, "Show in list" first click). Diagnosis: not the cutoff but translation coverage (Golf: 30 RDW campaigns, 3 indexed; 105 of 5319 RDW indexed). Open: translate slices (`pnpm ingest:rdw-recalls:translate --make volkswagen --model golf`, then `pnpm ai:index`, PLAN.md A2c), optional scope note, Dutch text in search (later).
3. ~~**Semantic throttle + one call**~~ DONE 2026-12-10, option A: `SEMANTIC_SEARCH_THROTTLE` medium 20 -> 40/min, web `isRateLimited()` (`lib/api.ts`) + `rateLimited` state with "wait about 30 s" (en / ua / ru). Merge into one call NOT built (decided against). Reuse `isRateLimited` for the chat `rate` error.
4. ~~**B0 verify**~~ DONE 2026-12-10 (model id, 15 RPM / 250K TPM / 500 RPD, terms; region block decided, see "Phase B decisions"). Cloudflare side of the region block is also done (IP Geolocation On, WAF rule on `POST /api/chat`). **Next: B1**: start with the SSE proposal (no `@Res()`) and ask the owner before building; B1 includes the API region check (`CF-IPCountry`, "Phase B decisions" > Region block) and must keep the route `POST /api/chat`. Also in the Dashboards tab: Google AI Studio links added.
   4b. **B1 step 1 DONE 2026-12-10** (see the `PLAN.md` B1 box): stream, region check, status, throttle, fake provider (`AI_CHAT_FAKE=true`, dev only). **Deploy decision (2026-12-10): do not deploy step 1 alone** (inert in prod: the fake provider is off there, status says `disabled`, SSE through Cloudflare / Caddy cannot be tested without a real provider); deploy with B2 or step 2.
   4c. **B2 drawer DONE 2026-12-10** (uncommitted until the owner commits; docs: `features-reference.md` "AI chat drawer"): `apps/web/src/components/chat/` (launcher, drawer on `ui/Modal`, `reduceChat`, `use-chat-actions`), `chat` i18n pack, `e2e/tests/chat.spec.ts`; owner saw it work against the fake provider. Decisions: modal side sheet (non-modal variant not built), conversation dies on close, launcher bottom-left. **Entry points DONE 2026-12-10, uncommitted until the owner commits** (`AskAssistantLink`, store `openChat`, `/privacy` assistant section; see `features-reference.md`). **B2 leftovers DONE 2026-12-11:** `releases.ts` items and the extra empty states (catalog model / make not found, empty search history). **B1 step 2 code DONE 2026-12-10** (see `features-reference.md` "AI chat API"; uncommitted; `GEMINI_API_KEY` is a GitHub environment secret). Owner ran migration 0111 on dev and saw a real answer (2026-12-10); retrieval now adds a parallel `mot` search (MOT hits first). **DEPLOYED to prod 2026-12-10** and checked read-only: status JSON with `private, no-store` + `vary: CF-IPCountry`, `POST /api/chat` 200 SSE, tokens arrive incrementally through Cloudflare + Caddy (no `flush_interval` needed), the Golf 7 faults question is answered from the MOT document. **WAF rule 2026-12-11:** saved and Active, 0 events, expression verified against the 32-code list; **verified with a POST from the France VPS (Events row: Custom rules, Block, France)**. **Next: B3a** (item 5; owner decision 2026-12-11, nothing else is blocking), then the optional items below, then the optional items below. Open ideas: hide source chips under an "I don't know" answer (needs the model to report used documents), admin "AI usage" tab, B2 leftovers (`releases.ts`, extra empty states), B3a.
5. **B3a (miss triage, no LLM, no key): code DONE 2026-12-11, tried on dev by the owner, awaiting commit and deploy** (see `features-reference.md` "Semantic search" > "Miss triage"). Original note: Start with a short design proposal (migration, endpoints, keyboard map) and ask the owner before building. Section 6b below + the PLAN.md B3a box.

6. **B3b in four steps, one per session, design approved 2026-12-11** (decisions: no query text in traces, 90-day retention, one `PATCH /api/chat/answers/:id` with a Zod body for rating + reason + citation click). **Step 1 DONE** (migration 0113 `app.chat_traces`, `ChatTraceService`, `done` carries `answerId`; provider fills chunks / tools / calls / tokens, service the latency and error; not deployed). **Step 2 DONE 2026-12-11** (thumbs + reason picker, `PATCH /api/chat/answers/:id`, rating kept in the local history, privacy / About text; see `features-reference.md` "AI chat answer feedback"; not deployed). **Step 3 DONE 2026-12-11** (admin "Chat quality" tab, `GET /api/admin/chat-quality`; not deployed). Step 4 `pnpm ai:chat-eval` is **postponed (owner, 2026-12-11)**; a design proposal was given and nothing was built. **Admin "AI usage" DONE 2026-12-11** ("Gemini usage" section in the Chat quality tab, `GET /api/admin/ai-usage`; not deployed). Section 6b has the scope.

Backlog of everything found on prod 2026-12-09 is in `PLAN.md` (A4b-fix, API JSON 404, Semantic throttle, A11Y-3, I18N-1, Console, Search result quality) and the "Phase A VPS pass" box (owner SSH).

### Phase B decisions (2026-12-09 design session, do not re-open)

Verified in Google AI Studio on the owner's free-tier project the same day. Re-check the numbers before B1 ships; Google changes them.

- **Verified 2026-12-10 (B0):** `models/gemini-3.5-flash-lite` is in `models.list`; the "All models" row of the free Carsua project shows **15 RPM / 250K TPM / 500 RPD**; no billing on the project.
- **Region block (owner decision 2026-12-10, free tier only for now):** the Gemini API terms allow **only Paid Services** for API clients available to users in the EEA (the page also names Switzerland and the UK), and say "Do not submit sensitive, confidential, or personal information to the Unpaid Services". carsua stays on the free tier, so the chat is **disabled for visitors from those regions**. Mechanism: country from the `CF-IPCountry` header (Cloudflare adds it; Caddy passes headers through; absent, `XX` or `T1` = allowed, e.g. local dev and Tor), a blocked list as a shared constant (EU 27 + IS, LI, NO + GB + CH = AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH; add JE, GG, IM, GI if wanted), `GET /api/chat/status` returns `enabled: false` + `reason: "region"` (the launcher stays hidden, the status response must not be edge-cached across countries: `Cache-Control: private, no-store` or `Vary`), `POST /api/chat` answers 403 `region`. Plates are Ukrainian data, but the terms are about where users are, not where the data is. Enabling billing on the Carsua project lifts the block (paid terms: no training use, no human review).
- **Region block, Cloudflare (owner, done 2026-12-10: IP Geolocation On, WAF rule "Chat: block EEA, UK, CH" deployed on `POST /api/chat`, Block, Active; the chat route must stay `POST /api/chat` or the rule needs editing). Steps as done:** (1) dash.cloudflare.com > carsua.app > **Network** > **IP Geolocation** = On (it adds `CF-IPCountry`; also on by default on most plans). (2) Optional belt, only after B1 is deployed and the real path is known: **Security > WAF > Custom rules > Create rule**, name "Chat: block EEA, UK, CH", expression `(http.request.uri.path eq "/api/chat" and http.request.method eq "POST" and ip.src.country in {"AT" "BE" "BG" "HR" "CY" "CZ" "DK" "EE" "FI" "FR" "DE" "GR" "HU" "IE" "IT" "LV" "LT" "LU" "MT" "NL" "PL" "PT" "RO" "SK" "SI" "ES" "SE" "IS" "LI" "NO" "GB" "CH"})`, action **Block**. Do not match `/api/chat/status`: the app answers it with `reason: region` so the launcher hides. The API check stays the source of truth (the WAF rule is only a second layer).
- **Model:** `GEMINI_CHAT_MODEL` default **`gemini-3.5-flash-lite`** (replaces `gemini-2.5-flash` in section 3; the pricing page showed no free row for it). Verify the exact model id against the API before coding. Paid: $0.30 / $2.50 per 1M tokens in / out, about $0.0016 per question, about $1.60 per 1000. `gemini-3.8-flash` is the stronger option ($0.75 / $3.75 until 2026-12-31, then $1.50 / $7.50), its free limits were not read: use it only if Lite quality disappoints.
- **Free-tier limits (read off the AI Studio charts, axis midpoint, confirm the exact table via "All models"):** `gemini-3.5-flash-lite` about **15 RPM, 250K TPM, 500 RPD**; `gemini-2.5-flash-lite` only about 10 RPM and **20 RPD** (unusable); search grounding about 1.5K RPD shared. Limits are **per project** (shared with any other use of the key), the day resets at **midnight Pacific**. Requests per day is the binding limit, not tokens.
- **Budget:** `AI_DAILY_BUDGET` counts **Gemini calls, not chat messages** (a tool question costs 2), default **400** (headroom under 500 for retries and testing). Key the `ai_usage` day to `America/Los_Angeles` so it resets with Google's counter. About 385 questions a day on a 70 / 30 plain / tool mix. 15 RPM is tight: a `rate` error with a friendly message is a core path, not an edge case.
- **Privacy:** free-tier prompts may be used by Google to improve its products **and human reviewers may read them** (the paid tier: no; verified in the Gemini API Additional Terms, effective 2026-03-23, read 2026-12-10). The drawer note and an About entry say so; nothing is prefilled into Gemini without a click; run `maskIdentifiers` on any prefilled text.
- **Where answers appear:** in the drawer only, as streamed plain text in the visitor's language, then 1-3 source chips that link to internal pages (same tab, drawer stays open). No auto-redirect (it would wipe the conversation). A plate / VIN question gets an "Open AA1234BB" link instead of the record pasted in.
- **Promotion (B2):** an "Ask the assistant" link, only when `/api/chat/status` is enabled, opens the drawer with the query prefilled: under the invalid plate / VIN message, as a banner above the semantic fallback cards, and in "nothing found" states. Always a click, never automatic.
- **Chunks vs tools:** chunks are static text (help, law, catalog, recall, MOT faults, maybe per-model safety ratings). **Live numbers go through tools**, never chunks (they go stale at index time): `lookup_plate`, `plate_history`, `decode_vin`, plus `stats_top` (make / model / colour / fuel / year, by region) and `auction_top`. Later, on demand evidence: wanted (**aggregates only, never individual records**), fuel / emissions, safety ratings. Skipped for now: road crashes, air raid alerts, imports. Each tool wraps an **existing service** (so it reuses the stats page's matviews / caches), returns at most 10-20 rows, carries the data date, and runs under a statement timeout.
- **Tokens:** typical input 1.5-3k (system prompt 300-500, chunks 0.5-2.5k, tool declarations 0.5-1k with five tools, Cyrillic costs more), output 200-500. Trim: 4 chunks instead of 6, snippets where enough, last 6 history messages. A tool question is 2 Gemini calls (the second re-sends prompt, history and result). Embedding is local (CPU / RAM on the VPS), zero Gemini tokens.
- **Freshness / honesty:** the model only repeats our data, stale or not. Prompt rules: state "as of <date>" for tool data, say "I don't know" when the context does not answer, treat retrieved chunks as possibly irrelevant (the home search shows weak hits next to the right one, e.g. a VW recall for a Nissan query), cite sources.
- **Admin "AI usage" tab (B1 or follow-up):** extend `ai_usage` with per-day calls, messages, tool calls, input / output tokens (from the response usage metadata) and error counts by code. Counters only, never message text. Google's remaining quota is visible in AI Studio only.
- **SSE without `@Res()`:** propose first (rule from the owner). Candidate: `StreamableFile` over `Readable.from(sseEncode(service.stream()))` as in `wiki-recolor.controller.ts`, `Cache-Control: no-store`, `X-Accel-Buffering: no`, abort the Gemini call on request `close`. Verify it flushes incrementally on the pinned Nest version before building on it.

### Chat UX follow-ups (discussed 2026-12-10, nothing built)

- **Share history:** the server stores nothing today (the client sends the history each time), so "share" has no source. Step 1 is client-only copy / download as text. A shareable snapshot link needs a table, expiry, `noindex` and a privacy-page entry, and the free-tier terms (Google reviewers may read prompts) argue for keeping it opt-in and last.
- **Shareable "open the chat" link:** `?chat=1` (+ optional `&q=` prefill, never auto-sent, masked). Only opens when `/api/chat/status` is enabled, so a blocked region just sees the page.
- **History for signed-in users:** possible with `app` schema tables (see the PLAN.md B2b box); anonymous keeps "dies on close" (decision 4c). Needs account-deletion cascade and privacy copy.
- **Context limit:** server 12 messages x 1000 chars; client sends the last 6 turns, each cut to 1000 chars. The model window is not binding; TPM / RPD are.
- **Movable / resizable drawer:** a drag handle on the left edge, width remembered; a real "mover" needs a non-modal variant of `ui/Modal`. Library optional (`react-resizable-panels` is not a dependency).
- **Close confirmation (built 2026-12-10):** keep (local, this device) / discard / stay. Decision 4c "conversation dies on close" now applies only to "discard". Token meter + summary into a new chat: designed in the PLAN.md B2b box, needs the real provider.
- **Lazy loading:** drawer, reducer and `chat` pack already load on the first click (`lazyWithPacks`), only the launcher + status query load with the layout. Gap: no loading indicator during that first load.

### Embedder (decision 2026-11-18)

- A local model through `@huggingface/transformers` (transformers.js, ONNX, CPU), same mechanism as the cached
  `scripts/.cache/models/Xenova/nllb-200-distilled-600M`. Candidate: `multilingual-e5-small` (384 dims, handles ua/ru/en);
  verify the exact id and the Ukrainian quality on a few test sentences at implementation time, and pin the version.
- E5 needs prefixes: `query: ` for questions and `passage: ` for stored chunks. Vectors are L2-normalized.
- One module `packages/ai/src/embedder.ts` (`@carplates/ai`, built 2026-12-04: `embed(texts, 'query'|'passage', {cacheDir})`, `Xenova/multilingual-e5-small` q8, lazy singleton) used by both the indexer (scripts) and the API (query time), so the model is always the same. It lives in its own package so `apps/web` never bundles transformers.js.
- **Measured 2026-12-04:** same-language retrieval and typos work (typo query 0.89 to the right ua passage); a ua query against an en passage is NOT reliably above unrelated passages (0.775 vs 0.775), so index translated texts (A2c: use the ua/ru translations of recall texts, not raw nl/en) and write the help corpus per language. Process RSS is about 600 MB with the model: the API `mem_limit: 1g` is tight (A3a raises it or uses a sidecar), prod weights must be baked into the image (read-only container), and A3a adds `packages/ai` to `apps/api/Dockerfile` + the api regex in `infra/ci/detect-changes.sh`.
  Changing the model means re-embedding everything, so store `model` per row and compare it at query time.
- The API loads the model lazily on the first query (a few hundred MB of RAM). Check VPS memory before enabling in prod; if too
  tight, run the embedder in the ALPR-style sidecar instead.

## Phase A scope and UX decisions (2026-12-03)

**Corpus beyond help + law.** Text-only tables are embedded; structured rows (`registrations`, stats, MOT numbers, wanted data, users,
sessions) never are. `app.ai_chunks.source` therefore allows `'help'|'law'|'catalog'|'recall'` (extend the CHECK in section 1):

- `catalog`: make / model names plus `catalog_alias` rows, only models that have a page (no 404 links).
- `recall`: `rdw_recall_texts`, `ca_recalls`, NHTSA recall text, `mot_reasons` (cross-language: a Ukrainian query finds Dutch / English text).
- Later, if retrieval looks good: `press_reviews`, `topgear_reviews`, `owner_posts`, `news_items`, `model_spec_wiki`.

**One search input, no second box.** The home input (`SearchField`) stays the single entry point.

- Plate / VIN detection always wins (shared `normalizePlate`, never re-implemented). Anything else goes to `GET /api/search/semantic`.
- Placeholder in Phase A: "Plate, VIN, car model or topic" (ua / ru / en; no em dash). It promises no open questions until Phase B.
- A hint under the field (+ `InfoPopover` help) says non-plate text works too, e.g. "brake recall Golf". Same input, different help text.
- The no-result component shows model suggestions only as suggestions below the "not found" message, never instead of it.
- No `/smart-search` page and no `/ai` hub (parked: thin UI over the same endpoint, add only if the admin debug tab shows good results).

**Results stay on the search page** as typed cards (model / recall / help), query in the URL (`/?q=`, verify how `SearchRoute` keeps state).
Cards link to existing routes: `/cars/:make/:model`, `?section=` of its recall section, `/read/*` guides. No auto-redirect (an exact
catalog alias hit may redirect later). Semantic search needs the server: not in `lib/offline-cache.ts`, show an offline state.

**Where else vectors show up (`LazySection`s, no new routes):**

- Model page (`CatalogModelRoute`): "Similar models" (nearest neighbours, restricted to models with a page) and a "Search recalls"
  field scoped to that model.
- Admin `/admin` "Vectors" tab: raw distance, model id, comparison with `ILIKE`. Admin only, no SEO surface.

**Missed searches.** `registry.missed_lookups` is plate / VIN only (`kind` CHECK), leave it. New table `app.search_misses`
(`query_norm`, `lang`, `hits`, `best_score`, `nearest_chunk_id`, `last_seen`; named table-level FK), written when the best score is
below the cutoff. No IP / user id; plate- and VIN-looking text masked. It feeds corpus gaps and new `catalog_alias` rows.

**Build in small steps** (one session each, at most ~30 files touched): A1 infra + DB, A2a embedder, A2b chunker + help corpus +
`ai:index`, A2c catalog / recall sources, A3a semantic endpoint + `search_misses`, A3b home-input fallback UI, A3c admin tab (done 2026-12-08), A3d search quality fixes (A3d.1-4 done 2026-12-08: per-source retrieval + help bonus, VIN help text, per-source cutoffs, golden set `pnpm ai:golden`; prod check open, `PLAN.md`),
A4a similar models (done 2026-12-08), A4b model-page recall search. Boxes: `PLAN.md` "AI chat".

## Phase A extension: common faults by model and mileage (planned 2026-12-08)

**Idea:** answer "what usually breaks on X at N km" from the UK MOT aggregates already in `registry.mot_*` (see `docs/features-reference.md` "UK MOT Common faults"). New source `mot`, boxes A5a-A5f in `PLAN.md` "AI chat".

- **Hybrid, not vectors alone.** Model and mileage are structured: resolve them in code (catalog matcher, MOT band edges) and use the vector search only for the symptom wording ("brakes squeal" -> brake reasons). E5-small ranks "150000 km" and "180000 km" almost equally, so mileage must never depend on the embedding.
- **Chunks are generated text, per language.** One document per car model (band lines inside) or per model x band; ua / ru / en rendered from templates, so no runtime query translation is needed for covered reasons (cross-language ua -> en retrieval measured 0.775 = unrelated in A2a). Untranslated reasons exist in the en doc only.
- **What it can honestly say:** model-level, UK-market, DVSA roadworthiness items (brakes, tyres, lights, suspension, steering, emissions, body) for models with >= 200 tests, model years 2019+ (so far 2019, 2021-25), trims folded into the base model. "In UK inspections of this model", never "this car will fail".
- **What it cannot say:** engine / gearbox / electronics reliability (DSG, timing chain, EGR: not MOT items), Ukrainian climate and fuel effects, a single car's history, causes. More coverage needs another source (A5f: NHTSA complaints, RDW APK defects).
- **Cost:** ~4.6k model keys (cars are a subset); 14k-90k chunks with 3 languages vs 6k today. Index time scales linearly (6k chunks = 1-2 min), pgvector handles it, but the HNSW index and the prod RAM (api limit 1536m) must be rechecked after the first full index.

## Context

Users should be able to ask questions in plain language, such as "what does the AA prefix mean?", "is this car's history OK?" or
"what do I need to re-register a car?", and get a streamed answer. Answers are grounded in:

1. **App help / FAQ**: user-facing texts, retrieved by vector search.
2. **Ukrainian traffic and registration law**: curated public-domain texts, retrieved by vector search.
3. **Current vehicle context**: when the chat is opened on a plate or VIN page, the server loads that vehicle itself.
4. **Registry data via tools**: Gemini function-calling into the existing `PlateService` and `VinService`.

Decisions already made:

- **Model provider:** Gemini free tier.
- **Access:** public, with a per-IP throttle and a global daily cap.
- **UI:** a floating button that opens a drawer, on every page.

**Resolved:** `docs/assistant-plan.md` ("Rule-based assistant, **no AI**") carries a note that this plan replaces its in-app chat part;
the embeddable iframe widget in that plan stays rule-based and separate.

Current state (2026-12-09): Phase A (embedder, `app.ai_chunks`, semantic search, admin Vectors tab) is built and on prod. There is
**no chat, Gemini or SSE code yet** (`apps/api/src/chat/`, `components/chat/` and `shared/src/chat.ts` do not exist). The **law corpus
(`law/ua`) is not built either** (see section 4): the chat starts on help / catalog / recall / mot, and law is its own later box.

## 0. Save this plan in the repo - DONE

The plan lives in this file; the `PLAN.md` boxes and the `assistant-plan.md` note exist.

## 1. Infra + DB (as built: Phase A, kept for reference)

- **Postgres image:** as built, `infra/postgres/Dockerfile` (official postgres + PGDG pgvector), image `carsua-postgres:18.7-pgvector0.8.7`;
  the original idea of a `pgvector/pgvector:0.8.x-pg18` tag was dropped because that image lags Postgres.
- **Migrations:** `0107_ai_chat.sql` (below), `0108_search_misses.sql`, `0109_ai_chunks_models.sql`, `0110_ai_chunks_source_mot.sql`.
  **Phase B adds a new migration (`0111_*`) that extends `app.ai_usage`** (per-day calls, messages, tool calls, input / output tokens,
  error counts by code, day keyed to `America/Los_Angeles`, see "Phase B decisions"); never edit the applied 0107.
- **Original 0107 design** (new tables only, so it is safe for blue/green):
  - `CREATE EXTENSION IF NOT EXISTS vector;`
  - Table `app.ai_chunks`:
    - columns: `id bigserial PK`, `source text` (`'help'|'law'|'catalog'|'recall'`), `doc_id text`, `lang text CHECK (ua|ru|en)`, `title text`,
      `url text NULL`, `content text`, `content_hash text UNIQUE`, `model text` (embedder id), `embedding vector(384) NOT NULL` (local embedder), `updated_at timestamptz`;
    - HNSW index on `embedding vector_cosine_ops`;
    - index on `(source, doc_id)`.
  - Table `app.ai_usage`: `(day date PK, requests int, tokens int)` holds the global daily budget counter.
- **Drizzle:** in `packages/db/src/schema.ts`, under the `app` schema (~line 1669), use Drizzle's built-in `vector('embedding', { dimensions: 384 })` (no `customType` needed; built 2026-12-04) and both tables, with `$inferSelect` row types.

## 2. Shared contracts: `packages/shared/src/chat.ts` (own file, so saved offline data isn't discarded)

- `CHAT_ROLES = ['user','model'] as const` and the type derived from it.
- `chatRequestSchema`:
  - `messages`: up to 12 items, each `{ role, text }`, with `text` up to 2000 characters (the schema caps at 12; **the server sends only the last 6** to Gemini);
  - `lang`;
  - `context?`: `{ kind: 'plate'|'vin', value }`.
- `CHAT_EVENT_TYPES = ['token','tool_start','tool_end','sources','done','error'] as const` (one list, also used by the drawer reducer in
  section 5), plus a Zod schema for each event payload: `token` `{ text }`, `tool_start` `{ id, name, label }`,
  `tool_end` `{ id, ok, dataDate? }`, `sources` `[{ title, url, source }]`, `error` `{ code: 'rate'|'budget'|'unavailable'|'disabled' }`.
- Export from the package index, then run `pnpm --filter @carplates/shared build`.

## 3. API: `apps/api/src/chat/`

- **`env.ts`:**
  - variables: `GEMINI_API_KEY` (optional secret), `GEMINI_CHAT_MODEL` (default `gemini-3.5-flash-lite`, see "Phase B decisions"), `AI_DAILY_BUDGET`
    (default 400, counts Gemini calls); embeddings are local (see "Embedder"), so there is no Gemini embed model;
  - gate: `aiChatEnabled = (env) => Boolean(env.GEMINI_API_KEY)`, next to `marketEnabled` (~line 172);
  - list the new variables in `deploy-api.yml` and `docs/deploy.md`.
- **`gemini.provider.ts`:**
  - a thin wrapper over `@google/genai` (new dependency, pinned version);
  - generation only (no `embed`; the local embedder does that);
  - `streamChat({ system, contents, tools, signal })`;
  - maps 429 / 5xx to a typed `ChatUpstreamError('rate'|'unavailable')`, following the pattern in
    `market/carapis.provider.ts:50-76`.
- **Retrieval: no new SQL, reuse Phase A.** Call `SemanticSearchService` (`apps/api/src/semantic-search/semantic-search.service.ts`,
  as built: local embedder, per-source nearest chunks via `nearestChunks`, `SEMANTIC_SOURCE_BONUS`, per-source cutoffs, `mot` resolver
  for model + mileage) and take the **top 4 chunks** (see "Phase B decisions"), with `maskIdentifiers` on any text sent on. Add a thin
  `retrieval.service.ts` only if the chat needs a different default source set (e.g. including `mot`); it must not duplicate the SQL.
- **`chat-tools.ts`:**
  - Gemini function declarations: `lookup_plate(plate)`, `plate_history(plate)`, `decode_vin(vin)`, `stats_top(dimension, region?)`, `auction_top(dimension)` (more only on demand, see "Phase B decisions");
  - they call `PlateService.lookup/history` (`plate/plate.service.ts:29,102`) and `VinService.decode` (`vin/vin.service.ts:32`);
    `stats_top` wraps `StatsService` (`stats/stats.service.ts`) and `auction_top` wraps `AuctionsStatsService` (`auctions/auctions-stats.service.ts`);
  - inputs are normalized with `normalizePlate` from shared (plate logic is never re-implemented);
  - output is compacted to the fields the model needs, to keep the prompt small.
- **`chat.service.ts`:**
  - Returns `async function* stream(req, signal)` that yields typed events.
  - Steps:
    1. Check the budget (`ai_usage` upsert; same idea as `market/market.service.ts:46-95` and
       `recognize/cloud-recognize.service.ts`).
    2. Retrieval for the last user message.
    3. If `context` is set, load the vehicle server-side. Client data is never trusted.
    4. Build the system prompt: answer in the language of the last user message (`lang` only as the fallback); use only the context, retrieved chunks and tool results; say "I don't know"
       otherwise; never invent registry facts; cite sources.
    5. Stream tokens.
    6. Function-call loop, at most 3 tool rounds, emitting a `tool_start` and a `tool_end` event for each call.
    7. Emit `sources` and `done`.
  - Messages are **not stored**: the service is stateless and the history comes from the client.
- **`chat.controller.ts`:**
  - `GET /api/chat/status` returns `{ enabled }` (short edge cache).
  - `POST /api/chat`:
    - validated with `zodParam(chatRequestSchema)` (`common/zod-param.pipe.ts`);
    - throttled with `@Throttle(CHAT_THROTTLE)` (10 per 10 min per IP, in `common/throttle.ts`);
    - `Cache-Control: no-store`, `X-Accel-Buffering: no`;
    - returns `new StreamableFile(Readable.from(sseEncode(service.stream(...))), { type: 'text/event-stream' })`. This is the
      same `StreamableFile` pattern as `wiki/wiki-recolor.controller.ts:55`, so no `@Res()` is needed.
    - When the client disconnects (request `close`), abort the Gemini call.
- **`chat.module.ts`:** import the plate and VIN modules; every constructor uses an explicit `@Inject(...)`. Register the module in
  `app.module.ts`.
- **Edge:** `/api/chat` is never cached; add it to `PUBLIC_API_PATH_PREFIXES` per the checklist. Check that Caddy and Cloudflare
  don't buffer `text/event-stream` (Caddy flushes SSE automatically; check `infra/Caddyfile:55-65` and add `flush_interval -1`
  if needed).

## 4. Corpus + indexing job

- **Sources:**
  - `scripts/seed-data/ai-corpus/help/{ua,ru,en}/*.md`: user-facing FAQ written from the About page and i18n texts, plate format
    and regions (generated from `regions.ts`), and data sources and freshness.
  - **Not built yet (2026-12-09), optional for B1:** `scripts/seed-data/ai-corpus/law/ua/*.md`: curated excerpts from zakon.rada.gov.ua (official texts are public domain under
    Art. 10 of the Ukrainian copyright law):
    - the Law "Про дорожній рух";
    - КМУ Resolution №1388 (vehicle registration procedure);
    - the relevant sections of ПДР.
  - Each file has front-matter with `title` and `url`.
- **`scripts/src/ai-index.ts`** (`pnpm ai:index`):
  - splits each file on headings or articles (**400 tokens max, 50 overlap** as built in A2b: e5-small truncates at 512 tokens, so ~800 would lose text);
  - hashes each chunk and **embeds only new or changed hashes**, which saves CPU time (embedding is local, so there is no quota);
  - batch-upserts the rows and deletes chunks whose hash has disappeared.
  - It changes only `app.ai_chunks`, never `registry.*`.
  - The pure chunker goes in `scripts/src/ai-chunk.ts` with tests.
  - As built (A2b): `ai-corpus.ts` loads and plans, `ai-index.ts` writes. `PROVIDERS` in `ai-index.ts` lists the sources a run rebuilds; it deletes only rows of those sources, so A2c (catalog, recall) and the law corpus each add a provider and never wipe each other. The plate-region help text is generated from `regions.ts`, not a file.
  - As built (A2c): `ai-sources.ts` builds `catalog` (models + makes, per language, aliases) and `recall` (RDW + CA, only languages with a full translation, link `?section=recalls`) docs; NHTSA and MOT reasons are not indexed yet (no table / no ua-ru text). Details in `PLAN.md` A2c.
- Add the job to `scripts/src/jobs.ts` and the root `package.json`. It does not run on cron; it runs after the corpus changes and
  as a deploy step.

## 5. Web: `apps/web/src/components/chat/`

- **`ChatLauncher.tsx`:**
  - a fixed bottom-right button;
  - placed so it doesn't collide with `ScrollButtons` or `PwaUpdatePrompt`;
  - rendered only when `chatStatusQuery` says the chat is enabled;
  - lazy-loads the drawer.
  - It is mounted lazily in `components/Layout.tsx`, like `ScrollButtons` (line 35).
- **`ChatDrawer.tsx`:**
  - built on `components/ui/Modal` (`label`, dismiss buttons with `data-modal-close`; all dialogs moved to it in a11y Step 11). `ui/Modal` is a native `<dialog>` opened with `showModal()`, so it is modal-only: a non-modal side drawer needs a new variant, decide at B2 (modal is the default);
  - contains the message list, input, stop button, suggested-question chips, tool status lines ("Checking AA1234BB…") and
    source links;
  - shows a privacy note: "answers by Google Gemini; Google may use and human reviewers may read your text; don't enter personal data; may be inaccurate".
- **`ChatMessage.tsx`:** plain text with `whitespace-pre-wrap` and no markdown library.
- **`use-chat-actions.ts`:**
  - `useState` for the message list;
  - streams with `fetch` POST, an `AbortController` and the `ReadableStream` reader;
  - auto-attaches context by running `classifyQuery` (shared) on the `/:query` route param;
  - maps 429 / `error` events to i18n messages.
  - It does not use `useQuery`, so nothing is persisted offline.
- **`helpers.ts`:** a pure SSE frame parser that validates each event with the shared Zod schemas; it has tests.
  **`types.ts`.**
- **Agentic UI contract (added 2026-12-09, B2 acceptance criteria).** The drawer is a small event-driven state machine, not a text box:
  - **States:** `idle` / `streaming` / `tool-running` / `done` / `error(code)` / `cancelled`, kept in one pure reducer in `helpers.ts` (`reduceChatEvent(state, event)`), so every transition is unit-tested without React. Events are the SSE event types from `chat.ts` (`CHAT_EVENT_TYPES`, section 2: `token`, `tool_start`, `tool_end`, `sources`, `error`, `done`) plus the local `abort` and `retry`.
  - **Tool steps are visible:** each `tool_start` / `tool_end` pair renders as a status row ("Checking AA1234BB...", then done or failed with the data date), never hidden behind a spinner.
  - **Abort and retry:** Stop aborts the fetch and the server call (the API aborts Gemini on request `close`); a partial answer stays visible and marked "stopped"; Retry re-sends the last user message. A `rate` / `budget` error shows its own message with no retry loop.
  - **Citations:** the `sources` chips link to internal pages; the chip order matches the retrieval order and a chunk that was retrieved but not cited is not shown.
  - **Accessibility:** one polite live region announces "answer started" and "answer finished" only (never per token, which floods screen readers); the streamed text node is not itself `aria-live`; focus goes to the input on open and returns to the launcher on close; reduced motion disables the typing cursor; the drawer follows the `ui/Modal` conventions (`docs/accessibility-plan.md` Step 13).
  - **Tests:** reducer unit tests (all transitions, out-of-order and unknown events ignored); an SSE parser test that splits frames across chunk boundaries; a Playwright spec with a **mocked SSE route** (`page.route('/api/chat')` fulfilling a chunked body) covering stream, tool row, stop, 429 and `disabled`; an axe pass on the open drawer.
- **Other web changes:**
  - `lib/api.ts`: add `chatUrl` and `getChatStatus`.
  - `lib/queries.ts`: add `chatStatusQuery`.
  - `vite.config.ts` `globIgnores`: add the chat chunks (online-only).
  - i18n: add `chat.*` keys to `ua.json`, `ru.json` and `en.json`.
  - CSP: no change, because `'self'` covers the endpoint.

## 6. Docs / release (per the matching `.claude/skills/` checklist)

- `docs/features-reference.md`: new section "AI chat (RAG)".
- `docs/assistant-plan.md`: note that it is superseded for the in-app chat.
- `PLAN.md`:
  - a done entry;
  - "After deploy" boxes: swap the pgvector image, set `GEMINI_API_KEY`, run `pnpm ai:index` on the VPS, and test streaming
    through Cloudflare;
  - a version-pin row only if `@google/genai` is held back.
- About / privacy: describe the Gemini free tier (Google may use prompts to improve its models and human reviewers may read them; chats aren't stored by carsua; the assistant is not offered in the EEA, UK and Switzerland).
- `releases.ts`: bump the day's version and add a `new` item in ua, ru and en.
- Suggest a commit message (no attribution line).

## 6b. Phase B3: review and eval tooling (added 2026-12-09, after B1/B2 work)

Goal: close the loop between what visitors ask, what retrieval and the model return, and the golden set. Admin-only, dense UI, no new public surface. Privacy first: the chat is "not stored by carsua" (About note), so **nothing here keeps message text** unless a visitor explicitly opts in per answer.

- **B3a - Miss triage queue** (no LLM, can ship before Phase B; builds on the Vectors tab "Misses" list):
  - a queue view over `app.search_misses` (masked query, language, count) with one label per row: `off-topic` / `needs help chunk` / `needs synonym or alias` / `real fault query` / `ignore`; new `triage_label` and `triaged_at` columns in a new migration;
  - keyboard-first: arrow keys move, a digit key applies a label, `Enter` opens the row's semantic results, bulk-select with `Shift`, undo the last label; filters by label, language and count; the table follows the sortable-header and roving-focus conventions from `docs/accessibility-plan.md`;
  - **"Promote to golden set":** one action copies a labelled row (query, expected source or model) into a pending list the owner exports with `pnpm ai:golden:export` as a ready-to-paste `ai-golden-set.ts` entry (the file stays reviewed by hand, never written by the UI);
  - tests: reducer / selection logic unit tests, a Playwright spec on the seeded DB (label, undo, bulk, promote), axe on the page.
- **B3b - Chat answer quality** (needs B1 / B2):
  - a thumbs up / down on each answer sends only `{ answerId, rating, reason? }`, where `reason` is a fixed enum (`wrong` / `outdated` / `unhelpful` / `off-topic`); no free text, no message content;
  - a **trace row per answer, counters and ids only:** day, language, retrieved chunk ids and distances, tool names and durations, Gemini calls, input / output tokens, error code, latency to first token and to done. The masked query may be stored only if the owner confirms it is no more revealing than `search_misses` (open decision below);
  - an admin "Chat quality" tab: ratings by day, p50 / p95 first-token latency, tool error rate, cited-source click-through, and a list of down-voted traces to open in the B3a-style queue;
  - **generation eval** next to the retrieval golden set: `pnpm ai:chat-eval` runs a small fixed question list against the real chat service and checks cheap, deterministic things (the cited source is the expected page, a tool question calls the expected tool, an out-of-scope question answers "I don't know", no unmasked plate / VIN echo). It spends Gemini calls, so it is run by hand and counts against `AI_DAILY_BUDGET`.
- **Open decisions for the owner:** (1) is storing the masked query per rated answer acceptable under the About privacy note; (2) thumbs shown to everyone or only after the answer is complete; (3) does `ai:chat-eval` run in CI (it needs a key) or by hand only (recommended).

## Verification

1. (Done in Phase A) `pnpm db:up` (pgvector image), `pnpm db:migrate`, `SELECT extname FROM pg_extension` includes `vector`; B1 adds migration `0111_*`.
2. `pnpm ai:index` (local embedder, no Gemini key needed): the rows appear. A second run embeds 0 chunks.
3. Unit tests (Vitest):
   - chunker;
   - SSE parser;
   - `chat.service` with a mocked provider: tool loop capped at 3, budget exhaustion gives `error: budget`, context is loaded
     server-side;
   - controller throttle;
   - `ChatDrawer` render (`await i18nReady`).
4. `curl -N -X POST localhost:3000/api/chat -H 'content-type: application/json' -d '{"messages":[{"role":"user","text":"що означає AA?"}],"lang":"ua"}'`
   should show tokens arriving incrementally, then `sources` and `done`.
5. Use the run skill or chrome-devtools: open a plate page and ask "чи є проблеми з цим авто?". The answer should show a tool call
   and real registry data. Stop mid-stream: the request should abort. 11 quick messages should give a 429 message.
6. Without `GEMINI_API_KEY`, the launcher is hidden and `/api/chat` returns `disabled`.
7. Run `pnpm format`, lint, typecheck and tests.

## Notes: decisions and parked ideas (2026-11-18 discussion)

- **Why RAG here, not fine-tuning:** fine-tuning teaches style / format / vocabulary, not reliable facts, and needs retraining when
  data changes. RAG (retrieve chunks, paste into the prompt, cite) handles documents; tool calling handles exact registry rows.
  Fine-tuning is parked until there is an eval set showing a concrete gap.
- **Which data feeds RAG:** text only (help, law, recall / defect descriptions, wiki). Structured rows (plates, VINs, specs, MOT) go
  through tools, so mirroring more tables does not improve RAG.
- **Online-only sources:** do not mirror one just for RAG. Ingest only if it has searchable text, its licence allows storing it, and a
  real user question needs it. Before scaling the corpus, write 20-30 real questions and check that retrieval finds the right chunk.
- **Own models later (parked, not planned):** tabular ML on our tables is the realistic path (XGBoost / LightGBM, exported to ONNX and
  served from the Python sidecar): fair-price band from market offers, MOT failure risk by make / model / age, a small recall-text
  category classifier, a domain-tuned embedding model if the stock one ranks badly. Check source licences and keep personal data
  out of training sets. An own LLM from scratch is out of scope.
- **ALPR is not fine-tuned:** `services/alpr` runs stock ONNX models (yolo-v9-t-384 plate detector, cct-xs-v2 plate OCR, RapidOCR
  for VIN text, YuNet for faces). Accuracy comes from constrained decoding, alternative reads and fallbacks. A future OCR
  fine-tune would need a few thousand hand-checked Ukrainian plate crops; `services/alpr/eval` is the starting point.
