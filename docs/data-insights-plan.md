# Data insights plan (2026-12-13)

Four public insights built by joining tables we already store (no new source, no new licence question): owner holding time,
theft rate per model, VIN consistency flags, Ukrainian auction price by age. **No new route**: everything goes into existing pages.

## Status (2026-12-13)

Steps 0-4 built, ticked and verified (step 4 on 2026-12-14). `multi_plate` is keyed on the catalog make of aliased rows only (decided 2026-12-14, 26 VINs). Next: step 5 (auction prices), after a go-ahead.

## Rules (every step)

- **Key = catalog slug.** Raw (brand, model) goes through `registry.catalog_alias`. Wanted and auction rows go plate/VIN -> `registrations` brand/model -> alias first; parsed text only when there is no match.
- **Minimum sample.** Each metric has a `*_MIN_*` constant in `packages/shared` (like `MOT_MIN_BAND_TESTS`); below it the UI says "not enough data", never a number.
- **Wording.** "N of M registered cars ... in <source>, <date>". Never a verdict ("risky car", "fake VIN"). UI strings use "-", not an em dash.
- **Rule logic once, in TS.** When a rule lives in TS (owner start, import codes) either pass the list in as a parameter or apply it in the script, as `imports-stats.ts` does with `IMPORT_OPER_CODES`.
- Each rollup = its own migration (new table only, blue/green safe) + a script in `DERIVED_REFRESH_SCRIPTS` (`scripts/src/derived-refresh.ts`) + `STATS_CACHE`.
- Do not mix in CarAPIS listing prices (no aggregation, see PLAN.md carVertical item 5).

## Where each insight shows

| Insight        | `/cars/:make/:model` | `/stats`            | `/wanted`         | `/auctions`        | Result card (`ResultSummary`) |
| -------------- | -------------------- | ------------------- | ----------------- | ------------------ | ----------------------------- |
| Holding time   | block                | new "Ownership" tab |                   |                    | line next to owners count     |
| Theft rate     | line                 |                     | "per 10k" ranking |                    | chip if >= 2x average         |
| VIN flags      |                      | aggregate counts    |                   |                    | "Attention" chip              |
| Auction prices | block                |                     |                   | price-by-age panel |                               |

New API paths only, under existing controllers: `/api/stats/ownership`, `/api/wanted/stats` (extended), `/api/auctions/prices`.

## Refresh cadence (follows the input)

| Insight                 | Input changes                                       | Refresh                                                                                      |
| ----------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Holding time, VIN flags | registry (`plates` cron Tue/Fri, new data ~monthly) | `DERIVED_REFRESH_SCRIPTS`, run by every registry ingest                                      |
| Theft rate              | wanted (daily) + fleet (registry)                   | `DERIVED_REFRESH_SCRIPTS` + weekly cron job `theft-stats` (Sun, after `auction-proceedings`) |
| Auction prices          | SETAM / Prozorro (daily)                            | none: live query on small tables, `STATS_CACHE`                                              |

The weekly job follows the "New ingest job" checklist (`jobs.ts`, `run-ingest.sh`, `ingest.cron`, `/data-status` row). Every block shows a "data as of" date.

## Steps

- [x] **0.** This doc + a PLAN.md pointer.
- [x] **1. Shared:** export `isOwnerStart(action)` from `owners.ts` (`countOwners` reuses it; no regex export, the script applies it in TS), new `dataInsights.ts` with `*_MIN_*` constants (ownership 200 tenures, theft fleet 2000 + 5 cases, ratio 2, auction 5 lots), `ownershipAgeBand`, VIN year-char decoder (`vinYearCandidates`, `vinYearMismatch`; codes `ABCDEFGHJKLMNPRSTVWXY123456789`, cycles 1980/2010, 17-char VIN only; hand-check test VINs, the 10th char is index 9), WMI maker -> catalog make map; tests; rebuild shared.
  - As built (use these names): `isOwnerStart`, `OwnerAction` (owners.ts); `OWNERSHIP_MIN_TENURES`, `THEFT_MIN_FLEET`, `THEFT_MIN_CASES`, `THEFT_CHIP_RATIO`, `AUCTION_MIN_LOTS`, `hasEnoughData`, `OWNERSHIP_AGE_BANDS`, `ownershipAgeBand`, `vinYearCandidates`, `vinYearIsReliable`, `vinYearMismatch` (already false for WMIs not starting 1-5), `wmiCatalogMake`, `wmiMakeMismatch` (dataInsights.ts). The WMI map holds ~80 non-rebadged WMIs (Renault/PSA/Fiat/Opel, `JN1`, `Y6D`, joint ventures left out), keyed to `brandSlug` slugs.
