# Photo search: car model guess + live progress (plan, 2026-12-11)

> Tracking boxes: PLAN.md "Photo search: car model guess + live progress". Each step below is one session, sized to stay under ~150K tokens: read only the files it names, grep `^## ` in big docs, never read them whole.

## Context

A photo with no readable plate ends in a dead end ("На фото не вдалося розпізнати номер"; test photo: two Dodge Challengers, no plates). Goal: keep the not-found line and add cards for the detected car(s), each linking to its catalog page (`/cars/:make/:model`) and styled like the semantic-search hit cards. Also show **live step-by-step progress** while a photo is recognized.

Constraints:

- **Self-hosted** like the plate ALPR (no Gemini, no paid service).
- The 2026-12-01 research rejected exact make/model recognition (PLAN.md "Photo vs registry check"). This plan answers its objections with a zero-shot image-text model plus a cheap adaptation on our own data, behind an **eval gate first**.
- Wording is always "looks like / possibly", never a firm identification.

## Model choice

VPS: Contabo Cloud VPS 6, 6 vCPU / 12 GB, **no GPU**. The ALPR container has `mem_limit 1536m` and `cpus: 3` (`infra/docker-compose.prod.yml`).

- **Primary: SigLIP 2 base patch16-224** (Apache-2.0), vision tower only, int8 ONNX (~95 MB file, ~200-300 MB RSS).
  - Same size and speed class as CLIP ViT-B (~150-300 ms per crop on CPU), but trained with a better loss on more data. That is reported to help on fine-grained classes; the eval checks it on our photos rather than trusting it.
  - Its text side is multilingual, so a prompt can include the Cyrillic name ("ВАЗ 2107 / Lada 2107").
  - The same embedding serves zero-shot and the probe below, so one model does both.
- **Baseline: OpenAI CLIP ViT-B/32** (MIT).
- **Rejected:**
  - SigLIP so400m and CLIP ViT-L: over 1 s per crop and 0.5 GB+ inside the 1.5 GB container.
  - MobileCLIP: Apple's research-only licence.
  - CompCars and Stanford Cars: non-commercial datasets.
  - A full fine-tune: impossible without a GPU, and unnecessary.
- **Memory:** measure the ALPR container's RSS on prod first (`docker stats`). Raise `mem_limit` only if the model does not fit, keeping the sum of limits in mind (Postgres 6g, api 1.5g, ingest 2g).

## Lanos / VAZ / ZAZ: adapt on frozen embeddings

Zero-shot knows these cars only as well as its web data does: Lada and Lanos fairly well, ZAZ and Bogdan less, and generations (2106 vs 2107) poorly. The fix is training on top of the frozen embeddings, which takes seconds on a laptop CPU:

- A **kNN gallery plus a linear probe** (logistic regression per `make/model`). The runtime adds only `car_probe.npz`, a few MB.
- **Auto-labelled data:** eval photos with a readable plate. Registry make/model labels the YOLOX crop. Raw photos stay gitignored; only embeddings are committed. User uploads are never collected.
- **Rare classes from Wikimedia Commons:** only CC0 / CC-BY / CC-BY-SA / PD files. A manifest records URL, licence and author, credited on About. Images are never shipped. Target 20+ crops per class among the ~150 most registered UA models.
- **Scoring:** the probe where a class has enough samples, zero-shot text prompts otherwise. Scores are calibrated so `MIN_GUESS_SCORE` means the same for both.

**Gate**, on a held-out split, numbers recorded in PLAN.md:

- Pass: make top-1 ≥ 70 % and model top-3 ≥ 50 % → build everything.
- Only the make passes → make-only cards linking `/cars/:make`.
- Neither passes → stop and record the verdict.

## Implementation steps (one session each)

### S0 - docs setup (done 2026-12-11)

- This file lives at `docs/photo-model-guess-plan.md`; PLAN.md has one `[ ]` box per step S1-S8.

### S1 - labels + model files (ALPR, no API/web)

