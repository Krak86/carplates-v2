# БАЗ «Еталон» and other Ukrainian buses/trucks: wiki coverage + family names

## Context

`АІ4852ОО` is `БАЗ А079.14` (2011, bus, VIN `Y7FA07914B0007822`). The card shows no photo or wiki text. Every `wiki_image` row for `баз а079.*` is `not_found` because `wikiAliases.ts` has no БАЗ rule, yet Wikipedia has the article (en `BAZ A079`, uk `БАЗ-А079`) and Commons has `Category:BAZ A079`. The registry also holds ~20.5k БАЗ and ~2.7k `ЕТАЛОН` (А081, Chernihiv) rows, spelled many ways (`БАЗ  А079.14`, `А079.20 ЭТАЛОН`, `А08116Ш-0000040`).

ua-export.com is the УкравтоЭкспорт reseller shop: WooCommerce, ~810 products in 9 categories, one photo plus a Russian spec table per product, "all rights reserved".

- **Decision (user):** use it only as a **local research aid**, to find code -> family names and the models with no wiki coverage. Nothing from it is stored, shown or re-hosted. This keeps the "never scraped third-party catalogues" rule in `features-reference.md` "Generation specs".
- **Decision (user):** add a **curated family-name table** ("Еталон", "Дельфін", …), shown as a chip on cards.

## Mini-tasks (one session each, est. tokens in brackets, every one < 150k)

The order matters: each task needs the ones before it. Run `git status --short` at the start of each and end each with a commit message (CLAUDE.md).

### A. Research report (local only, dev tool)

**A1 notes (for A2-A4):**

- A3: `pnpm report:ua-export` (`--limit N`, `--top N`) fetches any uncached page itself, so in A4 it can do the crawl too (run it in the background). The category -> registry brand map is `FAMILY_BRANDS` in `ua-export-report.ts`; a family missing from it uses its own lower-cased name, so after the full run check the families with 0 cars in the CSV. The `alias` column is for the most common registry pair only. One code can have several product pages (A079.14 and its prigorod page), so never sum CSV rows. `photo` 0 or `statuses` `none` means no `wiki_image` `ok` row, not that Wikipedia has no article: B needs that checked per family. Trial run (8 Эталон URLs, cars / with photo): A079.14 4701/0, A079.23 2825/1278, A079.24 1036/0, A079.19 955/0.
- Import `loadRobots`, `getPage(url, rules, refresh)` and `listProductUrls` from `ua-export-fetch.ts`; do not fetch any other way. The pure sitemap parsers and `UA_EXPORT_ORIGIN` (`https://www.ua-export.com`) are in `ua-export-sitemap.ts`.
- 1075 product URLs (not ~810). The A079.14 page for the A2 fixture is `https://www.ua-export.com/shop/avtobusy/a079-14/` (also `…/a079-14-prigorod/`). A URL need not carry the family, so read it from the page breadcrumb.
- About 8 product pages are cached (incl. A079.14). A full crawl is ~36 min at 0.5 rps and resumable: in A4 just run `pnpm report:ua-export` in the background.
- A2: `parseProduct(html)` in `ua-export-parse.ts` returns `{ title, categories, specs }` or `null`; `categories` is `[type, family]` (`['Автобусы', 'Эталон']`). Titles are bare codes (`А079.14`, `А079.13 (пригород)`) with no brand. Some pages (079.45) have no spec table: `specs: []`.
- For A3: `wikiSearchName(brand, model)` is exported by `@carplates/shared`. The registry brand comes from the family category (`Эталон` pages are БАЗ / ЕТАЛОН rows), so it needs a small category -> registry brand map. A multi-line `pnpm exec tsx -e` fails on this Windows machine; use `node --import tsx <file>` from `scripts/`.

- [x] **A1. Sitemap + fetch/cache layer** (~60k): `scripts/src/ua-export-fetch.ts`: read `https://ua-export.com/sitemap.xml` -> product sitemap(s), list product URLs; polite fetch (`--rps 0.5`, generic UA, honour the robots.txt Disallow list, back off on 429); HTML cache in `scripts/.data/ua-export/` (git-ignored, check `.gitignore`). Pure URL-list parser + test.
- [x] **A2. Product page parser** (~70k): `scripts/src/ua-export-parse.ts`: `product_title`, category breadcrumb (brand / family, e.g. `Автобусы > Эталон`), spec table rows -> Zod-validated `UaExportProduct`. Fixture = the saved A079.14 page (trimmed) under `scripts/src/fixtures/`; colocated `ua-export-parse.test.ts`.
- [x] **A3. Registry cross-check report** (~80k): `scripts/src/ua-export-report.ts` + `pnpm report:ua-export` (scripts + root `package.json`). For each product: normalised code, registry count of matching `current_registration` rows (read-only SQL), whether `wikiSearchName` resolves, and the `wiki_image` status. Output: console top list + CSV in `scripts/.data/ua-export/report.csv`.
**A4 state (2027-01-01, not finished):** the crawl was stopped on purpose at about 375 of 1075 pages; they are cached, so `pnpm report:ua-export --top 80` resumes (about 23 min left). Only one crawl at a time (0.5 rps). No findings written and `docs/commands-reference.md` not yet updated. Done outside the mini-tasks: the VPS job `wiki-images-seed` (E2 uses it), so C1/C2 photos reach prod from the committed CSV.

