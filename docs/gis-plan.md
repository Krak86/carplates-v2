# GIS plan: PostGIS + raion fleet map

## Status (2027-01-02): stages 0, 1 and 2 built, not deployed

- [x] Stage 0 - KOATUU to raion crosswalk (gate passed, results below)
- [x] Stage 1 - PostGIS in the Postgres image (built and verified locally, not deployed)
- [x] Stage 2 - raion rollup, API, `/stats` map (built and verified locally, not deployed)
- [ ] Stage 3 - road geometry, QGIS (separate approval)

## Facts already checked (local real registry, 2027-01-01)

- `registrations.reg_addr_koatuu` is a 10-digit code on almost every row 2013-2025 (2020: 77%), 122,477 of 1,341,954 rows in 2026. No KATOTTG codes.
- `current_registration`: 16,723,888 rows, 15,626,439 with a valid code, 28,592 codes, median 72 vehicles per code; 4,804 codes have < 10 vehicles (20,322 vehicles).
- 2026 rows name only the service centre (`ТСЦ 5141`, about 140 centres).
- Coordinates: `dtp_hazard_section` 792 of 834, `prozorro_auctions` 4,604 of 14,407.
- Shapes in `apps/web/public/ukraine-alarm-*.geojson`: 27 oblasts, 139 raions, 1,769 hromadas; props `o` (oblast), `n` (name), no codes; rings reversed for d3.
- PGDG trixie has `postgresql-18-postgis-3` 3.7.1+dfsg-1.pgdg13+1 (amd64). The image was 673 MB before Stage 1 (sizes after: "Stage 1 results").
- Codes dataset: https://zenodo.org/records/18863103 (`koatuu.csv` 19.8 MB, `katottg.csv` 11.4 MB, CC BY 4.0). Both have `code,name,level,region,full_address,parent_code,district,council,category,category_name,settlement`; UTF-8 with BOM.

## Context

You asked whether GIS / open geodata can be joined to our data. QGIS is skipped for now. PostGIS does fit: our Postgres image is already custom-built (pgvector), and PostGIS 3.7.1 is packaged for the same Postgres 18 / Debian base.

The registry holds data the site barely uses. `reg_addr_koatuu` is a 10-digit settlement code on 15.6M of 16.7M current registrations (28,592 codes), and only its first 2 digits are shown.

**Outcome:** a raion level on the `/stats` map (fleet, top models, fuel), with road hazards and Prozorro auctions counted per raion by a PostGIS join.

**What PostGIS does here:** the point-in-polygon joins (792 hazard sections, 4,604 auctions have coordinates), and later the road geometry. The fleet numbers come from a code lookup and do not need it. The API reads plain rollup tables, so pages keep working if PostGIS has a problem.

## Limits to show on the page

- 2026 files dropped the settlement code (9% of 2026 rows have one): label the layer "registration address, data to end of 2025".
- It is the registered address, not where the car is.
- Publish raion totals only, never settlements (4,804 codes have < 10 vehicles). Hide model / fuel cells under 10.
- Crimea / Sevastopol and occupied raions: old or missing data, drawn "no data" where empty.

## Stage 0 - gate: can old codes become new raions? (no site change)

Source: Zenodo 18863103 (CC BY 4.0, unofficial). It has KOATUU and KATOTTG lists but **no crosswalk**, so we build one. New `scripts/src/koatuu-raion.ts` (pure part in `koatuu-raion-match.ts` + tests):

1. Match by oblast + settlement name when the name is unique in the oblast.
2. For repeated names, use the new raion that most unique matches of the same old raion went to, if it is one of the candidates.
3. City districts go to their parent city. Anything else is **unresolved**, never guessed.

Output: seed CSV `koatuu, oblast, raion, method`, keyed to the `o` / `n` names in `apps/web/public/ukraine-alarm-raions.geojson`.

**Go / no-go:** at least 95% of vehicles resolved, and a hand check of 50 random codes (weighted to method 2) against the official codifier. If it fails, stop and report; stages 1 and 3 still stand.

### Stage 0 results (2027-01-02, local real registry)

- `pnpm --filter @carplates/scripts build:koatuu-raion` writes `scripts/seed-data/koatuu-raion.csv.gz` (35,926 codes; 35,252 at first).
- Resolved: **99.35%** of the 15,626,439 vehicles with a code (15,524,295; 92.83% of all 16,723,888). At first 96.98%. Lowest oblasts: Крим 95.68% (was 95.50%), Луганська 97.81% (84.31%), Одеська 98.55% (96.70%). Житомирська 93.36% -> 99.28%, Дніпропетровська 93.72% -> 99.24%.
- Unresolved vehicles: no name match 425,240 -> 82,977, ambiguous 37,315 -> 9,889, not a settlement 9,273 (same).
- All raion names match the codifier (136), including the 9 the dataset lacks.
- 50-code check of the first version (34 `old-raion`, 10 `name`, 6 `city-district`) against the official codifier of 07.07.2026: 49 agreed, 1 wrong (5122784004, fixed since). The codifier has no KOATUU codes, so it is a check by name and neighbouring villages.
- Stage 2 still has to wire the seed CSV loader and credit the source (CC BY 4.0).

