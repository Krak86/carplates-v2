# БАЗ «Еталон» and other Ukrainian buses/trucks: wiki coverage + family names

## Context

`АІ4852ОО` is `БАЗ А079.14` (2011, bus, VIN `Y7FA07914B0007822`). The card shows no photo or wiki text. Every `wiki_image` row for `баз а079.*` is `not_found` because `wikiAliases.ts` has no БАЗ rule, yet Wikipedia has the article (en `BAZ A079`, uk `БАЗ-А079`) and Commons has `Category:BAZ A079`. The registry also holds ~20.5k БАЗ and ~2.7k `ЕТАЛОН` (А081, Chernihiv) rows, spelled many ways (`БАЗ  А079.14`, `А079.20 ЭТАЛОН`, `А08116Ш-0000040`).

ua-export.com is the УкравтоЭкспорт reseller shop: WooCommerce, ~810 products in 9 categories, one photo plus a Russian spec table per product, "all rights reserved".

- **Decision (user):** use it only as a **local research aid**, to find code -> family names and the models with no wiki coverage. Nothing from it is stored, shown or re-hosted. This keeps the "never scraped third-party catalogues" rule in `features-reference.md` "Generation specs".
- **Decision (user):** add a **curated family-name table** ("Еталон", "Дельфін", …), shown as a chip on cards.

## Status (2027-01-01)

- Done: A1-A4, B1, B3, C1, C2, C3, D1, D2, D3, D4, E1, E2 (B2 skipped). C1 / C2 photos are seeded on prod; `/АІ4852ОО` shows one.
- Open: only the PLAN.md "After deploy" boxes. The prod checks and the C3 seeds were done on 2027-01-01; the notes below predate that. Wrong photos deleted and extra-photo scan marks cleared the same day; left: check the `wiki-candidates` log after a few nights.
- Prod: the D3 chip, the D4 preview text, the wiki text fallback and C3 arrive with the next push to main; checks are the PLAN.md "After deploy" boxes.
- **When C3 reaches the VPS**, after the `deploy-api` and `deploy-ingest` runs of that push are green (commands in `docs/deploy.md`):
  1. "Generation chains and Wikipedia specs": count both tables, run `generations-seed`, then `wikispecs-seed`, purge `carsua.app/api/generations` and `carsua.app/api/wikispecs`, check a `МАЗ 437041` card.
  2. "Extra photos scanned before the bus aliases": `SELECT`, then `DELETE`. Nothing else to run: the nightly job rescans.
- No new cron job: aliases and family names are code, the live API fetches a missing photo or text on first view, and the C1 / C2 and C3 seeds are run by hand. Only the nightly `wiki-candidates` job touches extra photos (see C3).
- D3: the chip is hidden when the name repeats the brand, so ЕТАЛОН cards show none.
- Owner check still open: the two wrong wiki rows on prod (PLAN.md "After deploy" box).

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
      Done outside the mini-tasks: the VPS job `wiki-images-seed` (E2 uses it), so C1/C2 photos reach prod from the committed CSV.

- [x] **A4. Run it + pick the candidates** (~50k): run the report once. Write a short findings list (family names, bus/truck families with registry volume and no wiki photo) into `docs/upfitters-plan.md`'s sibling `docs/bus-families-plan.md`, with the evidence per row. Add the command to `docs/commands-reference.md` (dev-only research).

**A4 findings (2027-01-01):** full crawl (1075 product pages), 326 products match registry rows. Re-run: `pnpm report:ua-export --top 120` (cached, CSV in `scripts/.data/ua-export/report.csv`).

How to read it: "cars / photo" = current registrations matching the code / those with a `wiki_image` `ok` row. `none` = never looked up, `not_found` = looked up, nothing. Codes are folded to Latin look-alikes. Rows overlap (A08116 includes A08116Ш), so never sum them. "Article" = the exact title exists (checked 2027-01-01, content read only for БАЗ-А079, БАЗ-2215 and the Волошка); "-" = not checked.

Family names seen as site categories: **Эталон** (covers БАЗ А079 / А148 / А111 / 2215 and ЕТАЛОН А08x), **Атаман**, **Богдан**, **Рута Next**, **Youyi**. Confirmed by article intros: БАЗ-А079 «Еталон», БАЗ-2215 «Дельфін», БАЗ А08110 «Волошка».

Buses first (B candidates):

