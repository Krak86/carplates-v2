# Voice input (TinyASR on the VPS) + Listen button, in 10 small sessions

## Context

Visitors can only type into the site search and the chat assistant. Goal: speak instead of typing in both, and optionally hear the assistant's reply.

**TinyASR fits.** Telegram's model, code and weights Apache-2.0, has one Ukrainian + Russian + English pack (33.4 MB, ~100-120 MB RAM, CPU only). Published word error rate on FLEURS: uk 6.5 %, ru 5.1 %, en 7.8 % (vendor's own numbers).

Known limits:

- About two weeks old, no releases, no server, CLI or npm package: it is a Rust library with zero dependencies, so we write a small server around it.
- One language per request, so we send the UI language.
- Not documented: whether uk / ru / en numbers come out as digits or words, and the minimum CPU features. Session 2 checks both.
- GitHub issue #80 asks about leftover GPL wording. The exception file is already gone from the Hugging Face repo; check the `LICENSE` of the commit we pin.

**Decisions (owner):** recognition on the VPS; chat sends automatically after speech; a Listen button per reply using browser voices.

**Defaults chosen here:**

- Search: speech only fills the field, the user presses Search (auto-send was decided for the chat only).
- Recording ends on a second click, after about 2 s of silence following speech, or at 30 s.
- Audio and recognised text are never stored or logged.
- VIN by voice is out of scope (17 characters are too error-prone); the photo VIN button stays.

## Session rules

- One session = one new chat, one commit. **Target under 100k tokens, hard limit 150k.** The numbers below are estimates. At about 110k: stop at a working state, note what is left in `docs/voice-plan.md`, continue in a new chat.
- Start each with _"Do session N of docs/voice-plan.md"_.
- Read only that session's files. Grep headings in large docs, limit long outputs, no subagents. Never read the vendored library beyond `lib.rs` and `file.rs`.
- End each: tick the box, note what the next session needs, `pnpm format` + lint + type-check + the touched tests, give a commit message.
- Every session can be deployed on its own: microphones stay hidden until the API reports speech as enabled.

| #   | Session                               | Estimate | Needs   |
| --- | ------------------------------------- | -------- | ------- |
| 1   | Speech service runs locally           | ~90k     | -       |
| 2   | Quality and speed check, GO / NO-GO   | ~50k     | 1       |
| 3   | Harden the service, local stack       | ~80k     | 2 = GO  |
| 4   | API route                             | ~100k    | 3       |
| 5   | Spoken plates                         | ~60k     | 2, 4    |
| 6   | Deploy wiring                         | ~100k    | 3, 4    |
| 7   | Recorder and microphone button        | ~100k    | 4       |
| 8   | Microphone in search, header, privacy | ~90k     | 5, 6, 7 |
| 9   | Microphone in the chat                | ~80k     | 8       |
| 10  | Listen button for replies             | ~80k     | -       |

Session 10 depends on nothing, so it can be done first, and it still works if session 2 is a NO-GO.

## Progress

- [x] 1. Speech service runs locally
- [x] 2. Quality and speed check (GO / NO-GO)
- [x] 3. Harden the service, local stack
- [x] 4. API route
- [x] 5. Spoken plates
- [x] 6. Deploy wiring
- [x] 7. Recorder and microphone button
- [x] 8. Microphone in search, header, privacy
- [x] 9. Microphone in the chat
- [x] 10. Listen button for replies

## Notes for the next session

**All 10 sessions are built (2026-12-31). Left: the "Final check" section below.**

- Run in the session 10: web unit tests (1644), web type-check, `chat.spec.ts` + `voice.spec.ts` (20). Not run: the full suite, `pnpm smoke:local`.
- Listen was tested with a fake `speechSynthesis` only: try real voices (desktop Chrome, Edge, Android, iPhone), with a long reply.
- Open question for the owner: some browser voices are online (the text goes to the browser vendor); `/privacy` does not say so.

Session 9 notes (kept):

- The chat microphone is `VoiceButton` in the `ChatDrawer.tsx` form; it renders nothing when speech is off, and it owns its recording
  state. "Stop speaking when recording starts" (session 10 is the later one, so it adds the link) needs a new prop, e.g. `onStart`,
  called from `use-voice-input-actions.ts`; the search button does not need it.
