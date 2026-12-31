# Fun cards (`/fun-cards`) - plan 2026-12-11, steps 1-10 built 2026-12-11

A just-for-fun route that generates **novelty** Ukrainian car documents (driver licence per category, техпаспорт, ОСЦПВ policy) with random, editable text and an uploaded photo, exported as PNG / PDF / "scan". Drunk mode (bigger tilt angles) makes the card look like a 3D scan.

## Boundary rules (fixed, not configurable)

A faithful licence / техпаспорт / policy with a face upload and export works as a fake-ID kit, so these are novelty cards, not replicas:

- The watermark "ЗРАЗОК · SPECIMEN · НЕ Є ДОКУМЕНТОМ · carsua.app" is **always burned into every render and export** (canvas, PNG, PDF, scan). Only its _style_ is selectable (tiled diagonal / big stamp / ribbon, colour, opacity 35-70 %); it always crosses the photo and the main fields. No "real / no watermark" mode.
- No тризуб / state emblem, no official "УКРАЇНА / МВС" headers, no МВС / ГСЦ / МТСБУ logos, no MRZ / QR / barcode, no copy of the КМУ №844 layout. Title band: "carsua FUN CARD".
- Photo stays on the device (IndexedDB). Test avatars are added by the owner; the picker says users are responsible for the rights to photos they upload.

## User controls

- Numbers and codes are generated from scratch in a realistic format (series + digits, policy no., VIN-like id, plate from `REGIONS`); every one is editable, 🎲 per field and "🎲 all".
- Every name / place / issuer is `{ cyr, lat }`; typing either side fills the other (КМУ №55 transliteration; the reverse is best-effort). Dates `DD.MM.YYYY`.
- Checkboxes: shown fields, licence categories (A1 A B1 B C1 C D1 D BE C1E CE D1E DE T, each with its own issue date), signature, photo grayscale.
- Selectors: doc kind, finish (plastic / laminated paper / worn), gloss + wear, watermark style, colour theme, label languages (UA+EN, UA+EN+FR, UA only).

## URLs

- `/fun-cards` = hub (3 tiles). `/fun-cards?doc=licence|registration|policy` = that generator; tabs switch `doc` via `setSearchParams`. Optional `&cat=B` preselects a licence category. Zod-parsed; unknown `doc` = hub.
- Later: `&plate=` / `&vin=` prefill (below). Each `doc` gets its own title / meta text (check whether `spa-text.ts` can key on the query).
- Guide `/read/driver-docs` with anchors `#carry #licence #registration #policy #other #sources`, cross-linked both ways with `?doc=`.

## Libraries

No UA document library exists and none is wanted. Reuse: Canvas 2D (pattern of `apps/web/src/lib/plate-card.ts`; the preview is the export canvas), `jspdf` (already a dep), `canvas.toBlob` for PNG. New: `react-easy-crop` (MIT, pin the version in PLAN.md). Auto-crop = browser `FaceDetector` if present, else a centre 3:4 crop; lighting = auto-levels + brightness / contrast / grayscale on canvas. Background removal and MediaPipe are follow-ups (too heavy).

## Drunk / scan mode

`useCardMotion` (`apps/web/src/hooks/useCardMotion.ts`) gets an optional `maxTiltDeg` (default `1`; the route passes 12 in drunk mode) plus an idle sway and moving glare; honour `prefers-reduced-motion`; reuse `CardTiltToggle`. "Scan" export: the flat card (watermark already drawn) on a desk background with a perspective warp, shadow, glare and noise.

## Saving

Photo: IndexedDB `carplates.fun-cards` (add to `lib/clear-device-data.ts`). Text: `funCards` (≤ 10, `.nullable().optional()`) in `userSettingsSchema` (`packages/shared/src/account.ts`, not `schemas.ts`) for signed-in users; localStorage for guests. No migration, no endpoint.

## Prefill from a lookup (after the 3 kinds work)

`?plate=` / `?vin=` Zod-parsed (plate through `normalizePlate`), refetched with `plateQuery` / `vinQuery` (`apps/web/src/lib/queries.ts`). `prefillFromLookup`: техпаспорт = plate, make / model / year, colour, body, fuel, engine, mass, seats, VIN; policy = plate + make / model; licence = `categoryForVehicle` (car B, motorbike A, truck by mass C1 / C, bus D1 / D, trailer BE / CE). Person fields stay random, never from the registry. Miss / offline = random data with a note. Entry chip "🪪 Fun docs" on `ResultCard` / `VinResult` (menu: licence / техпаспорт / policy, hidden offline).