| Family, code                               | cars / photo                                              | registry spelling (top)                    | `wiki_image`              | article                                                           |
| ------------------------------------------ | --------------------------------------------------------- | ------------------------------------------ | ------------------------- | ----------------------------------------------------------------- |
| БАЗ А079.14                                | 4701 / 0                                                  | баз, а079.14                               | not_found 2477, none 2224 | uk БАЗ-А079, en BAZ A079, ru БАЗ А079                             |
| БАЗ А079.23 / .24 / .19 / .13 / .13Ш / .25 | 2825 / 1278, 1036 / 0, 955 / 0, 785 / 0, 629 / 0, 466 / 0 | баз, а079.NN (also "баз а079.19" as brand) | none, not_found           | same                                                              |
| БАЗ 2215                                   | 1964 / 1942                                               | баз 2215, 2215                             | mostly ok                 | uk/ru БАЗ-2215: **already covered**, no B1 rule needed for photos |
| ЕТАЛОН А08116 (Ш)                          | 1484 / 0                                                  | еталон, а08116ш-0000040                    | none                      | **none found** for А081 in uk/ru/en (titles and search)           |
| ЕТАЛОН А08128                              | 130 / 0                                                   | еталон, а08128-0000030                     | none                      | none found                                                        |
| БАЗ А148 / .2                              | 70 / 0                                                    | баз а148.2, а148.2                         | none                      | uk БАЗ-А148                                                       |
| Богдан A09202                              | 4002 / 0                                                  | богдан                                     | not_found 2142, none 1860 | uk/ru Богдан А092                                                 |
| Атаман D093S2 / A092H6 / A09216            | 2046 / 0, 1302 / 0, 231 / 0                               | атаман                                     | none                      | uk Ataman A092H6, en Ataman A092, ru Ataman А092 (D093: -)        |
| Рута 25 / 22 / 23 (site: Рута Next)        | 2999 / 112, 1199 / 491, 464 / 0                           | рута                                       | mostly none               | uk/ru Рута 25 (check it is the van)                               |

Trucks with volume and no photo:

| Family, code                            | cars / photo                                | `wiki_image`           | article                               |
| --------------------------------------- | ------------------------------------------- | ---------------------- | ------------------------------------- |
| Tata 613 (site: Тата)                   | 5646 / 0 ("tata lpt 613")                   | none                   | en Tata LPT 613, ru TATA LPT-613      |
| КамАЗ 65115 / 65117 / 5460              | 1586 / 0, 747 / 0, 395 / 0                  | none                   | ru КАМАЗ-65115 (rest: -)              |
| КрАЗ 65101 / 65053                      | 1142 / 0, 524 / 0 (already aliased to KrAZ) | not_found              | uk/ru КрАЗ-6510, uk КрАЗ-65053        |
| МАЗ 4370 (437041-262 etc.) / 5516, 5551 | 687 / 0 and smaller                         | none                   | uk/ru МАЗ-4370                        |
| Volvo FH / FM / FL                      | 37540 / 0, 6590 / 0, 1397 / 0               | none (a few not_found) | -                                     |
| Mercedes Actros / Atego / Axor          | 14271 / 1965, 14019 / 4600, 2754 / 229      | none, not_found        | -                                     |
| Renault 440 / 480 / 400                 | 7695 / 0, 5344 / 0, 1870 / 0                | none                   | - (bare power numbers, may overcount) |
| Ford 4142 / 3542                        | 898 / 0, 652 / 0                            | none                   | -                                     |

Notes for B and C:

- `т713*`: the site has no such product and uk has no БАЗ-Т713 article, so B1 skips it.
- B2: no А081 article. Do not alias А081 to another model without evidence; the nearest pages are БАЗ А08110 «Волошка», Еталон А084 «Тюльпан», Еталон А12210.
- Most truck rows are `none`, so they may only need a C-style pre-warm (`--all-kinds`), not a new alias.
- No registry volume expected (no rows over 20 under their own brand): excavator and loader makers (JCB, Doosan, Hitachi, Caterpillar, New Holland), БелАЗ, crane-builder categories (registered under the chassis brand).
- Report fix made here: a "МАЗ-103" title kept the brand inside the code (0 of 108 МАЗ pages matched); `тата`, `мудан` and `volat` got registry spellings in `FAMILY_BRANDS`.

### B. Wiki aliases (`packages/shared/src/wikiAliases.ts` `brandAlias`)