- "Stops on a new question": every question, typed or dictated, goes through `send` in `ChatDrawer` (`submit` / `sendPending`), plus `retry`.
- `ChatDrawer.test.tsx` mocks `VoiceButton` with a "dictate" button.
- E2E runs against the built `apps/web/dist`: run `pnpm --filter @carplates/web build` first, or you test the old bundle.
- After session 10, do the "Final check" section below.

From session 8, still true:

- Still not tried with a real voice in a browser (e2e uses a beep, screenshots at 360 px looked fine): silence thresholds in `voice-recorder.ts`, Safari / iOS. The api route has not been run against the real container yet.
- `apps/api/.env.example` has no `ASR_LOCAL_URL` line (owner adds it: Claude's permission rules block that file). To try it: `pnpm asr:up`, `ASR_LOCAL_URL=http://localhost:8089`.
- Nothing from sessions 6-8 is verified on the VPS: the two "After deploy" boxes in `PLAN.md`.

For later sessions:

- Sessions 8 / 9: `transcribe` returns `query` (a UA plate from `spokenToPlate`, `packages/shared/src/spokenPlate.ts`) only when it differs from `text`; search fills `query ?? text`.

Still open from earlier sessions:

- Peak memory seen: 99 MiB (two requests at once). `ASR_THREADS` (default 1) sets one pool shared by all requests; `pnpm asr:bench` re-checks time and memory.
- Dictated plates mostly fail (see Session 2): `spokenToPlate` gives no plate when letters or digits are lost, so session 9 must not count on one. It was tested on text only; new recordings of plates spelled letter by letter would show how often it helps.
- VPS CPU features unchecked until `infra/vps/asr-bench.sh` runs there. `services/asr` has Dependabot (cargo, docker), OSV and image scans; `cargo test` runs only in the image build (on deploy), not on PRs.
- Models come from Hugging Face `TelegramMessenger/TinyASR`; the code is `dkaraush/tinyasr` (vendored with its Apache-2.0 `LICENSE`).

## Session 1. Speech service runs locally (`services/asr`, Rust)

- Run the `new-technology` skill and record the verdict.
- Vendor `src/`, `Cargo.toml`, `LICENSE` into `services/asr/vendor/tinyasr`, pinned to one commit (HEAD on 2026-12-29: `c2e03f26442ab2e4b9e14c3919a85eede2f86d84`). Upstream has no releases and its repo also holds the models, so a git dependency would be large and fragile. Never hand-edit.
- `axum` server, exact versions, committed `Cargo.lock`: `GET /healthz`; `POST /transcribe?lang=uk|ru|en`, body = 16 kHz mono 16-bit WAV, answer `{ "text": "..." }`. One shared model, each job in `spawn_blocking` with `tinyasr::Transcription`.
- Multi-stage Dockerfile (no Rust on this machine). Download at build: `models/en-ru-uk.tzf.gz` from Hugging Face revision `0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239`, sha256 `5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53`, and `silero_vad.onnx.gz` (pin its sha256 too). Fail on mismatch.
- `infra/docker-compose.asr.yml` on `127.0.0.1:8089`; scripts `asr:build|up|down`.

**Done when:** a WAV file sent with `curl` returns text.

## Session 2. Quality and speed check (GO / NO-GO)

- Owner records about 15 phrases: ua / ru / en questions, model names ("Шкода Октавія"), mileage, plates read aloud.
- Small `services/asr/scripts/bench.mjs`: text, time and memory for 5 / 15 / 30 s clips on 1 and 2 threads, plus silence (issue #29: invented words). Results go into `docs/voice-plan.md`, including exactly how plates and numbers are written.
- **GO:** most questions need no correction, and a 10 s clip takes under 2 s on 2 CPUs. **Otherwise stop** and report; the alternative is `whisper-small` in the same container shape (heavier).

**Result (2026-12-31): GO.** `pnpm asr:record` (phrases in `services/asr/scripts/phrases.json`), `pnpm asr:bench` (writes `services/asr/eval/results.md`, gitignored). Measured on the dev x86_64 machine, limited to 2 CPUs, with 15 phrases from one speaker, one take, webcam microphone.

| Clip | 1 thread | 2 threads | Peak memory |
| ---- | -------- | --------- | ----------- |
| 5 s  | 0.10 s   | 0.08 s    | 70-72 MiB   |
| 10 s | 0.20 s   | 0.16 s    | 74-78 MiB   |
| 15 s | 0.31 s   | 0.22 s    | 76-79 MiB   |
| 30 s | 0.81 s   | 0.53 s    | 92 MiB      |

Silence, white noise and low hum, up to 30 s: empty text in uk, ru and en.

**Questions** (10 phrases without a plate): 7 need no correction (uk-01, 02, 06, 07, ru-01, 02, 04), one has a small slip that keeps the meaning (en-01 "models three"), uk-05 has a broken model name ("Mazdus 6" for Mazda 6), en-03 is wrong at the end ("X5X5", "goodbye" for "good buy"). The raw word error rate (45.8 %) is misleading: it counts correct digits and Latin brand names as errors.

**Plates: 1 of 5 usable.** Raising the volume by 18 dB changed nothing.

| Said                              | Recognised                       |
| --------------------------------- | -------------------------------- |
| Перевір номер АА 1234 ВВ.         | Перевір номер АА 1234Б.          |
| ...з номером КА нуль нуль сім ІХ? | ...з номером КА007? IX. (usable) |
| ВН сорок п'ять шістдесят сім СК   | BH45, 67.                        |
| Проверь номер ВС 7777 АН.         | Проверь номер в С4 АН.           |
| Check the plate AE 0505 KM.       | Check the blade AEO505km...      |

**How it writes:**

- Numbers as digits: "2018 року", "200 тисяч", "145000" (no separator), "1,5" for "один и пять"; English "120,000".
- uk / ru speech: brand and model names usually in Latin ("Volkswagen Passat", "Toyota Camry", "Reno Duster"), sometimes not ("шкода Октавія").
- Plates: letters in Cyrillic or Latin, mixed between runs of text; digits glued to letters; punctuation can fall inside ("КА007? IX."); letters get lost or merged, and 0 can become O.

Minimum CPU features: **not checked.** The build sets no `target-cpu`, so the compiler targets baseline x86-64; whether the library picks faster kernels at run time was not verified. Smoke test on the VPS in session 6.

## Session 3. Harden the service, local stack

- Strict WAV header check, 30 s cap, body cap just above 1 MiB, two jobs at once then a short wait and 503 `busy`, silence = empty text. No text or audio in logs.
- Dockerfile: base images pinned by digest, non-root user 10001, healthcheck.
- `pnpm asr:test`: the rules above plus one short committed clip per language.
- Optional `asr` group in `scripts/src/local/{services,env-files,paths}.ts` with tests; tables in `docs/local-setup.md`; `.claude/rules/asr-rust.md`.

## Session 4. API route (`apps/api/src/speech/`)

- Skill `nestjs-new-endpoint`. Contract in its own `packages/shared/src/speech.ts` (keeps saved offline data): `SPEECH_MAX_SECONDS`, `speechStatusSchema { enabled }`, `transcribeResponseSchema { text, query? }`.
- `UPLOAD_LIMITS.speechAudio` = 8 KiB to 1 MiB (30 s is about 960 KB); extend `upload-walls.test.ts`.
- `ASR_LOCAL_URL` + `asrEnabled` in `env.ts` next to `ALPR_LOCAL_URL`. No new secret.
- `GET /api/speech/status`: tells the web whether to show microphones.
- `POST /api/speech/transcribe?lang=ua|ru|en`: multipart WAV, `no-store`, new `SPEECH_THROTTLE` (10/min, 60/h per IP), `fetchJson` with a 15 s timeout as in `LocalRecognizeService`. Typed 503 when off or busy, 502 when the upstream fails.
- `recognize/read-upload.ts` only accepts images: extract its size and multipart part into a shared helper, add a RIFF/WAVE check.
- Not public, not in the MCP tools. Works in EEA / UK / CH (nothing goes to Google); the chat block is unchanged.

## Session 5. Spoken plates (`packages/shared/src/spokenPlate.ts`)

- `spokenToPlate(text, lang)`: spoken letters and number words ("а а дванадцять тридцять чотири бе бе") to plate characters, returned **only if** the existing `isUaPlate` accepts it. Reuses `findPlateOrVin` and `normalizePlate`; no new plate rules. The word table comes from the real outputs of session 2.
- The API returns the result as `query`.
- Table tests in three languages, including ordinary sentences that must not become plates.

## Session 6. Deploy wiring

- Skill `vps-deploy-change`. Production compose: copy the `alpr` hardening (read-only, `cap_drop`, `no-new-privileges`, tmpfs), `mem_limit: 512m`, `cpus: 2`, own `asr_net` (`internal: true`, api + asr only), healthcheck, `stop_grace_period`; `ASR_LOCAL_URL` in the api `environment`.
- `deploy-asr.yml` + `infra/vps/deploy-asr.sh` (copies of the alpr ones, with `prune_images`), wired into `deploy.yml`, `detect-changes.sh`, the `lib.sh` tag list, `security-images.yml`, `dependabot.yml`, `docs/deploy.md`.
- **First rollout:** `ASR_TAG` starts as `unset`, so `asr` joins the `up -d` line of `deploy-api.sh` only after its first successful deploy. The api works without it.
- After deploy: repeat the session 2 timing on the VPS while the chat model is answering (as `infra/vps/llm-bench.sh` does), and check `docker stats`.

## Session 7. Recorder and microphone button (web, not yet placed)

- `apps/web/src/lib/voice-recorder.ts` (lazy): `getUserMedia` + `MediaRecorder`, silence detection with `AnalyserNode`, then `decodeAudioData` and resampling to 16 kHz mono WAV. No worklet or new dependency; handles Safari's format. Always stops the tracks so the browser's recording indicator goes off.
- `components/voice/VoiceButton.tsx` + `use-voice-input-actions.ts`: idle / asking permission / recording (pulse + seconds, still under reduced motion) / recognising. Cancel, `aria-pressed`, `announce()` for start, stop and errors.
- Messages: permission denied, no microphone, nothing heard, busy, too many requests. Hidden when offline, unsupported or status is off.
- `voice.*` strings in ua / ru / en in core (the search field is eager), "-" not a long dash.
- Component tests with a fake `MediaRecorder` (all states, cancel, tracks stopped, axe), run with `NODE_ENV=test`.

## Session 8. Microphone in search, header, privacy

- `infra/Caddyfile` line 62: `microphone=()` becomes `microphone=(self)` on the main site only; extend `caddyfile-headers.test.ts`. Without this the browser refuses the microphone.
- `SearchField.tsx`: button before the clear button (`pr-9` becomes `pr-16`), loaded on idle like `SearchButtons`, so the first paint does not change. Fills the field with `query`, else `text`.
- `/privacy` page and `docs/privacy-compliance.md`: audio goes to our own server, is turned into text and is not kept; a dictated chat question is then handled like a typed one (it may go to Google).
- New `e2e/tests/voice.spec.ts` (Chrome's fake microphone, mocked API).
- Skill `docs-after-feature`. PLAN.md "After deploy": reload Caddy, check with `curl -sI`, owner tries Android and iPhone.

## Session 9. Microphone in the chat

- `ChatDrawer.tsx`: button beside Send. The text is added to any draft and goes through the existing `submit()`, so **the personal-data check still runs before sending**. A spoken plate is replaced by `query`, so the plate lookup tool works.
- If the chat became busy or locked meanwhile, or the text is over `CHAT_MAX_MESSAGE_CHARS`, it stays in the input. Closing the drawer cancels a recording.
- Extend `ChatDrawer.test.tsx` (auto-send, personal-data dialog, busy, close) and `voice.spec.ts`; docs.

## Session 10. Listen button for replies

- Move the logic of `brand-pronounce/use-brand-speech-actions.ts` into `hooks/use-speech-actions.ts` (it already handles Android and missing-voice quirks); `BrandSpeech` uses it with its current rate and fallback.
- Add: splitting into sentences (Chrome can cut off long texts), `voiceschanged` (voices load late), normal speed.
- `ChatMessage.tsx`: Listen / Stop under each finished answer. Language from `guessTextLang`, else the UI language. Hidden when the device has no voice for it: no English voice reading Ukrainian.
- One reply at a time; stops on a new question, on close, and when recording starts (whichever of sessions 9 and 10 is later adds that link).
- Strings in the `chat` pack; tests with a fake `speechSynthesis`; `BrandPronounce.test.tsx` and `chat.spec.ts` stay green; docs.

## Final check (end of session 9 or 10, whichever is later)

`pnpm asr:up` + `pnpm dev`: speak a question in each language in the chat and in search, read a plate aloud, deny the permission, stay silent, press Listen; check phone width. Stop the `asr` container: microphones disappear after a reload and everything else works. Then the full test suite and `pnpm smoke:local`.