- [x] **2. Ownership:** migration 0114 `stats_ownership` + `ownership-stats.ts` -> `GET /api/stats/ownership` -> model-page block, `/stats` "Ownership" tab, result-card line.
  - Vehicle set = `PlateService.vehicleActions` (VIN rows + VIN-less rows of the plates it wore, same brand/model). Stream owner-start rows (SQL prefilter on registrations ordered by VIN, d_reg), apply `isOwnerStart` in TS. Tenure = gap between two owner starts; the open tenure is censored and left out.
  - Per slug x age band at purchase (0-3, 4-7, 8-12, 13+): `tenures`, `median_days`, `p25`, `p75`, `flip_1y`, `avg_owners`.
  - As built: table `stats_ownership` (+ `all` band and an empty-slug row for all models, `as_of`); cells under `OWNERSHIP_MIN_TENURES / 4` are not stored, the UI gate stays 200. Pure part `scripts/src/ownership-fold.ts` (same-day starts count once, ages from `make_year`); the script pages by VIN (`ix_reg_vin`) and runs after `catalog-build.ts` in `DERIVED_REFRESH_SCRIPTS`. `GET /api/stats/ownership[?make=&model=]` (`ownership.ts` contract, `foldOwnership`, `STATS_CACHE`); web: `components/ownership/` (`OwnershipBlock` in a `LazySection`, `OwnershipLine` on the result card under the owners count, `OwnershipTable`), `routes/stats/OwnershipStatsPanel` (`ownership` tab), keys `ownership.*` in core. Left for step 6: Cloudflare rule check for the query string, public doc, MCP tool. Spot-check 3 models against raw SQL after the first full rebuild.
- [x] **3. Theft:** migration 0115 `stats_theft` + `theft-stats.ts` (derived list + weekly job + `/data-status` row) -> `/api/wanted/stats` `byModel` / `byRegionModel` -> `/wanted` ranking, model-page line, summary chip.
  - As built: table `stats_theft` (make_slug, model_slug, region, cases, wanted, fleet, as_of; empty slugs = all models, empty region = all regions; no year dimension). `theft-stats.ts` + pure `theft-fold.ts`: a wanted record resolves plate -> `current_registration`, else VIN / `vin_alt` -> `registrations`, else its own brand + model, always through `catalog_alias` (51 028 of 101 934 resolve; the rest are trailers, old and non-catalog vehicles). Fleet = `current_registration` through the alias, region by plate prefix (spot-checked: Camry fleet 144 477 matches raw SQL). In `DERIVED_REFRESH_SCRIPTS` and weekly job `theft-stats` (Sun 02:50). Shared `theft.ts` (`theftHasEnoughData`, `theftRatio`, `theftChipApplies`). `GET /api/wanted/stats` gets `theft` (`byModel`, `byRegionModel`, gated, top 40); new `GET /api/wanted/theft?make=&model=` for the model page and chip. Web: `components/theft/` (`TheftBlock`, `TheftChip`), `routes/wanted/WantedTheftRanking`, keys `theft.*` (core). Left for step 6: cache check, public doc, MCP tool.
  - Numerator (original idea) `wanted_vehicles` per slug x `seized_at` year x region; denominator `catalog_model.n` / `stats_region_brand`. UI caveat: stolen cars are often de-registered, so the rate against the current fleet runs high.