- [x] **B1. БАЗ rules** (~50k): `баз` + `а079*` (any suffix, model inside the brand too, look-alike `A`/`А`, `Ш`, `эталон` tail) -> `named('BAZ', 'A079', 'БАЗ-А079')`; `2215`/`22154` -> `БАЗ-2215`; `т713*` only if A4 found an article. Tests in `wikiAliases.test.ts` with the real spellings above. Then build `@carplates/shared`.
- **B2. ЕТАЛОН rules - skipped:** A4 found no А081 article in uk/ru/en, so there is no alias target. ЕТАЛОН А081 still gets its family name in D2.
- [x] **B3. Other families from A4** (~90k): one tested rule per family that has an article (e.g. Богдан А09x, Рута, ЛАЗ, МАЗ bus codes), with no guessing. Touch `aliasUnification.test.ts` only if a family key changes. Build.

**B3 result (2027-01-01):** rules for Богдан А091 / А092 / А093, Ataman A092 / A092H6 (incl. 09216) / A093, Рута 25 (the ГАЗель-chassis minibus) and МАЗ-4370 (`4370xx`). C2 brands: `богдан`, `ataman`, `рута`, `маз`.

- No rule: Ataman D-093S2 / S4 (no article found), other Рута models.
- Open: `МАЗ 437141` / `4371N2` have their own article (uk МАЗ-4371), not in the B3 candidates.

### C. Re-scrape photos and specs (local real DB: no TRUNCATE / bulk DELETE)

**Run notes for C1 / C2 (checked in `wiki-images.ts`, 2027-01-01):**

- `--aliased` picks every renamed model of the brand (a model only repeated in the brand does not count) whose stored row is not `ok` (`not_found` included, whatever `next_retry_at` says; `--min-cars` is ignored). So **do not pass `--refresh`**: it redoes the `ok` rows too and may replace good photos.
- `--brand X` also takes "X model" brands (`баз  а079.14`). `--all-kinds` is required: buses and trucks are not passenger cars.
- Wikipedia answered HTTP 429 to quick ad-hoc API calls during B3: keep `--rps 1` or lower, and check `scripts/.data/wiki-images/failed.json` afterwards (`--retry-failed`).

- [x] **C1. БАЗ photos** (~40k; ЕТАЛОН has no alias since B2 was skipped): count the brand's rows by status, then `pnpm ingest:wiki-images --aliased --all-kinds --brand баз --rps 1` (`--dry-run` first). Compare the counts with SQL, then `pnpm export:wiki-images:csv`.

