# Local model for the AI chat beside Gemini, 4 modes (10 small sessions)

## Context

The chat (`apps/api/src/chat/`) sends every question to Gemini free tier (500 calls/day, Google may read the text). Goal: also answer from our own pgvector texts with a small model on the Contabo VPS (6 shared vCPUs, 12 GB, no GPU), choose who answers with one of 4 modes, and show the visitor which model wrote each answer and when a second one stepped in.

## Decisions

- **Model: Gemma 4 E2B**, 4-bit QAT, about 3-4 GB, Apache 2.0, **thinking off**. Backup: `INSAIT-Institute/MamayLM-Gemma-3-4B-IT-v1.0-GGUF` Q4_K_M (check licence and Russian first).
- **Runtime:** `llama.cpp` server container, pinned tag + digest.
- **EEA / UK / CH block unchanged in all modes.** It exists because Google's free tier may not be offered there. Opening the chat to them in `local` mode is a possible later task.

### Modes (`AI_CHAT_MODE`)

GitHub variable; to switch, change it and re-run "Deploy API".

| Mode               | Who answers               | When it switches                                                                                              |
| ------------------ | ------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `gemini` (default) | Gemini, exactly as now    | never                                                                                                         |
| `local`            | ours, Google never called | never                                                                                                         |
| `gemini_first`     | Gemini                    | to local: our daily budget is used up, Google answers 429, or Gemini is down                                  |
| `local_first`      | ours                      | to Gemini: no first word in 15 s, down, busy, no matching text, `NO_ANSWER`, or a plate / VIN in the question |

- A switch happens only before the first word or tool step is shown. After that, an error is shown as now.
- Unknown value = `gemini` plus a log warning, so a typo cannot stop the API.
- No Gemini key: `gemini` = chat disabled as now; the other three act as `local`, with a warning.
- `local` has nobody to fall back to, so it waits longer (45 s, also when busy), then shows `unavailable`. The same wait applies after a switch in `gemini_first`.
- The 15 s is `AI_CHAT_LOCAL_TIMEOUT_MS`.
- The model container runs in every mode except `gemini`.

### Live data and tool calls

- Gemma 4 can call tools, but each such question needs two passes on a shared CPU, and a wrong argument means a wrong car. So **Gemini handles live data** (plate, VIN, statistics, auctions, comparison) in every mode that may call it.
- When Gemini may not or cannot be used, a live-data question gets a fixed reply in ua / ru / en ("I cannot look this up right now") with a link: `/<plate>` or `/<vin>` when present, else `/stats` and `/auctions`. No model writes this text, so it has no chip.
- Local tools are built (session 8) only if both the quality test (1b) and the speed test (2) pass.

### Chip on each answer: **Local** / **Cloud**

- "Cloud" rather than "paid" or "internet": we use Google's free tier, and both answers arrive over the internet. ua `Локальна` / `Хмарна`, ru `Локальная` / `Облачная`.
- Beside the chip, a `?` with details: the model name (`Gemma 4 E2B` or the Gemini id in use) and where it runs.
- Local text: "written on our own server, without Google". If Gemini was tried first (429 or down), it says that instead, because the question did reach Google.

### A switch is shown as a colleague joining, not a replacement

The chat already has 4 assistants (Olena, Andrii, Maria, Taras), one per conversation. In `gemini_first` / `local_first`, when the other model takes over, the first assistant stays and a second one joins below:

```
(O) Olena · assistant  [Local]
    Asking a colleague to help: Taras  (?)      <- ? = why: "Our own model was too slow"
     |
     +-(T) Taras · joined to help  [Cloud] (?)  <- ? = model name, where it runs
           The registry shows a 2019 Skoda...
           [page links]  [thumbs]
```