- Owner on the VPS: report the ALPR container's RSS (`docker stats`).
- `scripts` CLI `pnpm export:model-labels` → `services/alpr/models/car_labels.json`. Keys are `make/model`, plus prompt text in en + the Cyrillic respelling from `brand_pronunciation`. Source is `catalog_model`, limited to models with UA registrations.
- Pin the SigLIP 2 base and CLIP B/32 int8 ONNX files (sha256, build-time download like the api embedder, or committed if ≤ ~100 MB like YOLOX). Add a Python step `pnpm alpr:labels` that runs the text encoder once → `car_text_emb.npy` (committed). The text encoder is not in the runtime image.
- Done when: both embedding files exist for both models and `pnpm alpr:test` is green.

### S1 result (done 2026-12-12), what S2 can rely on

- `services/alpr/models/car_labels.json`: `{version, labels:[{key 'make_slug/model_slug', make, model, makeName, modelName, n, prompts:{en, ua}}]}`, 1689 labels. Row order = row order of the embeddings.
- `car_text_emb_siglip2.npy`: fp16 (1689, 2, 768), prompt 0 = en, 1 = ua. `car_text_emb_clip.npy`: fp16 (1689, 1, 512), en only. Rows are L2-normalised.
- Vision towers `models/siglip2_vision_int8.onnx` (in: `pixel_values`, out: `pooler_output` 768) and `clip_vision_int8.onnx` (out: `image_embeds` 512): gitignored, fetched at image build by `fetch_car_models.py` (pins in `car_models.lock.json`). Locally they are already in `models/`.
- Preprocessing (from the HF preprocessor configs): SigLIP 2 = resize to 224x224 (no crop, bilinear), rescale 1/255, mean/std 0.5. CLIP = resize shortest edge 224 (bicubic), centre crop 224, mean [0.481,0.458,0.408], std [0.269,0.261,0.276]. Normalise the image embedding before the cosine.
- SigLIP's learned logit scale / bias are not in the ONNX: calibrate scores yourself (softmax temperature on the eval).
- VPS ALPR container baseline: 503 MiB / 1.5 GiB; local dev container idles at 185 MiB. Measure RSS with the model loaded and record it.
- The eval needs the Docker image rebuilt (`pnpm alpr:build`); `pnpm alpr:test` runs the unit tests; new test files must be added to the `alpr:test` script (mounts + module list in package.json).

### S2 - zero-shot guesser + eval

- `services/alpr/model_guess.py`:
  - `vehicle.py` `detect_vehicles` → up to 3 largest car/truck/bus boxes (with a minimum size).
  - Crop → image encoder → cosine against the text embeddings → top-3 `{key, score}`.
  - ORT session pinned to 1 thread with spin-waiting off, like YOLOX.
- `app.py` route `POST /recognize/model` → `[{ box (0-1), kind, guesses }]`. Best-effort (errors give an empty list), `ALPR_MODEL_GUESS=0` opt-out. Tests in `test_model_guess.py`.
- `services/alpr/eval-model.mjs`, pattern of `eval-vehicle.mjs`: plate's vehicle crop vs the registry make/model. Reports make top-1, model top-3 and ms per crop, for both models.
- Done when: the zero-shot numbers are recorded in PLAN.md.

### S2 result (done 2026-12-12), what S3 can rely on

- `model_guess.py`: `guess_models(frame_bgr, name)` -> `[{box (0-1 x,y,w,h), kind, guesses [{key, score}], ms}]`; `embed(rgb, name)` (L2-normalised image embedding), `preprocess`, `rank(embedding, text, labels)` (best of the prompts per label, softmax scale 100, uncalibrated), `pick_vehicles` (car/truck/bus, max 3, side >= 96 px, area >= 2 % of the frame). The probe should reuse `embed` so gallery and runtime preprocessing match.
- `POST /recognize/model?model=siglip2|clip` returns `{results:[...]}`; `ALPR_MODEL_GUESS=0` gives an empty list; `ALPR_MODEL_GUESS_MODEL` sets the default tower (siglip2).
- `eval-model.mjs` caches photo -> truth (plate vehicle box + catalog key via the dev API and `/api/catalog/lookup`) in `eval/model-truth.json` (113 vehicles, 80 photos, 75 distinct models; `--refresh` rebuilds, `--models` picks towers); results per vehicle in `eval/model-results.json`. S3 can build the gallery from `model-truth.json` (crop = box) and must split by photo / plate for the held-out set.
- Zero-shot numbers (89 of 113 vehicles got a guess): SigLIP 2 make top-1 37.1 %, model top-3 18.0 %, 167 ms median per crop; CLIP make top-1 27.0 %, model top-3 15.7 %, 47 ms. Far below the gate (70 % / 50 %); Kia ~73 % make, Lada / ZAZ 0 %. Only 75 models appear in the eval, so the gallery needs the Wikimedia rare classes to reach ~150 models.
- ALPR container RSS 466 MiB with both towers run; the 22 % of vehicles without a guess are below the size filter or missed by YOLOX.