**C1 result (2027-01-01):** all 84 aliased БАЗ models have an `ok` model row (before: 4 `ok`, 5 `not_found`); CSV re-exported. Most А079 rows share one lead photo (the en article's Фастів-Київ bus), some have a Commons А079.07 / .24 photo, new 2215 rows have `BAZ Delfin.jpg`. Each distinct new file was looked at.

- Fixed on the way: a model repeated in the brand (`баз  т713.22`) counted as an alias, so any Cyrillic article vouched for it (factory logo, a Богдан bus). `--aliased` now takes renames only (`searchName`).
- Fixed too: the response cache ignored the query, so pre-rule answers were reused (a route map for `а079.14 пе`). The cache file name now carries the query.
- Commons answers `cirrussearch-too-busy-error` often; it is stored as 400 and not retried in-run. Re-run the same command (`--rps 0.5`) until `0 failed`.

- [x] **C2. B3 families' photos** (~40k): the same steps, one brand at a time: `богдан` (also picks the VAZ-badged Богдан cars that have no photo), `ataman`, `рута`, `маз`. `рута 25` rows that are already `ok` are skipped.
  - Skipped `ok` rows may hold a wrong photo from an earlier run (same two bugs as in C1): look at the brand's `origin = 'lead'` images too, not only the new ones.
  - Look at each distinct new image file (group the new `ok` rows by `image_url`), not a random sample of rows.
  - No `-alias` cache files need deleting first: the cache name carries the query now.
    **C2 result (2027-01-01):** all four brands ingested to 0 failed, CSV re-exported, each distinct new image looked at.

- Fixed on the way: a Commons title of a maker's data plate won as the only hit (`богдан а-091`); `scoreCommonsTitle` now rejects name / data / VIN plates.
- Fixed too: an "engine size" cut (`5334 ац 7.8-5334`) counted as a new name, so a Cyrillic article vouched for it (civil defence emblem). `searchName` now returns `vouches`, false for a cut-down registry name.
- Two old `lead` rows from the pre-C1 bug (`рута 20` rue plant, `богдан df-30` logo) were deleted and redone locally (now `not_found`); prod needs the step in `docs/deploy.md` "Wrong wiki photos on prod".
- Ataman A092 rows mostly show Bogdan-badged A092 buses: Commons matching checks the model code, not the brand.

- [x] **C3. Extra photos + infobox specs** (~70k): `wiki-candidates` for these brands. Check that `ingest:generations` / `ingest:wikispecs` follow the alias (`scripts/src/generations.ts:121`). If they do, run them for these models and re-export their seed CSVs. If not, note the gap in the plan doc and do not force it.
  - `wiki-candidates` already follows the alias, but skips a model already scanned with the current `PAINT_ALGO` and has no rescan flag: models of these brands scanned before the alias rules (locally or on prod) keep their old result until their `registry.wiki_image_candidate_scan` rows are removed.

**C3 result (2027-01-01):**

- Both spec ingests follow the alias, and the card lookup resolves it. БАЗ А079 / 2215, Богдан A091 / A092 and Ataman A092 / D093 already had rows (also served by prod).
- Added with uk title pins: Рута 25 (2008-2023), МАЗ-4370 (1998-), Ataman A093 (2012-), Богдан A093 (2009-2012). The parser now reads the uk year fields («Випуск, роки», «виробництво») and open ends («з 2012», «даний час»). The matcher takes Богдан `093…` to A093. Seeds re-exported (1 217 generations, 1 207 spec rows; no old line changed).
- Seeds had no VPS loader: new manual jobs `generations-seed` / `wikispecs-seed`.
- Extra photos: nightly VPS job only. Local scan table holds no rows for these brands; the prod `SELECT` / `DELETE` is in `docs/deploy.md`. The local dry run (one model per brand) **did not get through**: Commons answered `cirrussearch-too-busy-error` to every search. A failed search is not marked scanned, so the nightly job retries it.
- Gaps: only МАЗ-4370 got specs (the spec parser does not read the uk bus card «Характеристики автобуса»), so the three other new rows show nothing on a card yet. Ataman `a-09306`-style codes do not reach the A093 row. A re-ingest of Богдан A092 would close its open end at 2015 (`--dry-run` only; row kept).

### D. Family names

**D1 notes (for D2):**

- Import `normalize` / `headOf` from `./registryCode.js` (not exported from the shared index; `LOOKALIKE` is private). Run `normalize` on both the row and the input: it leaves non-look-alike Cyrillic as is (`ЕТАЛОН` -> `ETAЛOH`).
- `headOf` needs a leading letter, so it returns `null` for `2215`: match the Дельфін row on the normalised text, not on the head. It stops at the dot (`А079.14` -> `A079`, `А08116Ш` -> `A08116`).
- Some registry rows keep the code in the brand (`баз а079.19`, `баз 2215`, `баз а148.2`), so read the brand rest when the model has no code, as `upfitterBase` does.

- [x] **D1. Shared normaliser** (~50k): move `normalize` / `headOf` / `LOOKALIKE` out of `upfitters.ts` into `packages/shared/src/registryCode.ts`. `upfitters.ts` imports them, its tests stay green, and nothing else changes.
- [x] **D2. `modelNicknames.ts`** (~60k): `as const` rows `{ brandTokens, codePrefix, name, evidence }` (БАЗ `А079` -> Еталон, ЕТАЛОН `А081` -> Еталон, БАЗ `2215` -> Дельфін, plus A4 rows); `modelNickname(brand, model): string | null`; export from the shared index; test with real registry spellings; build.
      **D2 notes (for D3):**

- `modelNickname(brand, model)` is exported from `@carplates/shared`; it takes the raw registry pair and returns «Еталон», «Дельфін», «Волошка» (БАЗ `А081.10`) or `null`.
- A ЕТАЛОН А081 card shows the chip «Еталон» next to the brand ЕТАЛОН: decide in D3 whether to hide a chip that repeats the brand.
- Left out for lack of evidence: other БАЗ А081, ЕТАЛОН А079 (`А-079.54`), and names seen only in catalogue product titles (Мальва, Ромашка, Соняшник, Троянда, Тюльпан).
- Evidence per row: `wiki` (article intro: БАЗ А079, 2215, А08110) or `catalogue` (ua-export category: БАЗ А111, А148, ЕТАЛОН А081). Open owner question: does "nothing from ua-export is stored or shown" (Context) rule out the `catalogue` rows? They stay unless the owner says to drop them.

- [x] **D3. `ModelNicknameChip`** (~70k): `apps/web/src/components/ModelNicknameChip.tsx` (the `UpfitterBaseChip` chip style, text `«Еталон»`, tooltip `nickname.hint`) + i18n ua/ru/en in the core pack (no em dash, check `packs.test.ts`). Mount it next to `UpfitterBaseChip` in `ResultCard.tsx:349` and `VinResult.tsx:147`; the raw registry text stays as is. Tests: `ModelNicknameChip.test.tsx` and a БАЗ case in `ResultCard.test.tsx`.
      **D3 notes (for D4, E1, E2):**

- `ModelNicknameChip` hides a name equal to the first brand word. The rule lives in the chip, not in `modelNickname`, so D4 must apply it too.
- On a VIN with a registry match both cards pass the registry brand/model; without one, `VinResult` passes the NHTSA Make/Model.
- Checked in D3: the chip, card and i18n web suites and the web type-check. Not checked: browser, full suites.

- [x] **D4. Plate page meta** (~50k): append the nickname to the `spa-text.ts` vehicle description (like `BASED_ON`) + `meta.test.ts`. Hide a name equal to the first brand word, as the chip does.
      **D4 notes:** the rule moved to `shownModelNickname` (shared), used by the chip and `preview.service.ts` (plate and VIN; not the "other sources" preview, which has no registry brand / model). The description quotes the name after the car; the title and og card image are unchanged.

### E. Verify and docs

- [x] **E1. Browser check** (~60k): `pnpm dev` -> `/АІ4852ОО` (Commons hero with CC credit, БАЗ-А079 wiki intro, «Еталон» chip), a ЕТАЛОН А08116Ш plate (no nickname chip: it would repeat the brand), a СКС plate (upfitter chip unchanged), and the VIN `Y7FA07914B0007822`. `pnpm lint`, `pnpm type-check`, the shared + web suites.
      **E1 notes (for E2):**

- Found and fixed: the БАЗ wiki intro never appeared. `WikiService.lookup` applied the alias table to article text only for BMW. It now searches the alias name when the registry spelling finds nothing, guarded by `titleMatchesAlias` (shared). This covers every aliased brand, not only buses; pages that already had text are unchanged.
- Passed on the dev server: `/АІ4852ОО` and the VIN (photo, CC credit, intro, chip), `ВІ5016АА` (ЕТАЛОН, no chip), `АІ1523ІХ` (СКС chip). The intro was checked in the English UI, and through the API in Ukrainian.
- Lint 0 errors; shared, web and API suites green. Type-check green except `apps/landing`, whose content sync fails locally with `fetch failed`.
- E2: document the fallback in `features-reference.md`. Purging `/api/wiki*` after deploy covers the text too.
- E2: the release entry covers both the family-name chip and the wiki text fix. Before marking family D done in PLAN.md, ask the owner whether D4 is wanted; C3 stays open.
- [x] **E2. Docs** (~60k): `docs-after-feature` skill. Update `features-reference.md` (alias bullet in "Export, wiki text…", a new nickname section), `plan-done.md`, the PLAN.md item + "After deploy" box (prod: after `deploy-ingest`, `run-ingest.sh wiki-images-seed` once, no re-fetch; then purge the Cloudflare cache for `/api/wiki*`; check `/АІ4852ОО`), the release entry, the About page if a source line changes (none expected) and the app version.

Total ≈ 1.0M tokens across 16 sessions. Biggest: B3 (~90k).

## Critical files

`packages/shared/src/wikiAliases.ts` (+test), `packages/shared/src/upfitters.ts`, new `packages/shared/src/registryCode.ts`, new `packages/shared/src/modelNicknames.ts` (+test), new `apps/web/src/components/ModelNicknameChip.tsx` (+test), `ResultCard.tsx`, `VinResult.tsx`, `apps/web/src/i18n/{ua,ru,en}.json`, new `scripts/src/ua-export-{fetch,parse,report}.ts` (+tests), `scripts/package.json`, root `package.json`, docs.

## Verification

- Shared and web unit tests (aliases, nicknames, chip, parser), `pnpm lint`, `pnpm typecheck`.
- `SELECT status, image_url FROM registry.wiki_image WHERE brand ILIKE 'баз%' AND model ILIKE 'а079%'` returns `ok` rows after C1.
- The browser check in E1.