- **Timing:** the "asking a colleague" line appears at the moment of the switch, so the visitor sees progress during the wait. Then the colleague slides in with typing dots, then the answer. No motion under reduced motion.
- **Who helps:** always the same colleague within a conversation (the next persona after the main one, computed, not stored). The next question starts with the main assistant again.
- **Direct handover:** a plate question in `local_first` skips the local model but looks the same, with the reason "needs live registry data". The main assistant used no model, so its line has no chip.
- **Reasons behind `?`:** too slow, unavailable or busy, not found in our texts, live data needed, daily limit reached.
- **No switch** (also the `gemini` / `local` modes): one assistant as now, plus the chip and its `?`. The fixed reply also stays with the first assistant: nobody joined.
- The handover line is interface text: never part of the answer, not sent back as history. Names stay in the base form ("colleague: Taras"), so ua / ru need no declension.
- Still one answer: one set of thumbs, one trace row. A reopened chat shows the same handover.
- Screen readers hear one extra announcement: "Taras joined to help".

## Session rules

- One session = one new chat, one commit. Target **under 100k tokens**, hard limit 150k. These are estimates: if a session passes about 110k, stop at a working state, note what is left in the doc, continue in a new chat.
- Start each with: _"Do session N of docs/local-llm-plan.md"_. Read only that session's files; grep headings in large docs, limit long outputs, no subagents.
- End each by ticking its box in `docs/local-llm-plan.md`, noting anything the next session needs, and giving a commit message.
- Everything before session 7 ships with the mode at `gemini`, so any session can be deployed safely.

## Progress

