# Local model for the AI chat, Gemini as fallback (7 small sessions)

## Context

The chat (`apps/api/src/chat/`) sends every question to Gemini free tier (500 calls/day, Google may read the text). Goal: answer from our own pgvector texts with a small model on the Contabo VPS (6 shared vCPUs, 12 GB, no GPU), keep Gemini as fallback, control it with a flag.

## Decisions

- **Model: Gemma 4 E2B**, 4-bit QAT, about 3-4 GB, Apache 2.0, **thinking off**. Backup: `INSAIT-Institute/MamayLM-Gemma-3-4B-IT-v1.0-GGUF` Q4_K_M (check licence and Russian first).
- **Flag `AI_CHAT_LOCAL_ENABLED`, default off** = Gemini exactly as now. On = local first. GitHub variable; switching = change it and re-run "Deploy API".
- **Local answers texts only.** To Gemini go: a plate or VIN in the question, no matching text (`miss`), or the model replying `NO_ANSWER`. The 7 live tools stay on Gemini.
- **Max wait 15 s to the first word**, then Gemini (`AI_CHAT_LOCAL_TIMEOUT_MS`).
- **EEA / UK / CH block unchanged.** It exists because Google's free tier may not be offered there. Opening the chat to them with local-only answers is a possible later task.
- **Runtime:** `llama.cpp` server container, pinned tag + digest.

## Session rules

- One session = one new chat, one commit. Target **under 100k tokens**, hard limit 150k. These are estimates: if a session passes about 110k, stop at a working state, note what is left in the doc, continue in a new chat.
- Start each with: _"Do session N of docs/local-llm-plan.md"_. Read only that session's files; grep headings in large docs, limit long outputs, no subagents.
- End each by ticking its box in `docs/local-llm-plan.md`, noting anything the next session needs, and giving a commit message.
- Everything before session 7 ships with the flag off, so any session can be deployed safely.

## Progress

- [ ] 1. Quality check on your PC
- [ ] 2. Speed check on the VPS (GO / NO-GO)
- [ ] 3. API groundwork
- [ ] 4. Local-first provider and flag
- [ ] 5. Record who answered
- [ ] 6. VPS container and deploy
- [ ] 7. Texts, docs, switch on

## Sessions

### 1. Quality check on your PC (about 60-80k)

- `packages/ai/src/local-chat-prompt.ts` + test: short prompt used by both the script and the api. Fixed rules first, max 3 short snippets, last few messages, `NO_ANSWER` rule.
- `scripts/src/ai-chat-bakeoff.ts`: about 30 questions (10 per language; some must give `NO_ANSWER`), texts from the dev API `/api/search/semantic`, answers from LM Studio's local server and, for comparison, Gemini through the dev API `/api/chat`. Writes a side-by-side file and the exact prompts.
- Read: `chat-prompt.ts`, `scripts/src/ai-golden-set.ts`, `packages/shared/src/semanticSearch.ts`.
- **You:** load E2B in LM Studio, start its server, judge the answers.
- **Pass:** 27 of 30 acceptable, no invented facts, no mixed-language words. Fail = same run with MamayLM 4B.
- **Notes:** `pnpm ai:bakeoff` writes to `scripts/.cache/ai-chat-bakeoff/` (gitignored, this PC only). `prompts.jsonl` there = one full `/v1/chat/completions` body per line (`stream: true`), the input of session 2. Gemma thinks by default on long prompts and uses up `max_tokens`: LM Studio needs `reasoning_effort: 'none'` (in `LOCAL_CHAT_PARAMS`); on llama-server verify that it is honoured (else `chat_template_kwargs` or the server flag) and check for `reasoning_content`. `packages/ai` must not import `@carplates/shared` (the API Dockerfile builds it first). The search returns 220-character snippets and the prompt drops the unfinished last sentence, so local answers are short and can miss the second half of a fact; sessions 3-4 should consider giving the local model the whole chunk (`LOCAL_CHAT_PARAMS` / `SNIPPET_CHARS` allow 400).

### 2. Speed check on the VPS (about 40-60k)

- `infra/vps/llm-bench.sh`: temporary container with CPU and memory caps, no published port, replays the saved prompts; prints time to first word, tokens/s, free memory, `/healthz` latency; removes the container. Production config untouched.
- Choose and pin the llama.cpp image and the model file (revision + sha256). `new-technology` skill check.
- **You:** run it over SSH off-peak and in the daytime, paste the output.
- **Pass:** median first word <= 10 s, 95 % <= 15 s, at least 2 GB memory still available, site not visibly slower.
- **GO / NO-GO. Fail = stop here**, record the numbers, keep Gemini. Sessions 3-7 are not started.

### 3. API groundwork (about 70-90k)

- Move `retrieve`, `search`, `sources` from `gemini.provider.ts` to `chat-retrieval.ts`; no behaviour change, existing tests stay green.
- `local-llm-client.ts` + tests: streaming `fetch` to llama-server, Zod-parsed chunks, thinking off, abort. No new npm dependency.
- Read: `gemini.provider.ts` and its test, `gemini-client.ts`.

### 4. Local-first provider and flag (about 80-100k)

- `local-first.provider.ts` + tests, wrapping the unchanged `GeminiChatProvider`: routing as decided; falls back on timeout, down or busy (one answer at a time), only before the first word; holds back first tokens until they cannot be `NO_ANSWER`; after 3 failures in a row skips local for 5 minutes; visitor disconnect aborts the call; no Gemini key = `unavailable`.
- `env.ts` (`AI_CHAT_LOCAL_ENABLED`, `LOCAL_LLM_URL`, `AI_CHAT_LOCAL_TIMEOUT_MS`), `chat.module.ts`. `AI_CHAT_FAKE` still wins in dev.
- Check in dev against LM Studio: help question = local, plate question = Gemini, server stopped = Gemini.

### 5. Record who answered (about 60-80k)

- Migration (next free number): nullable `provider` and `fallback_reason` on `app.chat_traces`; fill them in `chat-trace.ts` / `chat-trace.service.ts`. Local answers do not use `AI_DAILY_BUDGET`.
- Admin Chat quality tab: answers per provider, fallback reasons, median time to first word (`chat-quality.service.ts`, `packages/shared/src/adminChatQuality.ts`, new fields nullable + optional).

### 6. VPS container and deploy (about 60-80k)

- `deploy-change` skill. Service `llm` in `infra/docker-compose.prod.yml` under a profile: own `internal: true` network shared only with the api, no ports, read-only, `cap_drop: [ALL]`, healthcheck, limits from session 2.
- `deploy-api.sh`: flag on = download the model once to `/opt/carsua/models` (sha256 checked), start `llm`; a failure only warns. Flag off = stop it and free the memory.
- Pass the variables through `deploy-api.yml` and `sync-env.sh`; document in `docs/deploy.md`.
- **You:** deploy with the flag **off**, confirm the chat works as before.

### 7. Texts, docs, switch on (about 60-80k)

- `en/ua/ru.json` (`chat.privacy`, `legal.privacy.assistant.p`, `about.source.gemini`): answers come from our own server or Google Gemini. Must be true with the flag on and off; the personal-data warning stays.
- `docs-after-feature` skill; "After deploy" boxes in `PLAN.md`.
- **You:** set the flag on, re-run "Deploy API", ask in ua / ru / en, watch the admin numbers and `docker stats` for a week. **Rollback = flag off.**

## Verification

Every code session: `pnpm format`, type-check, lint and tests of the touched packages (web tests with `NODE_ENV=test`). Sessions 4 and 7 also run `e2e/tests/chat.spec.ts`. The end-to-end checks are in sessions 4, 6 and 7.