### S3 - probe + gallery, gate decision

- `services/alpr/build-gallery.mjs` turns the eval photos into embedding + label rows. Add a Wikimedia manifest and fetch script for rare classes.
- Train the probe (a Node or Python one-off on the dev machine) → `car_probe.npz`. `model_guess.py` uses the probe with the zero-shot fallback and calibrated scores.
- Re-run the eval on the held-out split for all three variants. Then:
  - Pick the model and set `MIN_GUESS_SCORE` / `MIN_GUESS_MARGIN`.
  - Check `eval.mjs`: plate reads and latency unchanged.
  - Record the gate verdict. **Stop the plan here if it fails.**

### S3 result (2026-12-12): GATE FAILED, plan stopped before S4

Held out by plate, SigLIP 2: probe make top-1 39.6 % / model top-3 43.8 %, kNN 51.0 % / 36.5 %; CLIP probe 39.6 % / 42.7 %. Needed 70 % / 50 %; not even make-only passes. Numbers, method and caveats: PLAN.md S3. S4-S5 are not built; S6-S7 (progress) are independent and can proceed.

### S4 - shared contract + API

- `packages/shared/src/photoModels.ts` (own file, **never `schemas.ts`**; fields `.nullable().optional()`): the response schema, threshold constants and a weak-guess filter. Tests, then `pnpm --filter @carplates/shared build`.
- `apps/api/src/recognize/model-guess.service.ts`:
  - ALPR call via `fetchJson` + Zod.
  - Joins keys to `catalog_model` for names and `/cars/<make>/<model>` urls (has-page check).
- `POST /api/recognize/model` in `recognize.controller.ts`: `readUpload`, `@Throttle` 20/min, explicit `@Inject`.
- `PHOTO_MODEL_GUESS` in `env.ts`, default off; off → 503. Not public-prefixed, not offline-cached.
- Tests: `model-guess.service.test.ts` with a mocked ALPR.

### S5 - web cards

- `lib/api.ts` `recognizeModel`.
- `use-plate-recognition.ts`: a plate-mode 404 → call it with the same shrunk blob and the same abort controller, and store `modelGuesses` on `PhotoThumbnail`. Never for VIN or shared photos.
- New `components/PhotoModelGuesses.tsx` under the not-found line in `SearchRoute.tsx` (~line 524). Each card, styled like `semantic/SemanticHitCard.tsx`:
  - "Looks like" label and the top guess as a link.
  - Up to 2 alternatives and a caveat line.
  - Several cars → numbered cards with colours matching car outlines in `PhotoPlateBoxes` (`labelColorVar`).
- Pending shows a quiet line; nothing / 503 / error shows nothing extra. Strings `recognize.model.*` (ua/ru/en, "-" not an em dash) in the right pack (check `i18n/packs.ts`).
- Tests: hook path and `PhotoModelGuesses.test.tsx` (axe).

### S6 - progress, client steps

- Pure reducer `photo-progress.ts` with steps: meta → shrink → upload % → server → (model guess) → done / error / abort.
- `xhrPost` helper in `lib/api.ts` (`fetch` has no upload progress), with the same `ApiError` mapping and `AbortSignal`. `recognizePlate` / `recognizeModel` use it.
- `PhotoThumbnail` status becomes a step list:
  - ✓ for done steps, a spinner for the current one, a thin % bar for the upload.
  - The list stays ~1 s after success.
  - `role="status"` announces step changes only, never each %; reduced motion turns off the spinner.
  - The 8 s slow hint is kept.