- [ ] 1. Quality check on your PC
- [ ] 1b. Tool-calling test on your PC
- [x] 2. Speed check on the VPS (GO / NO-GO) - GO 2026-12-28
- [x] 3. API groundwork
- [x] 4. Provider and modes
- [x] 5. Record who answered
- [x] 5b. Model chip and colleague handover
- [x] 6. VPS container and deploy (built 2026-12-28; the deploy check is the owner's, see PLAN.md)
- [ ] 7. Texts, docs, switch on - switched on: production runs `local_first` since about 2026-12-28; `legal.privacy.assistant.p` still names only Google Gemini
- [ ] 8. Local tool calls (optional) - cancelled, 1b failed

## Sessions

### 1. Quality check on your PC (about 60-80k)

- `packages/ai/src/local-chat-prompt.ts` + test: short prompt used by both the script and the api. Fixed rules first, max 3 short snippets, last few messages, `NO_ANSWER` rule.
- `scripts/src/ai-chat-bakeoff.ts`: about 30 questions (10 per language; some must give `NO_ANSWER`), texts from the dev API `/api/search/semantic`, answers from LM Studio's local server and, for comparison, Gemini through the dev API `/api/chat`. Writes a side-by-side file and the exact prompts.
- Read: `chat-prompt.ts`, `scripts/src/ai-golden-set.ts`, `packages/shared/src/semanticSearch.ts`.
- **You:** load E2B in LM Studio, start its server, judge the answers.
- **Pass:** 27 of 30 acceptable, no invented facts, no mixed-language words. Fail = same run with MamayLM 4B.
- **Run of 2026-12-28** (`google/gemma-4-e2b`): `NO_ANSWER` in 8 of 9 cases that expect it, 0 of 21 wrong refusals, question 30 answered when it should not. Box stays open until you have judged the texts. **That run used `Q4_K_M`; session 2 pinned Google's QAT file**, so run it again with the QAT file (`pnpm ai:bakeoff --model <id>`) and judge those answers.
- **Notes:** `pnpm ai:bakeoff` writes to `scripts/.cache/ai-chat-bakeoff/` (gitignored, this PC only). `prompts.jsonl` there = one full `/v1/chat/completions` body per line (`stream: true`), the input of session 2. Gemma thinks by default on long prompts and uses up `max_tokens`: LM Studio needs `reasoning_effort: 'none'` (in `LOCAL_CHAT_PARAMS`); on llama-server verify that it is honoured (else `chat_template_kwargs` or the server flag) and check for `reasoning_content`. `packages/ai` must not import `@carplates/shared` (the API Dockerfile builds it first). The search returns 220-character snippets and the prompt drops the unfinished last sentence, so local answers are short and can miss the second half of a fact; sessions 3-4 should consider giving the local model the whole chunk (`LOCAL_CHAT_PARAMS` / `SNIPPET_CHARS` allow 400).

### 1b. Tool-calling test on your PC (about 50-70k)

- Move `CHAT_TOOL_DECLARATIONS` and its constants from `apps/api/src/chat/chat-tools.ts` to `packages/ai`, so the script and the API share them.
- Extend `scripts/src/ai-chat-bakeoff.ts` with about 20 live-data questions in 3 languages plus some text questions that need no tool. Check that the server accepts the `$ref` in `compare_cars`.
- Also ask live-number questions **without** tools: the answer must be `NO_ANSWER`, or `local_first` would answer them from old texts.
- Read: `chat-tools.ts` (the declarations) and its test, `scripts/src/ai-chat-bakeoff.ts`, `packages/ai/src/local-chat-prompt.ts` and `index.ts`.
- **You:** load E2B in LM Studio, run it.
- **Pass:** right tool and arguments in 18 of 20, no plate or VIN altered, no needless tool calls. A fail only cancels session 8.
- **Run of 2026-12-28** (`google/gemma-4-e2b`): **FAIL, box stays open, session 8 is cancelled.** Right tool and arguments 12 of 20 (pass 18); no needless calls on 10 text questions; `NO_ANSWER` on live numbers without tools 8 of 9.
  - Plates (1-7) and VINs (8-10) all right, as were 15 (auctions) and 20 (compare by plates). Seven of the 8 failures made no call (statistics, auctions by region, fuel consumption, compare by make and model): the model asked back, said it had nothing, or replied `NO_ANSWER`. The eighth sent a Russian region name (`Львовская область`), which `stats_top` cannot match: a real failure, not a scoring error.
  - A stricter `TOOL_RULES` listing each tool was replayed once from the saved prompts (not committed): worse, 9 of 20. So no quick prompt fix.
  - The server accepted the `$ref` in `compare_cars`, and the one call of it had correct nested arguments.
  - Question 20 sent Latin `AA` for the visitor's Cyrillic `АА`. The test counts that as unaltered (`normalizePlate`); any future local tool code must compare plates the same way, not as raw text.
  - For session 4: asked without tools, question 38 (ua, fuel consumption) answered "no information" instead of `NO_ANSWER`, so `local_first` would show that and not switch to Gemini.
- **Running it again:** `pnpm ai:bakeoff --tools` (needs `pnpm dev` and LM Studio; no Gemini). It writes `<model>-tools.md` and `tool-prompts.jsonl` in `scripts/.cache/ai-chat-bakeoff/`, and leaves session 1's files alone. Declarations are now in `packages/ai/src/chat-tool-declarations.ts`; questions and scoring in `scripts/src/ai-chat-bakeoff-tools.ts`; tool rules (`TOOL_RULES`) in `local-chat-prompt.ts`, text-only `RULES` unchanged.

### 2. Speed check on the VPS (about 40-60k)

- `infra/vps/llm-bench.sh`: temporary container with CPU and memory caps, no published port, replays the saved prompts; prints time to first word, tokens/s, free memory, `/healthz` latency; removes the container. Production config untouched.
- Session 1 may still be unjudged (check its box). The script does not depend on it, but if E2B fails there, the model to pin is the one that passes (MamayLM 4B is next), so ask before pinning.
- `prompts.jsonl` is gitignored and only on the PC: the run instructions must include copying it to the VPS.
- Replay only session 1's `prompts.jsonl`. `tool-prompts.jsonl` is not needed: 1b failed, so session 8 is cancelled.
- Choose and pin the llama.cpp image and the model file (revision + sha256). `new-technology` skill check.
- **You:** run it over SSH off-peak and in the daytime, paste the output.
- **Pass (text answers):** median first word <= 10 s, 95 % <= 15 s, at least 2 GB memory still available, site not visibly slower.
- **GO / NO-GO. Fail = stop here**, record the numbers, keep Gemini. Sessions 3-8 are not started.
- **GO, 2026-12-28.** Pinned in `infra/vps/llm-bench.sh`: image `ghcr.io/ggml-org/llama.cpp:server-b13741` (by digest) and Google's QAT file `gemma-4-E2B_q4_0-it.gguf` (repo revision + sha256), the build named under Decisions.
- **Final run, QAT** (16:40 UTC, `cpus=4`, `memory=5g`, 30 prompts, 0 errors): first word median 3.5 s, 95 % 7.3 s; 9.4 tokens/s; memory lowest 4603 MB; container 3.3 GiB; `/healthz` 95 % 32 → 49 ms, no failures. All runs were late afternoon or early evening in Kyiv, none off-peak (accepted: a quieter hour is the easier case).
- **Why not Q4_K_M** (the file of the quality run, three passing speed runs): on the server 2 of 30 answers had no space after a comma (`Yes,the`), QAT 0 of 30. Not a llama.cpp fault: the model itself picks the token without the space, and LM Studio does too sometimes.
- **So the judged answers are not from the pinned model:** run the quality check with the QAT file in LM Studio and judge those before session 7.

**Run** (PowerShell, repo root; `<VPS_IP>` = the server). Not while a deploy is running, and do not push to `main` during a run:

```powershell
ssh deploy@<VPS_IP> "mkdir -p /opt/carsua/bench"
scp infra/vps/llm-bench.sh scripts/.cache/ai-chat-bakeoff/prompts.jsonl deploy@<VPS_IP>:/opt/carsua/bench/
ssh deploy@<VPS_IP> "cd /opt/carsua/bench && bash llm-bench.sh prompts.jsonl 2>&1 | tee -a result.txt"
```

Open carsua.app during a run. Afterwards `/opt/carsua/models` keeps the 3.4 GB file for session 6; on NO-GO delete it and `/opt/carsua/bench`.

### 3. API groundwork (about 70-90k)

- Move `retrieve`, `search`, `sources` from `gemini.provider.ts` to `chat-retrieval.ts`; no behaviour change, existing tests stay green.
- `local-llm-client.ts` + tests: streaming `fetch` to llama-server, Zod-parsed chunks, thinking off, abort. No new npm dependency.
- Read: `gemini.provider.ts` and its test, `gemini-client.ts`.
- **From session 2 (GO):** Server flags and the request are as in `infra/vps/llm-bench.sh` (`--ctx-size 4096 --parallel 1 --load-mode none`; the body carries `reasoning_effort: 'none'`). In the stream, the first chunk has `content: null`, text is in `delta.content`, thinking would be in `delta.reasoning_content`, the end is `data: [DONE]`.
- **Done 2026-12-28:** `chat-retrieval.ts` (`retrieve`, `sources`; `search` is now inside `retrieve`) and `local-llm-client.ts`, checked once against LM Studio. Nothing calls the local client yet.

### 4. Provider and modes (about 90-110k)

- `routed-chat.provider.ts` + tests: a wrapper over the unchanged `GeminiChatProvider` and a new `LocalChatProvider`, one test per row of the mode table. Switches only before the first word; holds back the first tokens until they cannot be `NO_ANSWER`; one local answer at a time; after 3 local failures in a row skips local for 5 minutes; a visitor disconnect aborts the call.
- The fixed live-data reply.
- It emits the `model` events, so their schema is added here (`packages/shared/src/chat.ts`): `{ type: 'model', kind: 'local' | 'cloud', name, fallback? }`, sent when a model starts on the question and again, with `fallback` (the reason), at a switch. A direct handover sends only the second kind. Older open tabs drop unknown events, so they keep working.
- `env.ts` (`AI_CHAT_MODE`, `LOCAL_LLM_URL`, `AI_CHAT_LOCAL_TIMEOUT_MS`); `aiChatProvider` and `chat.module.ts` follow the mode. `AI_CHAT_FAKE` still wins in dev.
- Check in dev against LM Studio: help question = local, plate question = Gemini, server stopped = Gemini.
- Docs: `docs/local-setup.md` gets the LM Studio setup for a local model (which model to load, `LOCAL_LLM_URL`, `AI_CHAT_MODE`); the three variables go into its env table with their defaults.
- Read: in `apps/api/src/chat/` `chat.module.ts`, `chat-provider.ts`, `gemini.provider.ts`, `local-llm-client.ts`, `chat-retrieval.ts`, `chat-trace.ts`, `fake-chat.provider.ts`; `aiChatProvider` in `env.ts`; `packages/shared/src/chat.ts`; `packages/ai/src/local-chat-prompt.ts`.
- Fixed 2026-12-28: the model can write a refusal ("no information in the documents") instead of `NO_ANSWER` (seen in session 1b and in production). The first sentence is now held back and such a refusal counts as `NO_ANSWER` (`isNoAnswer`). It matches patterns, so a new wording can still get through: add it to `REFUSALS`.
- Fixed 2026-12-28: the model translated the marker ("Немаї відповіді"), which was shown as an answer. A reply that is only a known translation of `NO_ANSWER` now counts as one (`isNoAnswer` in `packages/ai`); add new forms there.
- **From session 3:**
  - `createLocalLlmPort(url).stream({ messages, signal })` yields text pieces only; `messages` comes from `buildLocalChatMessages`. `LOCAL_LLM_URL` is the server root without `/v1` (LM Studio: `http://localhost:1234`).
  - Every failure is `ChatUpstreamError('unavailable')`. An abort through `signal` ends the stream **quietly**, so for the 15 s / 45 s wait the provider uses its own `AbortController` (combined with the visitor's signal) and checks whether its timer fired. The client's own hard stop is 180 s.
  - No model name is sent: LM Studio answered without one; load only the model under test.
  - One local answer at a time is the provider's job: the client does not limit it.
  - `retrieve(retrieval, request, logger)` and `sources(hits, fromTools)` are shared (`[]` for a local answer). The local prompt still gets 220-character snippets, as in the quality run (see session 1's notes); changing that means a new quality run.
- **Done 2026-12-28:** `routed-chat.provider.ts` (all four modes, `gemini` included), `local-chat.provider.ts`, `chat-fixed-reply.ts`, `findPlateOrVin` in shared. Checked in dev (`local_first`: help = local, plate = Gemini, unreachable server = Gemini; `local`: plate = fixed reply). "Unreachable" was a `LOCAL_LLM_URL` nothing listens on; LM Studio was not stopped.
  - **Added to the plan:** a `{ type: 'fixed_reply' }` event before the fixed text. A `model` event can come first (a model started, then found nothing), so without it the chip would be on a text no model wrote.
  - `NO_ANSWER` or no matching text with no Gemini to ask (`local`, or Gemini failed) also gives the fixed reply, with the `/stats` and `/auctions` links.
  - Plate detection reads only the last message, and only the 8-character shapes (with spaces only in capitals). A plate it misses goes to the local model, which should answer `NO_ANSWER`.
  - The 5-minute skip applies to `local_first` only; in `local` and after a switch in `gemini_first` there is nobody to skip to.

### 5. Record who answered (about 60-80k)

- Migration (next free number): nullable `provider`, `model` and `fallback_reason` on `app.chat_traces`; fill them in `chat-trace.ts` / `chat-trace.service.ts`. Local answers do not use `AI_DAILY_BUDGET`.
- Read: in `apps/api/src/chat/` `chat.service.ts`, `chat-trace.ts`, `chat-trace.service.ts`, `chat-quality.service.ts`, `chat-quality.controller.ts` and their tests; `packages/db/migrations/0113_chat_traces.sql` and the chat traces table in `packages/db/src/schema.ts`; `packages/shared/src/adminChatQuality.ts`; `apps/web/src/routes/admin/quality/`; `aiChatProvider` in `apps/api/src/env.ts` (the current mode).
- **From session 4:** the `model` events carry all three values (the last one wins; `fallback_reason` = its `fallback`: `slow` | `unavailable` | `not_found` | `live_data` | `budget`). A `fixed_reply` event means `provider` and `model` are null. `ChatService.stream` sees every event, so it can fill the trace there without touching the providers. `geminiCalls` stays 0 for a local answer.
- Admin Chat quality tab: the current mode (read-only), answers per provider, fallback reasons, median time to first word (`chat-quality.service.ts`, `packages/shared/src/adminChatQuality.ts`, new fields nullable + optional).
- **Done 2026-12-28:** migration `0123_chat_traces_model.sql`; `recordModel` in `chat-trace.ts`, called by `ChatService.stream`; the tab shows the mode in use, answers and median first word per model side, and fallback reasons. `CHAT_MODES` / `ChatMode` moved from `env.ts` to `packages/shared/src/chat.ts`. Unit and chat integration tests pass; checked in dev (help = local, plate = cloud `live_data`, unreachable model server = cloud `unavailable`, `local` plate = fixed reply with no provider). The admin tab itself was not opened in a browser.

### 5b. Model chip and colleague handover (about 80-100k)

- Web: `types.ts`, `helpers.ts` (`reduceChat`), `chat-storage.ts` (optional fields, so kept chats still load), `ChatMessage.tsx` (chip in the name line), new `ChatHandover.tsx` (the line plus the second assistant), `chatHelperIndex` beside `chatPersonaIndex`, `chat` language pack.
- A `model` event with `fallback` = a colleague joins.
- Paths: in `apps/web/src/components/` `chat/` (`types.ts`, `helpers.ts`, `chat-storage.ts`, `ChatMessage.tsx`, `ChatDrawer.tsx`, their tests) and `InfoPopover.tsx`; `apps/api/src/chat/fake-chat.provider.ts`; `e2e/tests/chat.spec.ts`; `chat` keys in `apps/web/src/i18n/{ua,ru,en}.json` (flat keys; no em dash in the text).
- **From session 5:** nothing new from the API, the web gets it all from the stream. `FakeChatProvider` sends no `model` events yet, so dev traces from it have no provider; adding them for 5b fills those too. Traces are not read back into a reopened chat: the handover is restored from `chat-storage.ts` only. Kind values come from `CHAT_MODEL_KINDS`, reasons from `CHAT_FALLBACK_REASONS` (the admin labels `admin.quality.fallback.*` in the language packs are admin wording, the visitor reasons go in the `chat` pack).
- **From session 4:** `fixed_reply` removes the chip and the joined colleague for that answer. In `gemini_first` a failed plate question sends `model` (cloud) then `fixed_reply`. A `fallback` of `unavailable` on a local model means the question did reach Google; `budget` means it did not. `reduceChat` ignores both events today.
- Reuse `InfoPopover` for `?`. It renders into `document.body`, which is inert behind the chat's modal `<dialog>`: render into the closest `dialog` when there is one, check its position and that Escape closes only the popover.
- `FakeChatProvider` sends the events too, including a delayed switch, so chip and handover can be checked without any model.
- Tests: reducer, storage, drawer (axe), one e2e handover.
- **Done 2026-12-28:** `ChatModelBadge.tsx` (chip and `?`), `ChatHandover.tsx`, `model` / `asked` on a kept turn. `InfoPopover` now renders into the enclosing `<dialog>` and consumes Escape there. `FakeChatProvider` magic first words: `!local`, `!slow`, `!notfound`, `!live`, `!down`, `!limit`, `!fixed`. Unit tests, chat e2e and a browser check (desktop, phone width, reduced motion, English only) pass; not tried with a real screen reader or a real model.

### 6. VPS container and deploy (about 60-80k)

- `vps-deploy-change` skill. Service `llm` in `infra/docker-compose.prod.yml` under a profile: own `internal: true` network shared only with the api, no ports, read-only, `cap_drop: [ALL]`, healthcheck, limits from session 2.
- `deploy-api.sh`: any mode except `gemini` = download the model once to `/opt/carsua/models` (sha256 checked), start `llm`; a failure only warns. Mode `gemini` = stop it and free the memory.
- Pass the variables through `deploy-api.yml` and `sync-env.sh`; document in `docs/deploy.md`.
- **From session 4:** not wired yet, so production runs on the `gemini` default. Set `LOCAL_LLM_URL` to the `llm` service (the default is `localhost:1234`, for dev). Write no empty `LOCAL_LLM_URL` or `AI_CHAT_LOCAL_TIMEOUT_MS` line: the API would refuse to boot (an empty `AI_CHAT_MODE` is fine).
- Register the new runtime and model where resources are listed: the llama.cpp image (tag + digest) and the model file (repo, revision, sha256) in `PLAN.md` "Version pins"; in `docs/deploy.md` the service, its memory and CPU in the sizing section, `/opt/carsua/models` (not backed up, downloaded again) and `AI_CHAT_MODE` among the variables.
- Check: does `security-images.yml` scan the new image; do the container logs (Vector reads them) stay free of question and answer text; pull with `pull_image` (the first pull in session 2 failed once with `connection reset by peer`).
- **From session 5b:** `gemini` mode also sends a `model` event, so after the next deploy every Gemini answer shows a **Cloud** chip with a `?` (model id, where it runs). That is the one visible change to expect in "works as before". No new env var, migration or dependency.
- Read: `infra/docker-compose.prod.yml`, `infra/vps/deploy-api.sh` and `llm-bench.sh`, `infra/ci/sync-env.sh`, `.github/workflows/deploy-api.yml` and `security-images.yml`; grep headings in `docs/deploy.md` and `PLAN.md`; in `apps/api/src/env.ts` only the three chat variables.
- **You:** deploy with mode `gemini`, confirm the chat works as before.

- **Built 2026-12-28.** Service `llm` + network `llm_net`, `deploy-api.sh` downloads / starts / stops it, `AI_CHAT_MODE` and `AI_CHAT_LOCAL_TIMEOUT_MS` are GitHub variables, `LOCAL_LLM_URL` is fixed in the compose file. Not scanned by `security-images.yml` (PLAN.md "Version pins"). Tried locally with a tiny stand-in model: healthy, reachable only over its network, no text in the logs after a normal request. **Not tried:** the real model in this service, and the download on the VPS.

### 7. Texts, docs, switch on (about 60-80k)

- `en/ua/ru.json` (`chat.privacy`, `legal.privacy.assistant.p`, `about.source.gemini`): answers come from our own server or Google Gemini. Must be true in all 4 modes; the personal-data warning stays.
- `docs-after-feature` skill; "After deploy" boxes in `PLAN.md`.
- About page (`SOURCES` in `apps/web/src/routes/AboutRoute.tsx` + `about.source.*`, ua / ru / en): a card for the model (Gemma 4 E2B, Google, Apache-2.0; Google's QAT GGUF) and one for llama.cpp (MIT), next to `gemini` and `e5`. Name the model that was actually pinned.
- `README.md` (the chat can answer from a local model), `docs/features-reference.md` chat section (modes, chip, handover), release entry. Include what session 5 added to the admin Chat quality tab.
- **From session 5b:** chip and handover are built; the **Cloud** chip goes live with the first deploy, before this session, so the release entry covers it. The About and features texts may describe the chip and handover as they are in `ChatModelBadge.tsx` / `ChatHandover.tsx`. The ua / ru handover texts were not looked at on screen: check them in the browser (dev, `AI_CHAT_FAKE=true`, first word `!slow`).
- **From session 6:** after setting the variable and re-running "Deploy API", the run summary must say `llm: healthy (AI_CHAT_MODE=…)`; `llm: warn` means the api answers without the model (details in the step log). The first switch also checks the real model in this container. Setting and checking: `docs/deploy.md` "Local chat model". The variable may be Repository or Environment `production` (the deploy job sees both); the inventory lists it as Environment `production`, like `GEMINI_CHAT_MODEL`. Still before the switch: judge the quality answers from the QAT file (session 1's box).
- **You:** set `gemini_first` (local is used only when Gemini cannot answer), re-run "Deploy API", ask in ua / ru / en, watch the admin numbers and `docker stats` for a week, then try `local_first`. **Rollback = `gemini`.**
- **Switched (checked 2027-01-02):** the GitHub variable is `local_first`; the `gemini_first` week was skipped, and the QAT answers of session 1 are still not judged.

### 8. Local tool calls (optional, about 70-90k)

- **Cancelled 2026-12-28: 1b failed.** Live data stays with Gemini or the fixed reply. Reopen only if another model passes 1b.
- Only after 1b and 2 pass.
- Same `ChatTools.run`, at most one tool round, validated arguments; a plate or VIN must appear in the visitor's messages.

## Verification

Every code session: `pnpm format`, type-check, lint and tests of the touched packages (web tests with `NODE_ENV=test`). Sessions 5b and 7 also run `e2e/tests/chat.spec.ts`. The end-to-end checks are in sessions 4, 5b, 6 and 7.