## Built so far (steps 1-10) - notes for the next session

- Files in `apps/web/src/routes/fun-cards/`: `types.ts`, `helpers.ts` (+test), `render.ts` (+test), `storage.ts` (guest localStorage `carplates.funCards`, `cardStyleSchema` reusable for step 7), `use-fun-card-actions.ts`, `FunCardsRoute.tsx`, `FunCardsHub.tsx`, `FunCardCanvas.tsx`, `FunCardEditor.tsx`, `FunCardFieldRow.tsx`, `FunCardStyleForm.tsx`, `CategoryPicker.tsx`, `form-classes.ts`.
- Card text is a flat `Fields` string map per document (`<key>` + `<key>Lat`, `cat.<CAT>` = issue date, `hide.<key>` = '1'), so it syncs as plain strings in step 7. Style is `CardStyle`.
- `renderCard(ctx, {doc, fields, style}, photo)` takes a ready photo (`CanvasImageSource | null`, cropped 3:4, levels and grayscale already applied - that is step 4's job; `style.grayscale` is NOT applied in render). The watermark is drawn last inside `renderCard`; every export must go through it. `renderToCanvas(input, photo, scale)` exists for exports.
- Drunk mode = the existing global `cardTiltEnabled` store flag + `CardTiltToggle`; `useCardMotion(enabled, maxTiltDeg)` (done early, 12 deg in `FunCardCanvas`), sway = `fun-card-sway` utility in `global.css`. Step 5 done and verified in a browser: glare overlay has `motion-reduce:hidden`, sway is off under reduced motion, tilt stays 0; tests in `FunCardCanvas.test.tsx` + `useCardMotion.test.tsx`. The 1280px overlap nit is fixed (tilt 12, sway scale 0.93).
- Step 4: `PhotoPicker.tsx` + `use-photo-actions.ts` (state, derived card canvas via `useMemo`, debounced IndexedDB save), `photo.ts` (decode, downscale to 1600 px JPEG which also drops EXIF, FaceDetector, `makePhotoCanvas` applies levels / brightness / contrast / grayscale), `photo-db.ts` (`carplates.fun-cards`, in `DEVICE_DATABASES`), `avatars/avatars.ts` (`import.meta.glob` over the folder: just drop images in, an empty folder hides the row). Pixel ops + crop maths are in `helpers.ts`. The picker shows only on the licence tab (the other kinds draw no photo). Grayscale is the existing style checkbox. Tried in a browser (upload, crop, auto crop, remove work; avatars folder is empty so that row is hidden; IndexedDB reload persistence not checked).
- Step 6: `export.ts` (`exportPng` / `exportPdf` / `exportScan`, `exportCard(kind, input, photo)`, all start from `renderToCanvas`, so the watermark cannot be skipped), `scan.ts` (pure `seededRandom`, `scanQuad`, `perspectiveFraction`, `warpStrips` (strip-sliced affine warp), `addNoise`; `renderScan` = desk + shadow + warp + glare + grain, 1600x1120), `use-export-actions.ts` (busy/failed, `downloadBlob`), `FunCardExport.tsx` (3 buttons under the preview), keys `funCards.export.*`. PDF = existing `jspdf` (lazy dynamic import, no new dep, no font fetch): one A4 page, card at real size (ID-1 85.6 mm, policy 148 mm), English footer + metadata subject. `test-canvas.ts` = shared recording canvas (`stubCanvas` for jsdom). Tests: `export.test.ts` (3 paths x 3 docs x 3 styles, scan draws the mark before placing the card, PDF footer), `scan.test.ts`. Browser-checked: all three files download, PNG and scan show the watermark; PDF is a valid `%PDF` blob (2.5 MB, not opened visually).
- Step 7: model = one card per doc kind (3), each `{doc, style, fields}` with the shared look copied in; the schema allows up to 10 so named cards need no schema change. `funCardSchema` + `FUN_CARD_LIMIT` / `FUN_CARD_DOCS` in `packages/shared/src/account.ts` (`style` is a loose record there; the web re-parses it with `cardStyleSchema`, so one bad value falls back alone). `sync.ts` (`toSyncCards` / `fromSyncCards` / key-order-free `cardsSignature`), `settingsStore.setFunCards`. `useFunCardActions`: a changed account copy replaces local text (derived during render, no effect), and only a real user edit is pushed (`edited`), so signing in never overwrites the account with this device's random defaults. Guests: localStorage only, as before. Note line `funCards.save.account` / `.guest` under the preview. Tests: `account.settings.test.ts` (shared round-trip with / without `funCards`, cap, junk), `sync.test.ts`. NOT browser-checked (no local sign-in tried): the sign-in -> edit -> other-profile sync flow. Known tiny race: a keystroke landing between the push and its re-render can be reverted by the echo.
- Step 8: guide `/read/driver-docs` in `apps/web/src/routes/read/driver-docs/` (`content.ts` inline ua/ru/en: `SECTIONS` carry / licence / registration / policy / other, dated `SOURCES`, `RULES_CHANGE`, `FUN_LABEL`; `DriverDocsSections.tsx` = generic `DocSection` + `SourcesSection`; `DriverDocsRoute.tsx`). Registered: `App.tsx` (pack `read`), `ROUTE_TITLE_KEYS`, `STATIC_PAGES` + `sitemap.test.ts`, `DRIVER_DOCS_PATH` in `GUIDE_PATHS` / `GUIDE_META` (📑, hue 120), `ARTICLES` (`DRIVER_DOCS_LEAD` / `_TAGS`), key `nav.readDriverDocs`. Links both ways: each section with a card ends with "Make a fun card" to `/fun-cards?doc=`; `FunCardsRoute` shows `<ReadGuideLink>` to `#<doc>` (hub: top of the guide), and its route now loads the `read` pack too. Fields are described in words only; no fees, validity periods or weight limits beyond the category summary. **The banner `assets-src/read/driver-docs.webp` is a generated placeholder (two flat cards on a gradient): replace it with a Fooocus picture and re-run `pnpm build:read-images`.** Browser-checked: all anchors, the 3 links each way, hub card + banner, no console errors. Facts (category limits, Diia equivalence, 083/o, MTSBU check) are from memory of the cited pages, not re-read: skim them before release.
- `spa-text.ts` is path-only: one title/description for all `?doc=` pages (no per-doc meta).
- i18n: keys `funCards.*` (pack) plus `nav.funCards`, `play.funCards.*` (core). Add new keys with a Node script that rewrites the three JSONs (see `apps/web/src/i18n/*.json`, flat, 2-space indent), then run prettier.
- Step 9: `use-lookup-prefill.ts` (`?plate=` / `?vin=` refetched with `plateQuery` / `vinQuery`, no new /api query so nothing for `offline-cache.ts`; VIN falls back to the decoded make/model/year when the registry has no row) returns none / loading / ready / missed(offline). `FunCardsRoute` merges `prefillFromLookup` into all three documents once per lookup key (derived during render), shows a skeleton card while loading and a small note on done / miss / offline; junk params are dropped silently (random data, no note). Doc tabs carry the plate / vin along. Licence prefill ticks the `categoryForVehicle` category with today's date but does not untick the random ones. Chip: `components/FunDocsChip.tsx` (inline 3-link expander, hidden offline, test) on `ResultCard` (plate link) and `VinResult` (VIN link); its keys `funCards.chip.*` and `funCards.doc.*` are `keep` in core (`packs.ts`). Browser-checked: chip -> техпаспорт prefilled, licence category, `?plate=junk` random; offline hiding only by unit test (dev server cannot load lazy chunks offline).
- Step 10 (docs): `features-reference.md` "Fun cards" is the condensed reference (read it first); `plan-done.md` entry, PLAN.md ✅, privacy note `legal.privacy.funCards.note` (device section), `about.feature.funCards`, release item on 2026-12-11 (`v2.1833`; bump to `v2.<count>` on later web changes that day). All 10 steps are done: what remains is "Open items" and the Backlog line below.
- Placeholder avatar (2026-12-11): `avatars/avatar-01..09.webp` (3:4 face crops, 600x800); with no saved photo `use-photo-actions.ts` shows a random one (`isDefault`, never written to IndexedDB; an upload or picked avatar is). Test: `use-photo-actions.test.tsx`. Not browser-checked. Images excluded on purpose: nudity / sexualised, minors, copyrighted characters, real-person likenesses.
- Watermark styles (2026-12-11): besides tiled / stamp / ribbon there are quiet `corner` (badge) and `strip` (edge band) with a `watermarkCorner` position (br / bl / tr / tl); they are a sized, white-backed label at opacity 35-70 %, never smaller or removable. `funTitle` (checkbox, default on) switches the title band between "carsua FUN CARD" and just "carsua" (the brand always stays). Tests in `render.test.ts`. Browser-checked (corner badge + brand-only title).
- **Decision: the watermark stays for everyone, signed in or not** (boundary rule, no setting, not removable for accounts). Do not add a paid / account switch that removes it.
- Steps 4-5 verified in a browser (chrome-devtools MCP, dev server on :5173). Work step by step and STOP after each step (owner's instruction).

## Open items (carried over, not part of a step)

- Step 7 sync NOT browser-checked with a real sign-in.
- Step 8 banner `assets-src/read/driver-docs.webp` is a generated placeholder: owner replaces it with a Fooocus picture, then `pnpm build:read-images`. Step 8 facts re-checked 2026-12-11 via search (hsc.gov.ua returned 403 to fetches, so its pages were only seen as search titles): T = trams and trolleybuses, C over 7.5 t, D1 9-16 seats, MTSBU check by plate / VIN / policy number, "physical licence needed if the app does not show it"; form 083/о number removed (sources conflict, replaced by later orders). Not read in full: the HSC pages and the 2026 MOZ/MVS order on driver medical exams - owner may re-check.
- Step 9: offline hiding of the chip only unit-tested (dev server cannot load lazy chunks offline); `FunDocsChip` links by the Cyrillic-normalised plate from `data.plate` (parser normalises it, works).
- Drunk-mode nit fixed (v2.1834): `DRUNK_TILT_DEG` 18 -> 12 and the sway keyframes carry `scale(0.93)`; at 1280px the card now stays at x 25-659 (was clipped at 0). Reduced motion unchanged (no sway, tilt 0).

## Steps

- [x] 1. Pure bits in `routes/fun-cards/helpers.ts` + `types.ts`: `DOC_KINDS`, `CATEGORIES`, URL params schema, `translitUa` + reverse, random generators, `categoryForVehicle`, `prefillFromLookup`; tests
- [x] 2. `render.ts`: card frame, watermark (3 styles, always on), `renderLicence` / `renderRegistration` / `renderPolicy`; tests that the watermark is drawn for every kind and style
- [x] 3. Route `/fun-cards` hub + `?doc=` tabs, editor form (checkboxes, selectors, 🎲, Cyr / Lat pairs), live preview; register per the matching `.claude/skills/` checklist "new route"; `funCards` lazy i18n pack (ua/ru/en)
- [x] 4. `PhotoPicker`: upload, test avatars, crop, auto-crop, levels / brightness / contrast / grayscale, rights note, IndexedDB, `clear-device-data.ts`
- [x] 5. Drunk mode: `useCardMotion(maxTiltDeg)`, sway, glare (verified in browser; glare hidden under reduced motion via `motion-reduce:hidden`)
- [x] 6. Export: PNG, PDF, "scan" PNG; watermark tested on every path, doc kind and style (verified in a browser)
- [x] 7. Saving: `funCards` in `userSettingsSchema` (rebuild `@carplates/shared`), localStorage for guests, sync for signed-in users
- [x] 8. Guide `/read/driver-docs` (inline `L10n` ua/ru/en, dated `SOURCES`, banner via `build:read-images`) + cross-links
- [x] 9. Prefill via `?plate=` / `?vin=`, then the "🪪 Fun docs" chip
- [x] 10. Docs: features-reference "Fun cards", plan-done entry, privacy note (photo stays local)
- [ ] Backlog: міжнародне посвідчення (A6), зелена карта, тимчасовий талон, довіреність, довідка 083/о; (done 2026-12-31: face crop with YuNet and background removal with MODNet, both on the device)

## Verification

`pnpm --filter @carplates/shared build`, `pnpm format`, `pnpm -r type-check`, `pnpm --filter @carplates/web test`. In the browser: guide links open the right `?doc=`; tabs + back button; each kind generates; photo crop / lighting; drunk mode; PNG / PDF / scan all show the watermark; plate chip prefills the техпаспорт and licence category; `?plate=junk` falls back to random; sign in, save, reload elsewhere (text syncs, photo does not).