### After stage 0: three changes (2027-01-02)

1. **Village council** (method `village-council`, 648,195 vehicles). Settlements sharing the code's first 8 digits decide a repeated name before the old-raion majority. They also override a `name` match (a renamed village on a namesake), but only when at least two agree, none disagrees and the settlement is not a city: a single neighbour would have moved Волноваха (6,460 vehicles) wrongly.
2. **Source categories.** The Zenodo list marks 475 villages as city districts (`Р`), and the matcher dropped them. Keeping them resolved places such as Великі Лучки and exposed false `name` matches.
3. **Hand list** (`koatuu-raion-hand-list.ts`, 30 codes, 279,376 vehicles): the renamed cities and the rest of the "largest unresolved" list. 27 carry the same KATOTTG code in an earlier codifier edition, 3 (Звягель, Володимир, Кам'янка) the same hromada. Not every entry is a rename: some were wrong categories or spellings in Zenodo.

- **Codes that changed raion: 202 (15,308 vehicles)**, 2 of them now unresolved (Авдіївка 7424980501, Ясногородка 3222789201: the earlier match was a namesake). Full list: `scripts/.data/koatuu-raion/changed-raion.tsv` (gitignored).
- Codifier check of all 202: 156 have the name, and 18 the old name, in the council neighbours' hromada. 26 are not confirmed that way: 17 have the name elsewhere in the new raion (the largest, Костянтинівка 2323081201, 3,316 vehicles), 9 do not have it in the raion, plus the 2 unresolved.
- 5122784004 is now Березівський (Курісівська hromada) and 0521255400 Гайсинський (Дашівська hromada), both as in the codifier.
- Known limits: one agreeing neighbour still decides a repeated name, and the codifier does not confirm all of those. Of 545 codes left unmatched before the hand list, 298 had exactly one name match in the earlier edition, so a codifier join could replace more hand entries.

Check inputs (gitignored, `scripts/.data/koatuu-raion/`): `official/kodifikator.xlsx` (ministry codifier 07.07.2026, `mindev.gov.ua`; columns: 4 code levels, extra, category O/P/H/M/C/X/B/K, name; apostrophes are `’`, normalize with `nameKey`), `official/kodifikator-earlier.xlsx` (same site, `uploaded-files/kodifikator.xlsx`: names before the 19.09.2024 renamings, although its header is dated 12.01.2021; older category letter `T`), `rows.json` / `rows-earlier.json` (both parsed), `wikidata/raions.csv` (P1077 = KOATUU; query per oblast prefix, one query times out), `codes.csv` (registry code counts). The comparison scripts were temporary and are not in the repo.

## Stage 1 - PostGIS in the image

- `infra/postgres/Dockerfile`: add `postgresql-18-postgis-3=3.7.1+dfsg-1.pgdg13+1` and the matching `-scripts` package, both pinned; update the header comment.
- `infra/docker-compose.prod.yml`: new image tag `18.7-pgvector0.8.7-postgis3.7.1`.
- `infra/vps/deploy-api.sh`: add `wait_healthy postgres` before "migrating". The new tag recreates Postgres, and today nothing waits for it. Fail the deploy if it is not healthy.
- New migration `0127_postgis.sql`: `CREATE EXTENSION IF NOT EXISTS postgis`, schema `geo`, table `geo.raion` (oblast, name, `geometry(MultiPolygon, 4326)`, GiST index).
- CI, a11y, ZAP and the .NET / Java tests build from the same Dockerfile, so they pick it up. Update the "Postgres + pgvector" wording in `docs/local-setup.md`.
- Follow the skills `new-technology`, `vps-deploy-change`, `docker-build-strategies`.

**Risks:** a short Postgres restart on that deploy (brief errors; announce or do it at night). PostGIS pulls in GDAL and other libraries, so the image grows; measure it. After the migration, **do not roll back to the old image**: geo tables and `pg_dump` would fail without the library. Take a backup first.

### Stage 1 results (2027-01-02, local; not deployed)

- Image: 673 MB -> 1.01 GB in `docker images` (compressed 169 -> 252 MB, files in the container 472 -> 711 MiB).
- Real local DB: `0127_postgis` applied; `postgis` 3.7.1, `vector` 0.8.7, `pg_trgm` 1.6; 24,721,694 registration rows as before. `geo.raion` is **empty** (loader = Stage 2).
- Scratch DB: all migrations from empty; the 139 GeoJSON raions loaded valid with `ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(g), 4326)), 3))`; Lviv, Odesa, Kharkiv in the right raion; dump and restore matched.
- Not run: API integration, .NET and Java tests on the new image. Prod checks: boxes in `PLAN.md`.
- Added to the plan: `pull_policy: build` on the dev Postgres (else `db:up` / `setup:*` keep the old image), `stop_grace_period: 2m` on prod, a restore note in `docs/deploy.md`.

## Stage 2 - raion rollup, API and map

Starting point (2027-01-02):

- The crosswalk is committed as `scripts/seed-data/koatuu-raion.csv.gz`: `koatuu, oblast, raion, method`, one row per resolved code; `method` is `name`, `village-council`, `old-raion`, `city`, `city-district` or `hand-list`. Unresolved codes are absent, so count them as "no raion", never guess.
- Loading it needs only that CSV. `build:koatuu-raion` is a manual rebuild (it needs the gitignored downloads), not part of any seed chain.
- `geo.raion` (migration `0127_postgis`) exists and is empty; the load expression that gave 139 valid shapes is in "Stage 1 results".
- Migration numbers: take the next free one.

- Migration: `registry.koatuu_raion` (crosswalk) and `registry.stats_raion` (facet, oblast, raion, value, n; facets `fleet`, `model`, `fuel`, `hazard`, `auction`) + Drizzle entries in `packages/db/src/schema.ts`.
- Loaders: `geo.raion` from the existing raion GeoJSON (`ST_GeomFromGeoJSON` + `ST_MakeValid`) and the crosswalk CSV. Wire both into the seed chain, `seed-if-empty`, and `local/sources.ts`.
- `scripts/src/raion-stats.ts`, modelled on `region-facet-stats.ts`: reuse `foldFacet` and `registryFuelClass`. Hazards and auctions use `ST_Contains`; points outside every raion are logged, not forced. Add to `DERIVED_REFRESH_SCRIPTS`, `jobs.ts` and `run-ingest.sh`.
- API: `GET /api/stats/raions?oblast=` next to `region-facets` in `stats.controller.ts` / `stats.service.ts`, schema in `packages/shared/src/raionStats.ts` (skill `nestjs-new-endpoint`: throttle, edge cache, public API doc).
- Web: an "Oblasts / Raions" switch above the map in `StatsRoute.tsx`, kept in the URL. New lazy `RaionMap.tsx` reuses `alarmGeographyQuery('raions')`, `choroplethColor`, `useRovingRegions` and `DataTableDisclosure`. `StatsMap` stays as is. Clicking a raion shows its models, fuel, hazards and auctions.
- `scripts/src/seed.ts`: use real codes from the crosswalk; it makes random ones today, so the demo map would be empty.
- Texts in ua / ru / en; About credits for the codes dataset; `/data-status` row; skill `docs-after-feature`.

### Stage 2 results (2027-01-02, local real registry; not deployed)

- `pnpm db:refresh-raion-stats`: about 33 s; 1,720 rows.
- Passenger cars: 12,361,717 in a raion + 76,824 unresolved + 932,649 without a code = 13,371,190, the same filter counted directly. 138 of 139 raions have cars (not the Chornobyl zone).
- All 792 hazard sections of 2025 and all 4,489 car lots with coordinates fall inside a raion.
- Lviv, Odesa, Kharkiv and Kyiv land in the right raion; 139 valid shapes.
- Added to the plan: the ingest image now carries the raion GeoJSON and the crosswalk CSV; `seed-if-empty` builds the rollup once; `raion-stats` is also a manual job. Hazard and auction counts change only when the rollup is rebuilt (after a registry load, or that job).
- Real-browser check (2027-01-02, desktop and phone, light and dark): map, hover, click, list, zoom, Oblasts/Raions URL, About and `/data-status` rows; no console errors. It found the map cut off by the 70vh frame at zoom 1 on desktop, fixed in `RaionMap.tsx` (`maxHeight` at zoom 1).
- Not checked: `apps/landing` type-check stopped on `fetch failed` (Stage 2 does not touch it); shared and web tests and every other type-check passed.

## Stage 3 - later, separate approval

- **Real road lines:** load OSM state roads (Geofabrik extract, ODbL: attribution + share-alike) into `geo.road`, then cut each hazard section along the road (`ST_LineLocatePoint`, `ST_LineSubstring`) so `HazardMap` stops drawing straight lines.
- **QGIS:** nothing to prepare. It can open `geo.*` in the local Postgres directly.
- "Near me" stays in the browser: moving it to PostGIS would send visitor locations to our server.

## Verification

- Stage 0: unit tests for unique / repeated / city-district / unresolved names; coverage report by vehicles and by oblast.
- Stage 1: `pnpm db:up`, migrate, `SELECT postgis_full_version()`; `vector` and `pg_trgm` still work; 139 valid raions; dump and restore into a scratch database; `pnpm lint:sh`.
- Stage 2: raion fleet sum + unresolved + no-code = total of the same `current_registration` filter; spot-check known points (Lviv, Odesa, Kharkiv) for the right raion; API, web and a11y tests; real-browser check on desktop and phone, in both themes.
- After deploy (boxes in `PLAN.md`): Postgres healthy, extension present, `/api/stats/raions` filled, a backup completes.

No `TRUNCATE` or bulk delete touches `registry.registrations`. Each stage is its own commit, and you commit and push.