- [ ] **A4. Run it + pick the candidates** (~50k): run the report once. Write a short findings list (family names, bus/truck families with registry volume and no wiki photo) into `docs/upfitters-plan.md`'s sibling `docs/bus-families-plan.md`, with the evidence per row. Add the command to `docs/commands-reference.md` (dev-only research).

### B. Wiki aliases (`packages/shared/src/wikiAliases.ts` `brandAlias`)

- [ ] **B1. БАЗ rules** (~50k): `баз` + `а079*` (any suffix, model inside the brand too, look-alike `A`/`А`, `Ш`, `эталон` tail) -> `named('BAZ', 'A079', 'БАЗ-А079')`; `2215`/`22154` -> `БАЗ-2215`; `т713*` only if A4 found an article. Tests in `wikiAliases.test.ts` with the real spellings above. Then build `@carplates/shared`.
- [ ] **B2. ЕТАЛОН rules** (~50k): verify the А081 article title via the Wikipedia API (uk/en), then `еталон`/`эталон` + `а081*`/`а-081*`/`а08116ш-…` -> that article. Tests + build.
- [ ] **B3. Other families from A4** (~90k): one tested rule per family that has an article (e.g. Богдан А09x, Рута, ЛАЗ, МАЗ bus codes), with no guessing. Touch `aliasUnification.test.ts` only if a family key changes. Build.

### C. Re-scrape photos and specs (local real DB: no TRUNCATE / bulk DELETE)

- [ ] **C1. БАЗ + ЕТАЛОН photos** (~40k): delete those brands' `-alias` cache files under `scripts/.data/wiki-images/{search,lead*}/`, then `pnpm ingest:wiki-images --aliased --all-kinds --min-cars 1 --brand баз --rps 1` (and `--brand еталон`) with `--refresh` (the old `not_found` rows wait for `next_retry_at`). Check with SQL, then `pnpm export:wiki-images:csv`.
- [ ] **C2. B3 families' photos** (~40k): the same steps, one brand at a time.
- [ ] **C3. Extra photos + infobox specs** (~70k): `wiki-candidates` for these brands. Check that `ingest:generations` / `ingest:wikispecs` follow the alias (`scripts/src/generations.ts:121`). If they do, run them for these models and re-export their seed CSVs. If not, note the gap in the plan doc and do not force it.

### D. Family names

- [ ] **D1. Shared normaliser** (~50k): move `normalize` / `headOf` / `LOOKALIKE` out of `upfitters.ts` into `packages/shared/src/registryCode.ts`. `upfitters.ts` imports them, its tests stay green, and nothing else changes.
- [ ] **D2. `modelNicknames.ts`** (~60k): `as const` rows `{ brandTokens, codePrefix, name, evidence }` (БАЗ `А079` -> Еталон, ЕТАЛОН `А081` -> Еталон, БАЗ `2215` -> Дельфін, plus A4 rows); `modelNickname(brand, model): string | null`; export from the shared index; test with real registry spellings; build.
- [ ] **D3. `ModelNicknameChip`** (~70k): `apps/web/src/components/ModelNicknameChip.tsx` (the `UpfitterBaseChip` chip style, text `«Еталон»`, tooltip `nickname.hint`) + i18n ua/ru/en in the core pack (no em dash, check `packs.test.ts`). Mount it next to `UpfitterBaseChip` in `ResultCard.tsx:349` and `VinResult.tsx:147`; the raw registry text stays as is. Tests: `ModelNicknameChip.test.tsx` and a БАЗ case in `ResultCard.test.tsx`.
- [ ] **D4. (Optional) plate page meta** (~50k): append the nickname to the `spa-text.ts` vehicle description (like `BASED_ON`) + `meta.test.ts`. Skip if not wanted.

### E. Verify and docs

- [ ] **E1. Browser check** (~60k): `pnpm dev` -> `/АІ4852ОО` (Commons hero with CC credit, БАЗ-А079 wiki intro, «Еталон» chip), a ЕТАЛОН А08116Ш plate, a СКС plate (upfitter chip unchanged), and the VIN `Y7FA07914B0007822`. `pnpm lint`, `pnpm typecheck`, the shared + web suites.
- [ ] **E2. Docs** (~60k): `docs-after-feature` skill. Update `features-reference.md` (alias bullet in "Export, wiki text…", a new nickname section), `plan-done.md`, the PLAN.md item + "After deploy" box (prod: after `deploy-ingest`, `run-ingest.sh wiki-images-seed` once, no re-fetch; then purge the Cloudflare cache for `/api/wiki*`; check `/АІ4852ОО`), the release entry, the About page if a source line changes (none expected) and the app version.

Total ≈ 1.0M tokens across 16 sessions. Biggest: B3 (~90k).

## Critical files

`packages/shared/src/wikiAliases.ts` (+test), `packages/shared/src/upfitters.ts`, new `packages/shared/src/registryCode.ts`, new `packages/shared/src/modelNicknames.ts` (+test), new `apps/web/src/components/ModelNicknameChip.tsx` (+test), `ResultCard.tsx`, `VinResult.tsx`, `apps/web/src/i18n/{ua,ru,en}.json`, new `scripts/src/ua-export-{fetch,parse,report}.ts` (+tests), `scripts/package.json`, root `package.json`, docs.

## Verification

- Shared and web unit tests (aliases, nicknames, chip, parser), `pnpm lint`, `pnpm typecheck`.
- `SELECT status, image_url FROM registry.wiki_image WHERE brand ILIKE 'баз%' AND model ILIKE 'а079%'` returns `ok` rows after C1.
- The browser check in E1.