- [x] **4. VIN flags:** migration 0116 `vin_flags` + `vin-flags.ts` -> `vinFlags` on plate/VIN responses (own contract file, `.nullable().optional()`) -> "Attention" chip, `/stats` totals. No list endpoint, no MCP tool.
  - As built: migration 0116 (`vin_flags` per flagged VIN + `stats_vin_flags` totals, applied locally), `scripts/src/vin-flags.ts` + pure `vin-flags-fold.ts` (last in `DERIVED_REFRESH_SCRIPTS`, `db:refresh-vin-flags`; multi_plate via SQL grouping on real 17-char VINs, wmi_brand / year_char via the shared helpers on candidate rows only), shared `vinFlags.ts` (`VIN_FLAGS`, `vinFlagsFieldSchema`, `vinFlagsStatsResponseSchema`), `MAKE_FAMILIES` in `dataInsights.ts` (sister brands under one WMI are not a mismatch), api `plate/vin-flags.ts` (`lookupVinFlags`, `knownFlags`) with `vinFlags` on plate + VIN responses and `GET /api/stats/vin-flags`, web `components/vin-flags/VinFlagsChip` (result card + `VinResult`), `routes/stats/VinFlagsStatsPanel` (origin tab), keys `vinFlags.*` ua/ru/en. The web reads `vinFlags` from the raw body in `lib/api.ts` (`lookupPlate`, `decodeVin`), `schemas.ts` untouched. Left to do: see the checklist below.
  - **Step 4 verified (2026-12-14):** refresh finished, totals multi_plate 26 of 7.9M, wmi_brand 51 of 3.78M, year_char 496 of 740k. Spot-checks against raw SQL: wmi_brand pairs are real (LVV Chery WMI on a VW Golf, WDB Mercedes WMI on a BMW, placeholder VIN JTN12345678901234, SAL Land Rover WMI on a Rover 200), no sister brands left to add to `MAKE_FAMILIES`. year_char: `vinYearIsReliable` now needs a letter as 2nd character (a numeric chassis number such as 13020600430337377 is not a NA VIN; this removed 255 false flags), the candidate query uses the same rule. multi_plate decision (2026-12-14): keyed on catalog make of aliased rows only (JOIN `catalog_alias`, `count(DISTINCT make_slug) >= 2`), refreshed to 26 VINs; spot-checks are real make differences (RAM vs DODGE RAM, JEEP vs CHRYSLER JEEP, ACURA vs HONDA ACURA). Rejected: 3 104 keyed on catalog model, 897 keyed on make with raw brand fallback (spelling variants KOEGEL/KOGEL left). Tests added: `stats-vin-flags.test.ts`, `lookupVinFlags` in `vin-flags.test.ts`, `VinFlagsChip.test.tsx`. Wiring (Cloudflare rule for `/api/stats/vin-flags`, public doc, offline-cache: the totals are online-only like ownership) stays for step 6.
  - `multi_plate`: same VIN on >= 2 plates with a different catalog make. `wmi_brand`: WMI maker != registered make (skip rebadged WMIs). `year_char`: 10th VIN char off `make_year` by > 1, only WMIs starting 1-5.
- [ ] **5. Auction prices:** live query in `auctions-stats.service.ts` + `GET /api/auctions/prices` -> `/auctions` panel, model-page block (UAH, "forced sales, condition unknown, usually below market"); calibration note against the C4 estimate in `DATASETS_PLAN.md`.
- [ ] **6. Wiring:** cache headers + Cloudflare rule, public API doc + MCP tools (steps 2, 3, 5), i18n ua/ru/en, `LazySection` ids.
- [ ] **7. Docs + release:** `features-reference.md`, `plan-done.md`, PLAN.md, release entry + version, About; after deploy: `db:refresh-derived` on the VPS and spot-check 3 models against raw SQL.

Each step ships on its own, tests green before the next.
