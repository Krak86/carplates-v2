# Creative studio: VPS + WanGP on the owner's PC

Plan 2026-12-31, nothing built. One sub-task per session; start with the first unticked box.

## Context

The HOLYWATER vacancy (AI Full-Stack Engineer, Creative Tech, posted 2026-12-30, https://jobs.dou.ua/companies/holy-water/vacancies/383941/) was compared with our stack.

- **Covered:** TypeScript, NestJS, React / Next, GraphQL, Postgres, LLM tool use, queues (mail only), Docker.
- **Missing in code and md plans:** generative media, a multi-step AI pipeline, structured outputs, cost per generation.
- **Backlog, not in this plan:** external media provider, n8n / Slack / Airtable, second LLM provider, Meta / TikTok Ads API, GCP / AWS.

This tool closes the missing part: an admin picks a car make in `console.carsua.app/studio` and gets a 15-30 s vertical video with AI images, optional AI clips, music and voice, plus correct numbers from our registry.

**Owner decisions (2026-12-31)**

- Generation runs in the locally installed WanGP when the PC is connected.
- An external provider is only a named empty slot: no code, key or spending.

**Checked on the PC (2026-12-31):** `C:\AI\WanGP`, RTX 3070 with 8 GB VRAM, 32 GB RAM, **39 GB free on C:**. WanGP was not running.

## How the VPS reaches the PC

The PC calls the VPS, never the other way round:

```
console /studio -> API (VPS) -> Postgres: run + steps
                      ^
                      | HTTPS, outbound from the PC, worker token
                studio worker (PC, TypeScript)
                      |-> WanGP MCP server on 127.0.0.1 -> images, clips, music, voice
                      |-> ffmpeg -> final MP4
                      '-> upload to private R2 with a signed link
```

- **No open port, VPN, tunnel or static IP.** WanGP stays on localhost, without `--listen` or `--share`.
- The worker asks for work every few seconds and sends a heartbeat. No heartbeat for 60 s = "PC offline".
- **PC online:** the run starts. **PC offline:** the run waits as "Waiting for your PC". "External provider" is shown as "not set up".
- A step is leased (`FOR UPDATE SKIP LOCKED` + expiry). If the PC sleeps mid-step, the lease expires and the step is retried, 3 attempts at most.
- No BullMQ here: it would mean exposing Redis to the PC.

## Models

| Job                 | Model                                    | On the PC now?                               |
| ------------------- | ---------------------------------------- | -------------------------------------------- |
| Script              | `gemini-3.5-flash-lite` (runs at Google) | Not needed                                   |
| Scene images        | FLUX.3 Klein (`flux3_klein`)             | Yes                                          |
| Image to short clip | Wan 2.2 Enhanced Lightning I2V           | Yes; speed on 8 GB must be measured          |
| Music               | ACE-Step 1.5                             | Yes                                          |
| Voice               | OmniVoice, lists Ukrainian               | **No, needs a download**; quality not tested |

## Rules

- **AI never writes numbers.** The script holds `{{fact_id}}` placeholders and our code fills them. Raw digits or unknown ids fail validation. Numbers are text drawn over the picture.
- **Aggregates only:** no plates, VINs, owners or third-party photos. Prompts ask for no logos, plates or readable text.
- **The worker accepts only typed jobs** (Zod): a prompt, a model from its own allowlist, a size. Never a command, a file path or raw WanGP settings.
- **Licences:** check each model's own licence before publishing outputs. WanGP asks integrating products to disclose it in the UI and docs, so `/studio` shows "Generated with WanGP".
- Nothing is published automatically. No cloning of real people's voices.

## Sub-tasks

One box = one new session, **under 150k tokens** (sizes are estimates). In each session: read this file's top part and only that box, build, run the checks, tick the box, write 3-5 lines under "Notes for the next session", and end with a commit message. If a session reaches about 120k tokens, stop at a working state and split the rest into a new box (`a` / `b`).

### Part 1. Local demo, nothing on the VPS

- [ ] **1.1 WanGP client (~80k).** New package `apps/studio-worker` (TypeScript). MCP client with `@modelcontextprotocol/sdk` (already pinned in `apps/api`), WanGP started with `--mcp-webui` so the browser UI and the worker share one queue. Read only the needed parts of `C:\AI\WanGP\docs\API.md` and `CLI.md`. Run the `new-technology` checklist. **Done:** one command makes one image; a fake WanGP server covers the tests.
- [ ] **1.2 Speed test (~50k).** Measure time and VRAM for one image, one 3-4 s clip and one music track; check the three model licences. **Done:** a results table in this file and a decision: AI clips, or images with zoom and pan.
- [ ] **1.3 Video assembly (~90k).** ffmpeg module: scenes, text overlays, fades, music, 1080x1920. **Done:** `pnpm studio:demo --make toyota` makes an MP4 from a fixed script and the local database. **Owner gate: GO / NO-GO after watching it.**

### Part 2. Server side

- [ ] **2.1 Contracts and database (~80k).** `packages/shared/src/studio.ts` (facts, script, run, step, worker job, heartbeat, cost) and migration `0125_studio.sql` (check the next free number): `app.studio_runs`, `app.studio_steps`, `app.studio_workers`. **Done:** schema tests and migration pass.
- [ ] **2.2 Facts and script (~110k).** `apps/api/src/studio/`: facts from `CatalogService.make()` and `StatsService`; Gemini structured output, Zod check, one repair attempt. Reuse `chat/gemini-client.ts` and `ChatBudgetService.take()` (shared free quota); own limit `STUDIO_DAILY_RUNS`, default 5. **Done:** a valid script for a real make; fake provider in tests.
- [ ] **2.3 Worker API (~110k).** `/api/studio/worker/*`: heartbeat, claim, progress, complete, fail (`nestjs-new-endpoint` skill). `STUDIO_WORKER_TOKEN` with constant-time compare, own throttle, not in the public API doc. **Done:** wrong token -> 401, parallel claims get different steps, expired leases are retried.
- [ ] **2.4 Storage and overlays (~90k).** Signed PUT and GET links in `shares/r2-object-store.ts`, private bucket `carsua-studio`, transparent text PNGs from the `spa/og/og-card.ts` helpers. **Done:** upload and download work through signed links; existing OG cards unchanged.

### Part 3. Connect the PC

- [ ] **3.1 Worker loop (~110k).** `pnpm studio:worker`: heartbeat, claim, generate, render, upload; finished steps are skipped on retry. Pauses when WanGP is off or busy, or free disk is under 15 GB. Deletes only its own temp files. **Done:** full run against the local API; stopping the worker mid-step and restarting it finishes the run.

### Part 4. Console

- [ ] **4.1 GraphQL (~70k).** `studioRuns`, `studioRun`, `studioWorker`, `createStudioRun`, `retryStudioRun`, `cancelStudioRun`; admin only, audited with `auditLabel(ctx)`. **Done:** integration tests and schema snapshot.
- [ ] **4.2 Page `/studio` (~110k).** Follows the `/curation` pattern (session, fresh `checkAdmin`, Zod form, `gqlMutate` with `actingEmail`): form, "PC online / offline", run list. **Done:** a run can be created from the page.
- [ ] **4.3 Run page `/studio/[id]` (~90k).** Step progress, script, video, download, retry, cancel, time and cost; polls only while active. **Done:** checked in a real browser, wide and narrow.

### Part 5. Voice, optional

- [ ] **5.1 Ukrainian voice (~80k).** Owner frees disk space and downloads OmniVoice in WanGP; add a voice step and timed captions. **Done:** owner accepts the sound, or voice stays off.

### Part 6. Production

- [ ] **6.1 Deploy wiring (~90k).** `vps-deploy-change` skill: `STUDIO_ENABLED` (default off), `STUDIO_WORKER_TOKEN`, `STUDIO_R2_*`, 30-day bucket lifecycle; owner steps listed with secret scope. **Done:** deploy files and docs pass their tests.
- [ ] **6.2 Production check and docs (~80k).** Bot Fight Mode does not block the worker; PC offline -> run waits; worker started -> video appears; numbers match `/stats`; site speed unchanged. Then `docs-after-feature` and the `/ai` page. **Done:** first real video made from the console.

**Order:** 1.1 → 1.2 → 1.3 (gate) → 2.1 → 2.2 / 2.3 / 2.4 → 3.1 → 4.1 → 4.2 → 4.3 → 6.1 → 6.2. 5.1 can go any time after 3.1.

## Checks for every code session

`pnpm format`, type-check, lint, tests of the touched packages (web and console tests with `NODE_ENV=test`), and the console `build` for part 4.

## Notes for the next session

(empty)

## Done when

An admin creates a video from one form, the owner's PC generates it for free, and an offline PC only delays the run.