- Strings `photo.step.*`. Tests: the reducer and the component.

### S7 - progress, server steps (streamed)

- `POST /api/recognize/plate/local?progress=1` → `application/x-ndjson` with steps `detect` → `ocr` → `registry` → (`document`) → a final `{result}` or `{error}`. The API emits a step before each ALPR / registry call; ALPR-internal steps only if cheap. Without `?progress=1` the answer is plain JSON (shares, tests).
- Same for `/api/recognize/model`: `cars` → `compare` (N models).
- Event schema in its own shared file, `safeParse` per line (pattern of `use-chat-actions.ts`), feeding the S6 reducer.
- Tests: the parser, and a controller stream-order test with real Nest + Fastify (like `shares.controller.test.ts`).

### S8 - manual check + release

- Manual check with `PHOTO_MODEL_GUESS=1`:
  - The Challenger photo → not-found line + cards + outlines.
  - A plate photo → normal flow, no guess call.
  - A VIN photo → no guess.
  - ua/ru/en, light/dark, phone width.
- Bookkeeping:
  - `docs/features-reference.md` section "Photo search: car model guess": model, licence, sha256, gate numbers, limits.
  - About credits (model + Wikimedia).
  - `docs/plan-done.md`, release entry + app version (`docs/checklists.md`).
  - PLAN.md "After deploy": set `PHOTO_MODEL_GUESS=1`, redeploy ALPR + api + web.

## Critical files

- `services/alpr/vehicle.py` (reuse `detect_vehicles`), `services/alpr/app.py`, new `model_guess.py`, `eval-model.mjs`, `build-gallery.mjs`
- `packages/shared/src/photoModels.ts` (new), `apps/api/src/recognize/recognize.controller.ts`, new `model-guess.service.ts`, `apps/api/src/env.ts`
- `apps/web/src/components/use-plate-recognition.ts`, `PhotoThumbnail.tsx`, new `PhotoModelGuesses.tsx`, `apps/web/src/lib/api.ts`, `apps/web/src/routes/SearchRoute.tsx`

## Verification (every step)

- `pnpm format`, lint, typecheck, and the tests named in the step; `pnpm alpr:test` for ALPR steps.
- End each session with a commit message (CLAUDE.md) and tick the step's PLAN.md box.

## Handoff message for a new session

```
Continue "Photo search: car model guess + live progress".
Read docs/photo-model-guess-plan.md (the plan, incl. "S3 result" and the S4/S5 notes) and the
PLAN.md section "Photo search: car model guess + live progress". Next is S8 (the last step)
(do ONE step per session, reading only the files it names; grep `^## ` in big docs, never read them whole).
State: S1-S7 are done. S6: reducer `components/photo-progress.ts`, `PhotoProgressList`, `xhrPostImage` in lib/api.ts. S7: `?progress=1` NDJSON on /api/recognize/plate/local and /model
(`packages/shared/src/photoStream.ts`, `apps/api/src/recognize/progress-stream.ts`; steps shrink, upload, server, detect, [document], [registry], [cars], [compare]);
nothing has been checked in a real browser yet. The S3 gate FAILED (make top-1 51 %, model top-3 44 % held out), but the owner
decided to ship the model-guess cards as an EXPERIMENT (ALPR tower "auto" = SigLIP 2 + probe vs CLIP, higher
top-1 wins; cards only from score 0.35) and may remove it after trying it on prod (removal recipe in PLAN.md S5).
GitHub variable PHOTO_MODEL_GUESS=1 is already set. Do not tune or extend the guess itself.
S8 = manual check in the real browser (run skill; Challenger photo, plate photo, VIN photo, ua/ru/en, light/dark, phone width, also
that the step list streams and looks right, and whether the stream is buffered behind the proxy), then docs: features-reference section,
about credits, plan-done, release entry + app version (docs/checklists.md). Bookkeeping must state the failed gate and the numbers honestly.
Self-hosted only (no Gemini). No Python on this machine (ALPR tests: pnpm alpr:test).
When done: tests green, tick the box, record numbers in PLAN.md, end with a commit message (no git commit/push).
```
