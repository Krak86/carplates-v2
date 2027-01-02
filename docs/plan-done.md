# carplates-v2 — completed work archive

Archived from `PLAN.md` (2026-10-01, extended 2026-10-05 with plate recognition, ALPR step 1, background layers,
the car reviews/videos/3D/360°/press family, fuel-economy design notes, the Wikimedia photo cache, the YouTube-fallback design and auto-news RSS): the finished write-ups, moved verbatim. Section headings are unchanged, so references like
"PLAN.md's Phase 1.5 'Registry statistics' entry" resolve here. Active and
planned work stays in `PLAN.md`. When an item finishes, move its write-up here
and leave a one-line ✅ entry in the PLAN.md backlog.

## GIS stage 2: raion level on the /stats map (2027-01-02)

`/stats?tab=registry&view=map&level=raions`: passenger cars per raion of the registration address (data to the end of 2025), and on a click the raion's top models, fuel, 2025 hazard sections and Prozorro.Sale car lots. `GET /api/stats/raions?oblast=`, migration 0128. Plan and numbers: docs/gis-plan.md; conventions: features-reference "Raion map".

## Atom feed, steps 1-3 (2027-01-01)

- `/feed.xml` (`?lang=`): release days with `new` items and the `/read` guides, newest 50. No migration or ingest. Conventions: features-reference "Sitemap, robots and rate limits".
- Guide publish dates and leads moved from the web to `packages/shared/src/guides.ts`.
- `/releases#<date>` now opens that month and scrolls to the day. `atom_feed` left the `/features` list.
- Not built: monthly stats post (step 4), auction lots and data-freshness items (step 5).

## NHTSA recalls and complaints offline (2026-12-31)

Why: on 2026-12-16 api.nhtsa.gov answered in 5-30 s or 502/504, the 10 s timeout turned that into 502, the web blocks hid, and the in-memory cache was lost on each restart.

- Recalls and complaints: three tables (migration 0125) loaded weekly by job `nhtsa-odi`; safety ratings: persistent Postgres cache. Conventions: features-reference "NHTSA recalls + complaints".
- Checked against the live API (Camry 2018, Mazda3 2014, Model 3 2019): the same campaign lists; complaint, crash, fire, injury and death counts equal except one extra complaint for Model 3.
- Local load: 26,339 campaigns, 161,520 vehicle links, 31,912 complaint vehicles, about 108 MB of tables, about 90 s, 1.1 GB peak with a 900 MB heap (the file is folded in four passes by model year).
- Terms: US government work; NHTSA's site refused automated reading, so this rests on search results of its Terms of Use page. The logo is restricted and not used in new places. Investigations (`FLAT_INV.zip`) were not loaded: no feature reads them.

## Admin server tab: chart read-out, request path chips, bar captions (2026-12-31)

Both charts show time and value under the pointer (also arrow keys). The request path lists every service as its own chip, coloured by group; a chip opens and scrolls to the container row. Tile and container progress bars are captioned.

Note: Phase 1.5 still contains a couple of "open" notes written when the
items were current (crash-test ratings beyond NHTSA, VinResult history
rename); the live status of those is in the PLAN.md backlog.

## Phase 1 — local dev stack ✅ DONE

Plate + VIN search running end-to-end on one machine.

- `packages/shared`: `normalizePlate` / `denormalizePlate` / `isVin` /
  `classifyQuery` (ported from the v1 homoglyph logic), `REGIONS` + `regionName`,
  Zod schemas. 13 tests.
- `packages/db`: Drizzle schema in a `registry` PG schema — `registrations`
  (one row per registration action, dedupe unique index with `NULLS NOT
DISTINCT`), materialized `current_registration` (`DISTINCT ON (plate)`),
  `ingested_resources`. Forward-only SQL migrator (`migrations/*.sql`) — the
  matview DDL can't be expressed in drizzle-kit.
- `apps/api` (NestJS 11 + Fastify):
  - `GET /api/plate/:plate` — normalize → `current_registration` → DTO + `historyCount`; typed 404
  - `GET /api/plate/:plate/history` — every action, newest first
  - `GET /api/vin/:vin` — proxy NHTSA vPIC, bounded in-memory cache
  - `GET /api/docs` — Swagger (nestjs-zod), env-gated
  - SPA host + per-plate / per-VIN `<meta>` injection into `index.html` (active when `WEB_DIST_DIR` is set)
- `apps/web` (Vite 8): search field, plate result card (summary + expandable
  detail), VIN table, drawer sidebar (Search / About / Language). Routes `/`,
  `/:query`, `/about`. `React.lazy` for About + Sidebar. Telemetry wired but
  dynamic-imported and inert unless enabled.
- `scripts`:
  - `seed.ts` — ~1000 deterministic synthetic rows (incl. `ВЕ7116АА`,
    `АА1234ВС`, and `КА0001АА` with 3 registration actions)
  - `ingest.ts` — CKAN `package_show` → per-resource ZIP, processed
    **chronologically by year** (tiebroken by `created` for same-year
    duplicates like 2022's three republishes) → stream-parse (UTF-8 by
    default, `;`-delimited, **header-name-driven column mapping** — see
    "2026 plate removal" below) → batched insert/upsert → refresh view →
    record in `ingested_resources`. Flags: `--year`, `--limit`, `--file`
    (accepts a raw `.csv` or a `.zip`, downloaded or local), `--after
<YYYY-MM-DD>` (skip rows before this `d_reg` — e.g. rows already covered
    by an archived snapshot), `--dry-run`, `--encoding <utf8|win1251>`,
    `--archive <dir>`, `--backfill-plates`. The already-ingested check
    compares `last_modified` as a timestamp, not text — Postgres and CKAN
    serialize it differently, so a naive string compare never matches.
  - `ingest-full.ts` (`pnpm ingest:full`) — one command for the full real
    dataset: `ingest.ts` (all years) → downloads and ingests the archived
    pre-redaction 2026 snapshot (see below; best-effort, warns and continues
    if unreachable) → `ingest.ts --backfill-plates`.
  - `transform.ts` — `buildLayout` resolves a file's header row to a column
    layout by name (throws if none match, case-insensitive); `mapRecord` uses
    that layout, so field order — or case — never has to match across years.
  - `backfill.ts` — `backfillPlates()`: reconstructs `plate` for rows the
    registry published without one, via an exact `(vin, d_reg, oper_code)`
    match first, a VIN-latest-plate fallback second (flagged `plate_inferred`),
    then dedupes rows the two ingested sources now both cover. Runs inside one
    transaction that drops/recreates the dedupe indexes — holds an exclusive
    lock on `registrations` for its full multi-minute duration; nothing else
    can query that table until it commits.
- `infra/docker-compose.yml` — local Postgres only. Note: `postgres:18+` mounts
  the volume at `/var/lib/postgresql` (not `/data`).

**Not in Phase 1:** CI, GitHub repo, VPS, deploy, OG images. (A real full local
ingest — all 13 years + 2026 recovery, ~25M rows, ~20 GB — was run and verified
during Phase 1 to prove the pipeline; it's a one-machine dev-DB exercise, not
the Phase 4 monthly-cron-on-a-VPS story.)

### 2026 plate removal (ГСЦ МВС order №67/ОД, 2026-06-29)

The source layout has changed almost every year, and the header row is the
only reliable way to tell one from another — verified against the real
resources, not just the samples:

| Years     | Columns | Plate column | VIN | oper_code                                         | Date format  | Encoding |
| --------- | ------- | ------------ | --- | ------------------------------------------------- | ------------ | -------- |
| 2013-2019 | 19      | `N_REG_NEW`  | no  | separate column (redundant prefix in `oper_name`) | `YYYY-MM-DD` | UTF-8    |
| 2020      | 19      | `N_REG_NEW`  | no  | separate column                                   | `YYYY-MM-DD` | UTF-8    |
| 2021-2022 | 20      | `N_REG_NEW`  | yes | separate column                                   | `DD.MM.YYYY` | UTF-8    |
| 2023-2025 | 20      | `N_REG_NEW`  | yes | separate column                                   | `DD.MM.YY`   | UTF-8    |
| 2026      | 17      | **none**     | yes | fused: `CD.OPER_CODE\|\|'-'\|\|CD.OPERAS`         | `DD.MM.YY`   | UTF-8    |

The 2026-09-01 republish of the year-to-date resource dropped `N_REG_NEW`
(and `REG_ADDR_KOATUU`, `DEP_CODE`), reordered `KIND;BODY;PURPOSE` to
`KIND;PURPOSE;BODY`, and added `POWER_KWT` (engine power in kW — the only
engine figure a pure EV has, since its `CAPACITY` is empty). Reason: **ГСЦ МВС
order №67/ОД (2026-06-29)** stopped publishing the plate number; a business
coalition (OTP Bank, PrivatBank, RIA, RST.UA) has asked the ministry to
rescind it, so this may reverse. Because the change was retroactive — the
whole year-to-date file was rewritten, not just new rows — plates are gone
from the live resource for the entire 2026 year-to-date, not just rows added
after the order.

**Recovery source.** `data.gov.ua` replaces a resource's file in place, so the
plated version is gone from the documented CKAN API (`package_show`) — but the
resource's revision history is still browsable on its dataset page (not part
of the CKAN API, undocumented, and it has 502'd during portal maintenance at
least once), and each entry there links to that exact revision's file. Reading
that history: the last revision that still has `N_REG_NEW` populated is dated
**May 1, 2026** (internal filename `reestrtz01.05.2026.csv`); the very next
recorded revision, **June 23, 2026**, is already in the redacted 17-column
layout — so the actual cutover on `data.gov.ua`'s side happened sometime in
that window, ahead of the order's own 2026-06-29 effective date. `pnpm
ingest:full` downloads that May 1 revision directly
(`ingest-full.ts`'s `ARCHIVE_2026_URL`) rather than shipping the file in the
repo — nothing to keep in sync, but it means that one URL is the sole recovery
path; if `data.gov.ua` ever prunes that revision for real (not just
maintenance), this becomes unrecoverable everywhere the file wasn't manually
archived. `ingest-full.ts` treats the download as best-effort: a failure
(down, 502, network) logs a warning and the run continues without 2026 plate
recovery rather than aborting.

Design: `plate` is nullable (`CHECK (plate IS NOT NULL OR vin IS NOT NULL)`
instead of a second table, so a rollback of the order just needs a re-ingest +
re-run of `--backfill-plates`, not a migration). Measured recovery on the full
13-year history (2026-09-21 run), joining the May 1 archive against the live
redacted resource on `(vin, d_reg, oper_code)`: of 1,335,868 rows the live
resource published without a plate, **41.9% (560,369)** get an authoritative
plate back from the archive; a further **27.8% (371,269)** link by VIN to a
plate seen anywhere else in the 13-year history (flagged `plate_inferred`,
since the vehicle may have been re-plated since) — **69.8% total recovery**,
404,230 rows remain plateless. `--archive <dir>` still exists for archiving
_live_ CKAN downloads during a regular `ingest.ts` run (see the backup policy
note in Phase 4) — it's just not how the 2026 recovery file itself is kept,
per the above.

## Phase 1.5 — client-side & reporting additions (no accounts needed)

Doable now, independent of Phases 2-5; each is additive and doesn't block the others.

- **Local search history (IndexedDB) ✅ DONE (2026-09-22)** — client-side only
  (`apps/web/src/lib/history-db.ts`, on top of the tiny `idb.ts` wrapper), no
  API/DB changes. Stores kind/value/label/timestamp per lookup (upserted on
  revisit); `HistoryRoute` groups entries by calendar month (`routes/history/helpers.ts`)
  into collapsible sections, each with per-record delete; a header "clear all"
  clears the whole store. Upgrades the Phase 5 "cheaper interim"
  (`localStorage`) — keep the record shape close to the future
  `search_history` table so a Phase 5 migration is a straight copy, not a
  rewrite.
- **Favorites (IndexedDB) ✅ DONE (2026-09-22)** — same pattern
  (`apps/web/src/lib/favorites-db.ts`): a star toggle on the result card
  (`FavoriteButton.tsx` / `use-favorite-toggle.ts`) add/removes client-side, a
  `FavoritesRoute` lists them. No API/DB changes. Superseded by Phase 5's
  `favorites` table when accounts land.
- **Registry statistics — step A ✅ DONE (2026-09-23), step B ✅ DONE (2026-09-23)**
  (scoped 2026-09-23, two-step delivery — table first, map second, each
  independently shippable). Figures confirmed against the real full 13-year
  dataset after a from-scratch re-ingest (2026-09-23 recovery — see
  CLAUDE.md's data-safety rule for why one was needed): **24,721,694** total
  rows, **16,723,888** distinct plates, **6,456,049** distinct VINs,
  **404,230** still plateless — an exact match to the original 2026-09-21
  figures, confirming the ingest pipeline is fully deterministic.

  **DB.** `COUNT(DISTINCT ...)` live over 24M+ rows is too slow for a request
  path — never computed on read. Seven narrow matviews
  (`migrations/0002_stats_rollups.sql`) refreshed at the end of every
  `ingest.ts` / `ingest-full.ts` / `backfill.ts` phase, alongside the existing
  `current_registration` refresh:
  - `registry.stats_summary` — one row: totals (as above)
  - `registry.stats_by_year` — by `d_reg` year (~14 rows)
  - `registry.stats_by_region` — by plate-prefix → `registry.plate_regions`
    (a static lookup table mirroring `REGIONS` from `@carplates/shared`,
    seeded by the migration itself — join-then-group so
    `COUNT(DISTINCT ...)` is computed once per real region, not summed across
    a region's two historical prefixes; ~27 rows)
  - `registry.stats_by_body`, `stats_by_kind`, `stats_by_color` — one
    dimension each (~10-30 rows each)
  - `registry.stats_by_region_year` — the one 2D rollup worth materializing
    (region × year, ~27 × 14 ≈ 380 rows), for the map + year-range filter
    combination. Deliberately not a full region × year × body × color × kind
    cube (would be 700k+ mostly-empty rows) — add another 2D slice only when
    a concrete UI need shows up, not preemptively.

  Measured on the real dataset: all seven combined are **~144 KB** —
  negligible against the ~14 GB base tables and the ~7 GB
  `current_registration` matview (21 GB database total). No new database,
  same instance/schema per the Phase 5 precedent (split only if commercially
  critical, which derived read-only data never is).

  **API.** `GET /api/stats` (`apps/api/src/stats/`), no query params — all
  seven rollups are small enough to return in one response and filter/sort
  client-side, so there's nothing to parameterize server-side. Thin
  controller, logic in `stats.service.ts`, response validated by one Zod
  schema (`statsResponseSchema` in `@carplates/shared`) per the
  `plate.dto.ts`/`vin.dto.ts` pattern. Default metric on first load:
  **distinct plates** (most intuitive "how many vehicles" figure for a
  general audience; distinct VINs and total records stay selectable, not
  default).

  **Web — step A (table) ✅ DONE:** `/stats` route
  (`routes/stats/StatsRoute.tsx`, `React.lazy` per the existing pattern in
  `App.tsx`), registered as a static path (matches before the `/:query`
  catch-all), linked from the sidebar nav and a "View statistics" link (with
  a 📊 icon, next to "View search history") on the search page. Filters
  (dimension tab, initial sort metric) live in URL search params
  (`useSearchParams`), not Zustand — this is server state, not client UI
  state. The whole `/api/stats` payload fetched once via TanStack Query
  (`queryOptions()`, `staleTime: Infinity` — this data only changes on the
  monthly ingest cron, never "live"). Sort/filter client-side with
  **TanStack Table** (pinned to `^8`, not the just-released `9.x` — see the
  version-pins table above); wrapped in **TanStack Virtual** once a
  flattened view passes the 50-row virtualization threshold
  (`stats_by_region_year` at ~380 rows needs it; the 1D tables don't).
  Also fixed in passing: `ingest.ts` now skips re-downloading a CKAN
  resource ZIP that's already cached in `scripts/.data/` (keyed by resource
  id + `last_modified`, so a changed resource still re-downloads) — a real
  gap found while re-ingesting for recovery, not specific to stats.

  **Web — step B (map) ✅ DONE:** oblast-level choropleth over
  `stats_by_region`, same `/stats` route as step A — a `view=table|map` tab
  (`StatsRoute.tsx`), scoped to `dim=region` only (switching to `map` forces
  `dim=region`; switching dimension away from `region` drops `view` back to
  `table`), plus a metric switcher (`distinctPlates`/`distinctVins`/`totalRows`,
  reusing `stats.column.*` labels) that now also re-sorts the table, not just
  the map fill. Library: `react-simple-maps` v5 + `d3-geo` (MIT, no API
  key/tile server — 27 polygons don't justify Leaflet/Mapbox GL). Boundary
  data: geoBoundaries.org Ukraine ADM1, simplified with `mapshaper` (761 KB →
  43 KB) and bundled as a static asset (`apps/web/public/ukraine-adm1.geojson`,
  fetched once via TanStack Query, `staleTime: Infinity`) — **license is
  ODC-ODbL-1.0 (OpenStreetMap/Wambacher), not CC-BY-4.0** as originally
  guessed above; attribution is rendered under the map. A static lookup
  (`region-geography.ts`, `shapeISO` → the exact `REGIONS` Ukrainian string,
  regression-tested 1:1 against `REGIONS`) matches map polygons to rollup
  rows. AR Crimea and Sevastopol render as ordinary regions, matching how
  `REGIONS` already treats those plate prefixes — no special-casing.

  **Gotcha hit and fixed:** geoBoundaries' source rings (shapefile-derived)
  are wound clockwise, the opposite of what `d3-geo` expects (RFC 7946
  counter-clockwise) — `d3.geoArea()` on every feature came back ≈4π (i.e.
  "the whole sphere minus a hole") instead of a small fraction, and every
  `<Geography>` path silently grew a second subpath tracing the full clip
  rectangle, painting one solid color block over the whole SVG instead of
  Ukraine's outline. Fixed by reversing every ring's point order once at prep
  time (no separate rewind dependency needed — no holes in this dataset, so
  reversal is unconditional and safe). Caught by actually opening the page in
  a browser, not by type-check/lint/tests, which all stayed green throughout.

  One metric encoded as choropleth fill at a time (sequential single-hue blue
  ramp — steps documented in the project's `dataviz` skill palette, dark mode
  flips which end recedes into the surface, per-cell hover tooltip + keyboard
  focus parity via `aria-label`, gradient legend with min/max). Exact numbers
  via hover tooltip rather than printed on-shape. A bubble/circle overlay is
  deferred unless a later need arises to compare two metrics at once — fill
  alone is the default, to avoid redundant double-encoding of one number.

  **Follow-up polish ✅ DONE (2026-09-23):** the `view=table|map` toggle moved
  to its own top row and picked up a "segmented control" style (gray track,
  white active pill) shared with the metric switcher — visually distinct from
  the dimension tabs' filled-blue-pill style, so the three control groups
  read as separate clusters at a glance. Dimension chips collapse to `By
region` only while `view=map` (the other five aren't applicable to the
  map). Dimension/metric buttons got emoji icons (🗺️🧭📅🚙🚚🎨 /
  🏷️🆔📋 — same plain-emoji convention as the rest of the app, not an icon
  library). All tab/toggle buttons transition color on change, and the
  table/map content itself fades in (`animate-fade-in` in `global.css`,
  `prefers-reduced-motion`-aware) on every dimension/metric/view change. The
  table's scroll height changed from a flat `max-h-[70vh]` to a
  viewport-adaptive `clamp()` (separate mobile/desktop constants, tuned
  against measured chrome height so it lands within ~20-30px of the viewport
  bottom on both) with a `min-height` floor — not applied to the map, which
  stays aspect-ratio-bound. A `yearRange`/`yearBoundaryLabel` helper pair
  (unit-tested) now prints the dataset's actual coverage under the title
  ("Covers registrations from 2013 to September 2026") — the current
  calendar year gets its month appended, since `byYear` has no month
  breakdown and this year's total is never actually complete yet.

- **Plate lookup by camera/photo ✅ DONE (2026-09-22)** — moved up from Phase
  3+ below; see that section, kept in place to avoid duplicating the design
  notes.
- **Registration history as a timeline ✅ DONE (2026-09-23)** — the
  show/hide history toggle on `ResultCard` (and the equivalent list on
  `VinResult`) is now a static "Registration history" label (with a clock
  icon) whose expand state is a rotating chevron, not text that swaps between
  "Show"/"Hide". `RegistrationActionsList.tsx` was replaced by
  `RegistrationTimeline.tsx`: a shipping-tracker-style vertical timeline —
  a point per action, connected by a line with an up-chevron between each
  pair (the API returns history newest-first and that's still the display
  order, latest on top, so the arrows point up — the direction the dates
  actually run in, oldest at the bottom). The most recent action's point is
  filled/highlighted. Each step now also shows the oblast, derived per-step
  via `regionName(action.plate)` from `@carplates/shared` (re-plating can
  move a vehicle between regions across its history, so this is computed per
  action, not once for the whole card) — falling back to a new
  `result.regionUnknown` string for plateless (2026+ order) rows or
  unrecognized/foreign prefixes, rather than going blank. No new city-level
  data: `regAddrKoatuu` is a raw KOATUU code with no lookup table in this
  codebase, so the department (`dep`) link to Google Maps search remains the
  closest thing to a city/office location.
- **Plate-page "more details" now shows the full VIN history + VIN decode, one fetch ✅ DONE (2026-09-23)** —
  `ResultCard` used to hide 7 registration fields behind a local-only expand
  (no fetch) and fetch `/api/plate/:plate/history` separately behind a second
  "Registration history" toggle. Two problems: all registration fields are
  free (already in the initial `/api/plate/:plate` payload) so hiding any of
  them behind a click bought nothing, and plate-scoped history is
  incomplete — `plate.service.ts`'s `identityFilter` only matches the exact
  plate string (plus plateless rows sharing its VIN), so a car re-plated at
  some point in its history has earlier plates invisible on this page. Fix:
  every registration field now shows immediately, and the two toggles merged
  into one "More details" button that, when a VIN is known, fetches
  `/api/vin/:vin` — `vin.service.ts`'s `lookupRegistry` filters purely on
  `WHERE vin = :vin` with no plate condition, so it already returns every
  plate the car ever wore, plus the NHTSA decode fields, in one request. Falls
  back to the old plate-scoped fetch only when the current registration has
  no VIN. `VinDecodeFields.tsx` extracted from `VinResult.tsx` so both the
  standalone `/vin/:vin` page (left unchanged) and this new inline section
  share the same field-list markup instead of duplicating it.
- **NHTSA `decodevin` vs `DecodeVinExtended` — researched, not switching (2026-09-23)** —
  compared both endpoints for a real VIN: identical field set except
  `DecodeVinExtended` adds 4 NCSA crash-statistics crosswalk fields (`NCSA
Make`/`Model`/`Body Type`/`Note`) that duplicate `Make`/`Model` in a form
  meant for matching against crash databases, not end users. `/api/vin/:vin`
  already forwards every non-empty field from `decodevin`, and the UI already
  renders all of them — no gap to close, so staying on the plain endpoint.
- **Result card visual polish — width, type scale, hover states, icons ✅ DONE (2026-09-23)** —
  `ResultCard`/`VinResult` widened `max-w-xl` → `max-w-2xl` (matching
  `SearchField`/`SearchRoute`'s header, bumped the same way) and moved one
  step up Tailwind's default type scale (`text-sm`→`text-base` body/rows,
  `text-lg`→`text-xl` titles, `text-xs`→`text-sm` secondary lines) across
  `ResultCard`, `VinResult`, `VinDecodeFields`, and `RegistrationTimeline` —
  no custom `@theme` font-size tokens exist here, so staying on the built-in
  scale keeps it consistent with the rest of the app rather than introducing
  arbitrary px values. Cards gained a `hover:shadow-md` lift; every row
  (`ResultCard`'s field rows, `VinDecodeFields`, `RegistrationTimeline`'s
  history items) now bleeds to the card edges on hover with a shared
  `hover:bg-[var(--color-border)]/40` treatment. The "More details" toggle's
  clock SVG was replaced with a ⚙️ emoji (this app's plain-emoji icon
  convention — see the stats dimension/metric icons — not a custom icon set);
  the freed-up 🕘 now sits on both "Registration history" headings
  (`ResultCard`'s expanded section and `VinResult`'s `vin.registryTitle`), and
  🆔 was added next to every "VIN decode" heading. The dynamic count line
  ("Registration actions: {{count}}") was replaced with a fixed
  `result.historyLabel` string ("Registration / VIN history") across all
  three locales — `historyCount` stays in the API payload/schema, just
  unrendered now. Doesn't touch the still-open `vin.registryTitle` /
  `result.historyTitle` text mismatch below — only the icon was harmonized,
  the label text itself is unchanged.
- **Fuel-type icon + breakdown popover on the result card, "By fuel" stats dimension ✅ DONE (2026-09-23)** —
  `fuel` is free text from the source registry, not a fixed enum. Querying the
  live 24.7M-row `registry.registrations` table turned up **16 distinct raw
  values**: 5 base fuels (`БЕНЗИН`, `ДИЗЕЛЬНЕ ПАЛИВО`, `ГАЗ`, `ЕЛЕКТРО`,
  `ВОДЕНЬ`), 6 hybrid/bi-fuel combos written as "X АБО Y" / "X, Y АБО Z" / "X
  ТА Y", and 5 unknown/absent/garbage markers (`NULL` — a literal string from
  some year's ingest, distinct from a true empty value —, `ВІДСУТНЄ`, `НЕ
ВИЗНАЧЕНО`, `.`, and a genuinely blank value).

  `ResultCard`'s fuel row now shows an icon next to the value
  (`ResultCard.helpers.ts`'s `getFuelIcon`/`isKnownFuel`), matched by keyword
  (⛽🛢️💨🔋💧) rather than an exact-value map — a combo stacks every icon it
  contains, and any future source spelling still resolves correctly. A "?"
  button (`FuelInfoButton.tsx`) opens a popover listing every fuel type from
  the registry with its count, highlighting the current record's value;
  known fuels sort by count, the five unknown/absent markers collapse into
  one "not specified" row at the bottom (summed count). Opens on hover (with
  a 1s grace period before closing, so moving the pointer onto the panel to
  scroll it doesn't dismiss it — verified with `vi.useFakeTimers()`, not
  timing-sensitive browser automation) or on click (pins it open, e.g. for
  touch, and matches the panel's own explicit close (✕) button); the
  hover/pin state split matters because a real click always fires
  `mouseenter` first, so a naive single-flag toggle would immediately
  re-close itself.

  **DB/API.** New `registry.stats_by_fuel` matview
  (`migrations/0003_stats_by_fuel.sql`), same footing as the other six
  `stats_by_*` rollups from the step-A rollup above — refreshed by the same
  `refreshStats()`, exposed as `byFuel` on the existing `GET /api/stats`
  response. No new endpoint: the popover just triggers its own (lazy,
  `enabled: <popover open>`) fetch of the already-`staleTime: Infinity`
  `/api/stats` query.

  Reusing that same rollup, `/stats` also gained a "By fuel" dimension tab
  (`STATS_DIMENSIONS`/`DIMENSION_ICONS` in `routes/stats/types.ts`,
  `dimensionRows()` in `helpers.ts`) — `StatsTable`/`StatsRoute` are
  dimension-agnostic, so this needed no other changes. Its unknown/absent
  values collapse into one dash row here too, for the same reason, with one
  disclosed caveat: `totalRows` sums exactly (`count(*)` is additive) but
  `distinctPlates`/`distinctVins` are each already an exact `COUNT(DISTINCT
...)` _within_ one fuel value, so summing them across the merged values is
  an upper bound, not exact — a plate that wore more than one unknown-fuel
  spelling across its registration history is counted once per spelling. An
  exact figure would need a dedicated rollup grouped by a normalized fuel
  expression; not worth it for an informational stats page. Also widened the
  `/stats` page (`max-w-4xl` → `max-w-6xl`) so all 7 dimension tabs fit on
  one row instead of wrapping.

- **"?" breakdown popover extended to body/kind/color ✅ DONE (2026-09-23)** —
  `body`/`kind`/`color` already had their own `stats_by_*` rollups (unlike
  `fuel`, which needed the source-value research above), so `FuelInfoButton`
  was generalized into `FieldInfoButton.tsx` (`dimension: 'body' | 'kind' |
'color' | 'fuel'`, picking its rollup/known-filter/icon-getter from a small
  per-dimension config table) and wired onto `ResultCard`'s body, colour and
  vehicle-kind rows the same way it was already wired onto fuel. Per-value
  **icons for `kind` (the "Vehicle-kind icons" backlog item below) were
  skipped** — unlike fuel's 16 already-enumerated values, `kind`'s real
  distinct values haven't been enumerated/mapped to icons yet, and a wrong
  guess is worse than no icon; the popover lists plain text + counts for
  body/kind/color, same as the fuel popover did before it got icons.
- **Vehicle photos (Pixabay) ✅ DONE (2026-09-24)** — resolves the "Car images
  by year/trim/color" backlog research item below. `GET
/api/photos?brand=&model=&year=` (`apps/api/src/photos/`) proxies Pixabay's
  image search (`pixabay.com/api/docs`), gated by `pixabayEnabled(env)` (inert,
  503, without `PIXABAY_API_KEY` — same pattern as
  `plateRecognizerCloudEnabled`), with `category=transportation`,
  `orientation=horizontal`, `safesearch=true`. Results (id, previewURL,
  webformatURL, pageURL, tags, user) are trimmed to a `VehiclePhotosResponse`
  Zod schema and cached in a bounded in-memory `Map` keyed by the `brand model
year` query string — same shape as `VinService`'s VIN cache, since stock
  photos for one query don't change day to day. Web: `VehiclePhotos.tsx` sits
  below `ResultCard`'s history section, collapsed by default and titled "What
  it might look like" (ua: "Як це може виглядати") — deliberately not "Photo
  of this car", since Pixabay is queried by brand/model/year only and returns
  generic stock photos, not the specific registered vehicle. Only fires its
  (`staleTime: Infinity`) query once expanded, mirroring `FieldInfoButton`'s
  on-demand-fetch pattern. A small hand-rolled prev/next carousel (no library
  added, none existed in the repo) cycles `webformatURL` images with a
  position counter and a Pixabay attribution line.
- **Vehicle-kind icon (animated, colored) + brand logo on the result card ✅ DONE (2026-09-24)** —
  resolves the "Vehicle-kind icons", "Vehicle body-shape / silhouette images",
  and "Car brand logos" backlog research items below.

  **Kind/color enums.** Unlike `fuel`, both `kind` and `color` turned out to be
  small closed sets in the real data — `SELECT DISTINCT kind`/`color FROM
registry.current_registration` returned exactly **13** and **14** raw values
  respectively (two of the 14 are alternate registry spellings of "orange").
  `resolveVehicleKind`/`resolveVehicleColor` (`packages/shared/src/vehicleKind.ts`,
  `vehicleColor.ts`) exact-match these onto a canonical `VehicleKind` (13) /
  `VehicleColor` (11) union — safe to exact-match, unlike fuel's keyword
  approach, since the source vocabulary is fully enumerated. `VEHICLE_COLOR_HEX`
  / `VEHICLE_COLOR_SHADOW_HEX` hold a hand-picked lit/shadow hex pair per color.

  **Shapes.** 11 body silhouettes in `apps/web/src/assets/vehicleShapes.tsx` as
  inline React/SVG (not `<img>` — dynamic per-vehicle coloring and the wheel
  animation both need the SVG in the DOM): the original 5 (sedan/bus/old van-like
  truck/motorcycle/trailer, user-supplied artwork) plus moped, quad, tricycle, van,
  box truck and semi-trailer (own art, 2026-10-29). `VehicleKindIcon.tsx` maps all 13
  kinds: `truck` → box truck, `specialized` → van, `tricycle`/`motoTricycle` → tricycle,
  `semiTrailer` → semi-trailer, `special` → old truck, `undetermined` → sedan. The body/shadow fill in each shape is
  `var(--vehicle-body-color)` / `var(--vehicle-body-shadow-color)`, set inline
  per instance from the vehicle's resolved color; wheels/windows stay a fixed
  neutral tone, like real trim/glass. Two `prefers-reduced-motion`-aware
  animations (`global.css`): `animate-vehicle-sheen` (a brightness/saturation
  pulse on the whole icon) and `animate-vehicle-wheel-spin` (rotates each
  wheel's rim+hub+a small off-center highlight dot — without that dot two
  concentric circles are rotationally symmetric and a "spinning" wheel would
  look perfectly static). The spin needed no per-wheel coordinate math:
  `transform-box: fill-box; transform-origin: center` rotates around each
  wheel `<g>`'s own bounding-box center, which is already the rim's center.
  Placed in the header next to brand/model, stretched to the full title+plate
  block height via flexbox's natural cross-axis stretch + `aspect-square` — an
  earlier attempt using `height: 100%` directly fed back into a ~370px icon,
  because percentage height against an auto-height flex parent is ambiguous;
  swapping to stretch-derived height fixed it outright. `VehicleKindIcon`
  deliberately ships no default size classes — `cn()` here is plain `clsx`
  (no `tailwind-merge` dedup in this repo), so a built-in `h-*`/`w-*` could
  never be reliably overridden by a caller's `className`.

  **Brand logos.** Sourced from the MIT-licensed
  [car-logos-dataset](https://github.com/filippofilip95/car-logos-dataset)
  (logos themselves remain trademarks of their owners) — its own listing
  (~650 files) is too large to fetch in one pass (GitHub's contents API,
  its search API, and jsDelivr's flat-file listing all hit the same
  content-size ceiling partway through), and `git clone`/`curl` to fetch it
  in bulk were denied by the sandbox, so each logo was instead pulled
  individually from its raw GitHub URL (a plain fetch doubles as an existence
  check — a wrong guess just 404s). **91 logos, 6.3 MB total**
  (`apps/web/public/logos/`, static — served on demand per result, never
  bundled into the JS) — every brand in the real ingest's top-volume tier plus
  every other globally-recognized car/heavy-truck/bus manufacturer guessable
  by name; not literal 650-file completeness, which would mostly add defunct
  1900s-1930s coachbuilders with ~zero chance of ever matching a Ukrainian
  registration. The dataset is cars/trucks only — confirmed no logos exist for
  motorcycle-only marques (Yamaha, Kawasaki, Harley-Davidson, Ducati, Piaggio
  all 404). `brandLogoUrl()` (`packages/shared/src/brandLogo.ts`) splits the
  registry's raw `"BRAND  MODEL"` string on its double-space separator (single
  space is a legitimate multi-word brand like "LAND ROVER"), and maps Cyrillic
  legacy names to their modern export slug (ВАЗ→lada, ЗАЗ→zaz, ГАЗ→gaz,
  УАЗ→uaz). `BrandLogo.tsx` renders nothing on no match or an image load
  error (`onError`) rather than a broken-image icon; `mix-blend-mode: multiply`
  drops the source PNGs' flat white background against the light card surface
  without needing pre-processed transparent assets.

- **Manufacturer/brand breakdown + year filter on the stats page ✅ DONE (2026-09-24)** —
  user-requested addition, not a pre-scoped backlog item: "By manufacturer"
  (LEXUS/PEUGEOT/HONDA/...) and "By manufacturer and year" dimensions on
  `/stats`, same footing as every other `stats_by_*` rollup. Two new matviews
  (`migrations/0004_stats_by_brand.sql`) mirroring the `region`/`region_year`
  pair exactly: `registry.stats_by_brand` (one row per raw `brand` value,
  all-years total) and `registry.stats_by_brand_year` (brand × year 2D
  rollup — 122,199 rows on the real dataset, well inside the "add a 2D slice
  only when a concrete UI need shows up" budget from the step-A rollup design
  above). Refreshed by the same `refreshStats()`, exposed as `byBrand`/
  `byBrandYear` on the existing `GET /api/stats` response — no new endpoint.
  Web: `brand`/`brandYear` added to `STATS_DIMENSIONS`, `dimensionRows()` in
  `helpers.ts` flattens both the same way `region`/`regionYear` already do;
  `brandYear` reuses `StatsTable`'s existing global-filter text box for the
  "filter to one year" ask (type e.g. `2020`) rather than adding a dedicated
  year picker — same UX `regionYear` already shipped, kept consistent instead
  of introducing a second filtering pattern.

  **Data characteristic, not a bug:** `brand` is unnormalized free text —
  36,321 distinct raw values on the real 24.7M-row dataset (typos/OCR/encoding
  variants), unlike `body`/`kind`/`color`'s small enumerated sets. Not merged
  or normalized (unlike `fuel`'s unknown-value collapsing) since the top
  values by volume are already the real manufacturers (VOLKSWAGEN, RENAULT,
  ВАЗ, MERCEDES-BENZ, SKODA, TOYOTA, FORD, ...) and the table's sort/filter
  already surfaces them; revisit only if the long tail turns out to matter for
  some concrete use. Also noticed, pre-existing and unrelated to this change:
  `distinct_vins` is 0 for 2019-2020 rows across every dimension — those two
  years' source data has no VINs at all (confirmed against `stats_by_year`),
  not something this rollup introduced.

  **Standalone refresh, for a new matview against an already-seeded DB ✅
  DONE (2026-09-25).** Every `stats_by_*` matview is created `WITH NO DATA`
  (see `refreshStats()` in `packages/db/src/client.ts`), so a fresh
  `pnpm db:migrate` leaves a newly-added one empty until something refreshes
  it — normally `ingest`/`ingest:full`/`db:seed`, which all call
  `refreshCurrentRegistration()` + `refreshStats()` as their last step. That's
  fine for a from-scratch setup, but adding _another_ stats dimension to a DB
  that's already holding a real ~hours-long ingest (like `stats_by_brand`
  the day before this one) had no good option — re-running `ingest:full`
  just to populate one new matview would mean hours for zero new rows.
  `scripts/src/refresh-stats.ts` (`pnpm db:refresh-stats`) closes that gap: a
  thin CLI that calls exactly those same two functions directly against
  whatever's already in `registrations`, touching no source data — seconds,
  not hours. The one-time migration checklist for a new stats matview is now:
  write the migration + add its `REFRESH MATERIALIZED VIEW` line to
  `refreshStats()` → `pnpm db:migrate` → `pnpm db:refresh-stats`.

- **Plate-history now shows plate reassignment, not just the current vehicle's
  own VIN history ✅ DONE (2026-09-24)** — user-requested, found while
  looking up plate `ВЕ8388СХ`/`BE8388CX`: the state registry reassigns a
  plate to a different vehicle after the previous one leaves it (here, a
  2014 Nissan Rogue → a 2026 Mazda CX-5), and `ResultCard.tsx` was hiding
  that. `plate.service.ts`'s `history()` already matched raw `plate = X`
  regardless of `vin` (`identityFilter`, unchanged), so `/plate/:plate/history`
  already returned all reassignment rows — the gap was purely client-side:
  `ResultCard` picked _either_ VIN-scoped history _or_ plate-scoped history
  once a VIN was known, never both, so the VIN-only branch (correctly, for a
  _different_ reason — following one vehicle across the plates it wore)
  silently dropped the earlier, different vehicle's rows. Fix: both queries
  now run whenever the history panel is expanded and render as two sections,
  `result.historyTitle` ("Registration history (by plate)") and
  `result.historyTitleVin` ("Registration history (by VIN)") — same data
  source as before, just no longer mutually exclusive.
  `RegistrationTimeline.tsx` takes a new optional `currentVehicle` prop
  (`{ brand, model }`) and labels any row whose brand/model differs from it
  (e.g. "NISSAN ROGUE (2014)") — `Registration` already carried
  brand/model/makeYear per row, so no schema change. No DB/API changes.
- **Brand-logo watermark on the result card ✅ DONE (2026-09-24)** —
  user-requested decorative polish, not a pre-scoped backlog item.
  `BrandLogo.tsx` gained a `variant="watermark"` mode: the same brand PNG
  used inline next to the title, rendered instead full-card-width at its
  native aspect ratio (`h-auto` + `object-contain` — no crop, no stretch),
  pinned to the card's top edge. `mix-blend-multiply` plus a low opacity
  drawn from a CSS custom property (`--watermark-opacity`, `global.css`) keep
  it reading as a faint tint rather than a logo; the property (and the
  animation's duration, below) are deliberately kept in `global.css`, not
  Tailwind arbitrary values in the component, so both stay one obvious edit
  away while tuning. It breathes continuously — `animate-watermark-breathe`
  (`global.css`, `prefers-reduced-motion`-aware) loops `scale(1) →
scale(1.06) → scale(1)` — rather than a one-shot entrance, since it's a
  permanent backdrop, not a transient UI element; no hover interaction (tried
  brightening on hover, reverted — user wanted a static, testable opacity
  instead). It sits behind in-flow content via `-z-10`, inside `ResultCard`'s
  `Card`, now also `isolate overflow-hidden` so the negative z-index stays
  scoped to the card and the top corners clip the banner instead of it
  spilling past them. `alt=""` + `aria-hidden` keeps it out of the
  accessibility tree — the existing inline `BrandLogo` next to the title
  remains the one screen readers see.
- **Crash-test safety ratings (NHTSA), reversing the earlier "parked" call ✅ DONE (2026-09-24)** —
  the Phase 3+ research below had parked this on "ratings only exist for
  US-market trims NHTSA actually crash-tested... a large share of vehicles
  registered in Ukraine are Euro/JP/Korea-spec or grey imports... low value
  for the effort." Revisited after confirming several genuinely common
  Ukrainian-fleet nameplates — Toyota Corolla/Camry/RAV4, Honda Civic/CR-V,
  Ford Focus/Escape, Mazda6, VW Tiguan (pre-2018, same platform globally) —
  do have real NHTSA data; shipped as an "if available" section, not a
  guarantee, gated on nothing but the make/model/year already resolved
  elsewhere.

  **API.** `GET /api/safety?make=&model=&year=` (`apps/api/src/safety/`)
  two-step-walks `api.nhtsa.gov/SafetyRatings` (modelyear/make/model →
  `VehicleId` per US-tested trim, then `VehicleId` → the full rating) — same
  free/no-key/public-domain provider as vPIC, but a different host
  (`NHTSA_SAFETY_RATINGS_BASE_URL`, separate from `NHTSA_BASE_URL`). Returns
  `ratings: []`, not a 404, when nothing matches — absence is the expected
  common case here, not an error. Captures every field NHTSA returns,
  including several easy to miss on a first pass: side-pole rating,
  rollover-risk percentage + dynamic-tip-test result, ESC/FCW/LDW equipment
  flags, a secondary/legacy combined-side-barrier sub-score, and
  investigation count alongside complaints/recalls.

  **Model-name matching, found via a real bug report.** A "no data for my
  2016 Mazda6, but it's a real US import" report traced to an exact-string
  miss: the Ukrainian registry (and vPIC's own decode) store Mazda's numeric
  models bare (`"6"`), while NHTSA indexes them as `"Mazda6"` — Mazda's own
  naming convention. `SafetyService.findVariants()` now retries with
  normalized candidates on an empty result — a Mazda-specific `N` → `MazdaN`
  (2/3/5/6) mapping, then a generic "strip to the leading word" fallback for
  trim-suffixed registry values (`"3 MPS"`, `"Focus Titanium"`) — trying the
  raw value first so the common (exact-match) case costs nothing extra.

  **Crash-test video, transcoded.** NHTSA's clips are `.wmv` — confirmed
  directly in Chrome (`canPlayType('video/x-ms-wmv')` is empty, real playback
  throws `MEDIA_ERR_SRC_NOT_SUPPORTED`) that no modern browser can decode
  them, so linking straight to the file would just be a broken inline
  player. `GET /api/safety/video?url=` (`safety-video.service.ts`) validates
  the URL against a strict `static.nhtsa.gov/crashTest/videos/...wmv` regex
  (no open transcoding proxy / SSRF surface), downloads it, transcodes to mp4
  via a directly-spawned `ffmpeg-static` binary (new dependency; its
  postinstall binary download needed allowlisting in `pnpm-workspace.yaml`'s
  `allowBuilds`), and caches the result in the OS temp dir — deliberately
  outside the repo tree, since `apps/api` runs under `tsx watch` and writing
  into a watched directory would restart the server on every transcode.
  `CrashVideoModal.tsx` points a plain `<video>` at that endpoint; each
  variant also keeps a plain "download the original file" link alongside it,
  since the transcode is a nice-to-have, not the only way to get the clip.

  **Web.** `SafetyRatings.tsx` sits below the registration history,
  collapsed by default (fetch-on-expand, mirroring `VehiclePhotos`), one row
  per NHTSA-tested trim with a brand-logo placeholder (falling back to plain
  text only if no logo is bundled either) when NHTSA has no crash photo for
  that trim. An "Overall" headline number leads each summary — deliberately
  _not_ a naive average of Overall+Front+Side+Rollover+SidePole, since
  Overall is already NHTSA's own computed combination of Front/Side/Rollover
  and averaging it back in with its own components would double-count them;
  with more than one matching trim, the headline is the mean of just the
  independent trims' own Overall figures, with Front/Side/Rollover/SidePole
  averages kept as smaller supporting detail underneath. Two "?" info
  popovers (`InfoPopover.tsx`, a static-content sibling of `FieldInfoButton`)
  explain the rating categories and list which brands this can plausibly
  cover (current/discontinued US-market brands vs. examples that never sold
  there — Lada, ZAZ, Renault, Škoda, etc.) — both portal-rendered to
  `document.body` with viewport-clamped positioning, needed after the first
  version's inline-positioned popovers were silently clipped by an ancestor's
  `overflow: hidden` (`ResultCard`'s watermark-clipping wrapper, and
  `SafetyRatings`' own collapse-animation wrapper) with no way to scroll to
  the missing content.

  **Recalls** (the sibling `api.nhtsa.gov/recalls` endpoint) stays parked —
  see Phase 3+ below, reasoning unchanged.

- **Euro NCAP crash-test ratings, alongside NHTSA ✅ DONE (2026-09-25)** —
  requested by the user directly after the NHTSA feature shipped, precisely
  because NHTSA only covers US-spec cars while Euro NCAP tests the EU-spec
  cars that actually dominate Ukraine's fleet (Skoda, Renault, VW, Kia...).

  **No public API — scraped and persisted, not proxied live.** Unlike NHTSA/
  vPIC/Pixabay (all live-fetch-and-cache), Euro NCAP has nothing to call
  per-request: `robots.txt` blocks `/api/` and there is no documented JSON
  endpoint. `scripts/src/euroncap.ts` discovers every
  `/assessments/{make}/{model}/{id}/` URL from `sitemap.xml` (~500 pages, all
  server-rendered Next.js — confirmed the same component markup holds back to
  at least a 2018-tested car, so one parser covers the whole history) and
  parses each with `scripts/src/euroncap-parse.ts` (cheerio, new dependency)
  into `registry.euroncap_ratings` (`packages/db/migrations/0005_*.sql`) via
  `INSERT ... ON CONFLICT DO UPDATE`. Every fetch is cached to
  `scripts/.data/euroncap/` and throttled to 1 req/1.5s with an identifying
  User-Agent; a re-run without `--refresh` makes no network requests at all.
  **Re-scrape cadence: monthly, not "every few months"** — checked whether
  Euro NCAP publishes any advance schedule of upcoming releases (a "calendar"
  to poll instead of guessing a cadence): they don't. Results ship in batches
  through the year announced only via their news feed after the fact, with no
  fixed interval and no forward-looking list — recent batches have landed only
  weeks apart. Since a re-run's network cost is already near-zero (only
  genuinely new assessments hit the network; everything cached is skipped),
  there's no reason to wait longer than monthly. Still no cron for this yet
  (Phase 1 has none at all) — a manual `pnpm ingest:euroncap` for now.

  **CSV export/import for zero-scrape project setup ✅ DONE (2026-09-25)** —
  `scripts/.data/euroncap/` (the HTML cache) is gitignored, so a fresh clone
  or a new VPS had no way to get real Euro NCAP data without re-running the
  ~20-minute scrape from scratch. `euroncap.ts` now also takes `--export-csv
<path>` (dump `registry.euroncap_ratings` to CSV, `images`/`youtube_ids`
  JSON-encoded into their cells) and `--from-csv <path>` (load one back via
  the same `upsert()` the scraper uses — no network, no cheerio parsing),
  mirroring the `--file` local-CSV escape hatch `ingest.ts` already has for
  CKAN data. A `.gz` path is transparently gzipped/gunzipped (`node:zlib`, no
  new dependency); a plain `.csv` path is written/read as-is. The actual
  current scrape is committed at `scripts/seed-data/euroncap-ratings.csv.gz`
  (499 rows, ~117 KB gzipped, ~870 KB uncompressed) and loads via
  `pnpm ingest:euroncap:csv` in seconds. After any real re-scrape, re-run
  `pnpm export:euroncap:csv` and commit the refreshed file so the next
  zero-project setup stays current — nothing enforces that yet (no cron, no
  CI, consistent with everything else in Phase 1), it's a manual habit for
  now.

  **Media: numbers scraped, media referenced, nothing rehosted** — a
  deliberate line drawn with the user before building. Euro NCAP's crash
  photos/videos are their own produced/copyrighted media, not raw government
  data like NHTSA's, so: carousel images stay as `data-cdn.euroncap.com` URLs
  and are hotlinked (`referrerPolicy="no-referrer"`), never downloaded;
  crash videos are YouTube embeds — the id is scraped and played via
  `youtube-nocookie.com/embed/`, YouTube's own sanctioned embedding, not
  proxied/transcoded like NHTSA's `.wmv` clips. The per-test PDF link is not
  in the static HTML (JS-driven download) so `reportPdfUrl` is usually null;
  every rating always links out to the official `euroncap.com` report page.
  Every image URL and YouTube id is regex-validated both when scraped
  (`euroncap-parse.ts`) and in the shared Zod schema
  (`euroNcapRatingSchema` in `packages/shared/src/schemas.ts`), so a mangled
  scrape can't inject an arbitrary hotlinked URL.

  **Matching key shared with the scraper — and a real "+" vs "-" bug found
  after the first full scrape.** `packages/shared/src/vehicleKey.ts` adds
  `makeKey`/`modelKey`. First cut: `makeKey` reused `brandLogoUrl`'s
  `BRAND_SLUG_BY_NAME` table (now exported as `brandSlug`) and kept its
  hyphenated form (`mercedes-benz`), on the assumption Euro NCAP's own URL
  slugs used the same separator. They don't: Land Rover, Alfa Romeo, Lynk &
  Co and Changan Deepal (16 ratings across the first full 499-assessment
  scrape) use `+` instead (`land+rover`, `alfa+romeo`, `lynk+-+co`), so
  `brandSlug`'s `land-rover` never matched the scraper's raw `land+rover`.
  Fix: `makeKey` now strips to `[a-z0-9]` only, same as `modelKey`, so both
  sides collapse to the same key (`landrover`) regardless of which
  separator Euro NCAP happened to use for that brand. Caught by comparing
  `SELECT DISTINCT make, make_key FROM registry.euroncap_ratings` against
  what `makeKey()` computes for the equivalent registry brand string —
  worth re-running that check after any full re-scrape picks up new brands.
  `modelKey` strips a model string to `[a-z0-9]` only, and the scraper calls
  the _same_ function on the URL's model slug when writing a row, so the
  write key and `EuroNcapService`'s query key can never drift apart by
  construction. `EuroNcapService.ratings()` (`apps/api/src/safety/`) does a
  prefix match (`registry model key LIKE stored_key || '%'`) since the
  registry's model is usually more specific than Euro NCAP's own ("CLA 250"
  vs "cla"), keeping only the longest-matching prefix so a short unrelated
  key never beats the real one. `selectApplicableAssessmentId()` (unit
  tested standalone) then picks the newest non-Safety-Pack generation
  published no later than one year after the car's model year.

  **Web.** `SafetyRatings.tsx` is now a shell with two tabs — Euro NCAP
  (default, the EU-spec-relevant one) and NHTSA (moved into
  `NhtsaRatings.tsx` unchanged) — each fetching only while the section is
  open _and_ that tab is active. `EuroNcapRatings.tsx` shows the applicable
  generation's stars/percentages/photo-strip/video button up top, other
  tested generations (retests, Safety Pack variants, older gens) as compact
  rows below, and flags an expired (6-year-old) rating or a missing
  generation match. `YouTubeModal.tsx` mirrors `CrashVideoModal.tsx`'s shell
  but embeds instead of transcoding. The "which cars does this cover"
  explainer moved from a per-tab popover (NHTSA only, initially) to one
  combined popover at the `SafetyRatings` section-header level covering
  both sources at once — visible before the viewer even expands the
  section or picks a tab, and there's now exactly one place this caveat is
  written down instead of two copies that could drift apart. Euro NCAP's
  half is a short paragraph (broad EU-spec coverage by brand, but only
  specific tested trims/generations); NHTSA keeps its
  current/discontinued/uncovered brand lists, since "which US brands even
  exist" is a real, brand-level caveat there in a way it isn't for Euro
  NCAP.

  **Also, while in there:** the translucent chip background already used
  for field label/value pairs (`bg-[var(--color-surface)]/20`, added with
  the vehicle-color glow work) got extended to everything else sitting bare
  on that ambient glow — the search subtitle, search-by-photo/camera
  buttons, the region text next to a plate, and every toggle/nav link
  (history, ratings, photos, the three bottom links) — so they stay
  readable regardless of the glow's color underneath.

- **Crash-test ratings beyond NHTSA/Euro NCAP — researched, not started
  (2026-09-25).** Both existing sources skew toward specific fleets: NHTSA
  is US-spec only, Euro NCAP is EU-spec. Ukraine's actual used-import mix
  leans heavily JDM (Japan) and Korea-spec Hyundai/Kia, plus a fast-growing
  Chinese-EV segment (BYD, Chery, Omoda, Xpeng... already showing up as
  brands in the Euro NCAP scrape). Researched the other major bodies to
  see which are worth a third/fourth scraper, ranked by scrape-friendliness
  and actual relevance to that import mix — none started yet, in priority
  order:

  1. **JNCAP (Japan, run by NASVA) — scraper built and verified against real
     markup (2026-09-25).** The best-case scraper of the bunch, arguably
     easier than Euro NCAP's: `nasva.go.jp/mamoru/en/` runs a full
     **English**-language mirror of the results catalog, no JS rendering,
     URL-filterable per-vehicle detail pages at `assessment_car/detail/{id}`.
     NASVA also publishes a downloadable Excel of all historical results as a
     fallback/cross-check against the scrape. Same shape as the Euro NCAP
     work: discover URLs (paginate the list endpoint instead of a sitemap),
     parse each detail page with cheerio into `registry.jncap_ratings`
     (migration `0006_jncap_ratings.sql`), `makeKey`/`modelKey` reused
     unchanged for matching, a `JncapService`
     (`apps/api/src/safety/jncap.service.ts`) + third `SafetyRatings` tab
     (`JncapRatings.tsx`) — full stack wired end to end (schema, API,
     `GET /api/safety/jncap`, web tab, i18n in all three locales,
     `pnpm ingest:jncap`/`ingest:jncap:csv`/`export:jncap:csv`).

     **The list-discovery URL guessed from AI-summarized research was wrong
     — caught by an actual dry-run.** `assessment_car/list/{page}?...&testfy=
{year}` (a bare year) 404s into NASVA's own "site renewed" notice for
     every single year; real browser automation (chrome-devtools MCP, since
     this sandbox has no raw-HTTP network access) against the live site's own
     search form showed `testfy` is a coded value, not a year — `2025S` for
     FY2020+'s combined "Vehicle safety performance" round, `2019A`/`2019P`
     (Preventive/Collision run as two separate rounds) for FY2014-2019, `P`-
     only before Preventive testing existed (FY2003-2013, with real gaps —
     no 2004-2006, 2008). `jncap.ts`'s `KNOWN_TESTFY_CODES` hardcodes this
     confirmed list. This is also the answer to "maybe geo-blocked/needs a
     VPN?" raised when the first dry-run found 0 assessments: no — the
     response was NASVA's own generic moved-page notice, not a block, and a
     real browser from the same network reached the real content fine once
     the query value was fixed.

     **The parser (`scripts/src/jncap-parse.ts`) was rewritten against three
     real captured detail pages spanning JNCAP's three distinct eras** —
     `fixtures/jncap-mini-countryman-269.html` (FY2025, current combined
     scheme), `fixtures/jncap-cx5-81.html` (FY2017/2018, transitional era —
     see below), `fixtures/jncap-ad-44.html` (FY2007, legacy) — replacing the
     earlier label-guessing draft entirely. Confirmed stable anchors:
     `td.modelname`/`td.brandname`/`th[scope="row"]` for the vehicle-info
     table (identical across all three eras), `dl.dl_car` > `dt`/`dd` for the
     per-test breakdown (also identical across all three), and a
     `.score_rank` block (first two `strong.font_b` = rank + percentage) for
     Preventive/Collision/Emergency-call sections in the modern scheme —
     deliberately scoped to `.score_rank` specifically rather than "any
     `strong.font_b` in the section", since an older-era section has no
     rank/percentage there at all and would otherwise misread an unrelated
     per-test level number as a percentage. Real, non-obvious quirks caught
     along the way: (1) legacy pre-2014 assessments used a **6-star** scale,
     not 5 (a real FY2007 Nissan AD scored a bare "6") — `jncapRatingSchema.
stars`'s zod bound widened to 0-6 accordingly, `formatStars` (apps/web)
     already falls back to the raw number for anything it can't render as 5
     glyphs; (2) JNCAP's own `model` text bakes the brand name in for some
     brands ("MINI COUNTRYMAN", not "COUNTRYMAN") but not others ("AD", not
     "Nissan AD") — `parseAssessment` strips a leading brand-name repeat
     before computing `modelKey` only, so it still prefix-matches a registry
     car stored as brand "MINI" / model "COUNTRYMAN"; the stored/displayed
     `model` value keeps JNCAP's own full text unchanged; (3) a genuine
     **third page shape** exists for FY2014-2019 (`categoryFallback` in
     jncap-parse.ts) — Preventive and Collision ran as separate, non-
     combinable programs with no unified "overall" percentage, expressed as
     a points fraction ("187.3 / 208 points") rather than a clean "%", with
     Preventive graded on an "ASV+++"-style scale rather than a letter, and
     Collision's own "rank" in this era is itself just a star count (no
     letter/text grade at all — correctly left null rather than invented).

     **A real full scrape has been run — and confirmed exhaustive, not just
     "what the search happened to find."** 88 real assessments are live in
     `registry.jncap_ratings` (84 from FY2013 onward — the user's actual
     ask, since Ukraine's registry only has plates since 2013 — plus 4 older
     ones from 2003/2007/2009 that came along for free), parsed with zero
     failures. Exported to `seed-data/jncap-ratings.csv.gz`
     (`pnpm export:jncap:csv`) for zero-scrape project setup, same as Euro
     NCAP's. Mechanically: the browser (chrome-devtools MCP) fetched pages —
     this sandbox has no raw-network Bash access — caching them exactly
     where `jncap.ts` expects, then the real, tested `pnpm ingest:jncap` did
     the parsing/DB-writing (added a new `--ids-file <path>` flag: skip
     discovery, parse exactly the ids in a JSON array — useful generally,
     not just for this).

     **Investigated why this is so much smaller than Euro NCAP's 499, since
     that gap looked suspicious rather than merely "Japan tests fewer
     cars."** Confirmed via NASVA's own official Excel archive (the
     `car_download.html` cross-check PLAN.md already flagged) that JNCAP's
     live-searchable site is genuinely incomplete as a historical record: the
     Excel's "2003" sheet alone lists ~20 real vehicles (Mira, Alto Lapin,
     Wagon R, Colt, RX-8, Legacy, an original Odyssey, AD Van...), but the
     live search for that exact year surfaced only 1. The site's own model
     dropdown added only 4 more ids beyond what the search found (270-273,
     the newest additions) — not the missing history. **Conclusively ruled
     out "just probe harder"**: brute-force fetched every `/assessment_car/
detail/{id}` from 1-290 not already known — zero additional real pages
     found across all of it. So the ~88-92 live ids are the _entire_
     scrapeable universe; older/retired models have no web page left at all.
     Even if they did, it wouldn't matter for ratings: the Excel only has
     identifying metadata (name/grade/manufacturer/release date/type-approval
     code) — no star rating, no percentage, no test-level breakdown — so it
     can't supply real crash-safety scores regardless.

     **One more real quirk found and fixed along the way**: a 2-seat
     commercial vehicle (no rear seat to assess — e.g. a kei truck) is
     explicitly exempt from JNCAP's combined rating. Its "Overall evaluation"
     cell is a bare year ("2025"), not "★★★★☆ (FY 2025)" — `YEAR_RE` needed a
     `BARE_YEAR_RE` fallback (scoped to "the whole cell is just a 4-digit
     year") so the test year still gets captured for `selectApplicableAssessmentId`'s
     matching even with no stars/percentage at all — both correctly null,
     not a gap. Fixture: `fixtures/jncap-carry-270.html`.

  2. **C-NCAP (China, run by CATARC) — shipped 2026-09-25.** The plan's own
     guess ("static server-rendered HTML, Euro-NCAP-shaped") was wrong, caught
     by an actual dry-run the same way JNCAP's `testfy` URL guess was: live
     research found `c-ncap.org.cn` is a clean **JSON API**,
     `POST /api/crashSearch` (form-encoded `pageNumber`/`pageSize`/`type=1`),
     one call returns all ~600+ records with a full score breakdown already
     inline — no detail-page fetch, no cheerio, mechanically simpler than
     Euro NCAP or JNCAP. Full stack wired end to end: schema
     (`registry.cncap_ratings`, migration `0007_cncap_ratings.sql`), a
     `CncapService` (`apps/api/src/safety/cncap.service.ts`) reusing the same
     `prefixQuery`/`selectApplicableAssessmentId` shape as Euro NCAP/JNCAP,
     `GET /api/safety/cncap`, a fourth `CncapRatings.tsx` tab, i18n in all
     three locales, `pnpm ingest:cncap`/`ingest:cncap:csv`/`export:cncap:csv`.

     **Two real protocol eras, confirmed against the full dump, not
     guessed**: 2006-2018 reports a single raw-points score (`"56.300"`, no
     fixed maximum, not comparable across years) with one sub-score (乘员保护,
     occupant protection); 2018-onward reports a clean percentage
     (`"89.7%"`) across three sub-scores (occupant, 行人保护\VRU保护
     pedestrian/VRU, 主动安全 active safety). `score_unit` (`'pct' | 'points'`)
     records which shape a row is; the UI always shows the unit and never
     converts one to the other. **C-NCAP has no star rating, images, or video at
     all** — confirmed both from the live table UI (no star icons anywhere)
     and from the API itself (`carImage`/`brandImage` are `null` on every one
     of the 601 records, no video/PDF field exists at all; the only image
     URLs present are generic per-category icons shared across every car, not
     real crash photos) — unlike Euro NCAP/JNCAP, which both have a photo
     carousel and video. `CncapRatings.tsx` has no media section at all as a
     result — there's genuinely nothing to show, not an oversight.

     **Everything is Chinese-only, and unlike brand names, model names
     couldn't be machine-translated reliably.** `carName` combines brand+model
     with no separator and no consistent rule (a joint-venture prefix, a
     sometimes-dropped brand — `鹏G3` means Xiaopeng G3). Brand names are a
     small bounded set (~124, from `/api/brandList`) but 349 of 601 model
     names are pure Chinese with zero Latin fallback (福特福克斯 = "Ford
     Focus", 大众帕萨特 = "VW Passat") — not a lookup-table problem, a real
     translation problem. Solved with a curated, committed
     `carId -> {make, model}` table (`scripts/src/cncap-names.ts`, 601
     entries), spelled the way this app's own registry spells each car,
     verified with read-only queries against `registry.current_registration`
     during authoring (confirmed real conventions along the way: GAC/FAW
     store the sub-brand in the model field — `GAC`/`TRUMPCHI GS8`, not a
     `TRUMPCHI` brand row; Great Wall/Haval/Ora are three separate registry
     brands even though two are GWM sub-brands; Voyah's "梦想家" is spelled
     `DREEMER` in the registry, a genuine baked-in misspelling matched
     as-is). A `carId` with no entry is skipped with a warning at ingest
     time, not guessed — new C-NCAP results (~20-30/year) need a table entry
     added before they show up in the app.

     A real full ingest has been run: 601/601 records upserted, 0
     untranslated, confirmed matching 723 distinct real registry brand/model
     pairs (BYD Song Plus → BYD/SONG prefix match, Zeekr 7X, Haval H6 across
     both eras, ...) and verified end-to-end in the browser (a real Zeekr 7X
     plate renders the 2025 percentage-era card; a real Haval H6 plate
     renders the 2018/2012 points-era cards with "pts", not "%", and the
     applicable/other-generations split working correctly). Exported to
     `seed-data/cncap-ratings.csv.gz` for zero-fetch project setup, same as
     the other two sources.

  3. **KNCAP (Korea, MOLIT/KoROAD) — shipped 2026-09-26, bigger and easier
     than the earlier guess suggested.** `car.go.kr/sd/kncap/list.do` turned
     out **not** to be the data source at all — it's a static informational
     blurb that links out to a wholly separate site, `kncap.org`, via a
     "KNCAP로 이동하기" link. Confirmed via a real browser session
     (chrome-devtools MCP, initially assumed necessary for the same
     network-access workaround JNCAP/C-NCAP needed — turned out unnecessary
     for the actual ingest, see below): `kncap.org` is a clean JSON API,
     `POST /ncs/KncapResult/selectInitList.json`, one call returning every
     currently-listed assessment with the full score breakdown already
     inline (crash/pedestrian/accident-prevention percentages **and** stars,
     plus an overall 1-5 tier and, for some cars, a 0-100 overall score) —
     mechanically simpler than Euro NCAP/JNCAP, closer to C-NCAP's one-call
     design, and richer per-row than either. Full stack wired end to end:
     schema (`registry.kncap_ratings`, migration `0008_kncap_ratings.sql`), a
     `KncapService` (`apps/api/src/safety/kncap.service.ts`) reusing the same
     `prefixQuery`/`selectApplicableAssessmentId` shape as Euro NCAP/JNCAP/
     C-NCAP, `GET /api/safety/kncap`, a fifth `KncapRatings.tsx` tab, i18n in
     all three locales, `pnpm ingest:kncap`/`ingest:kncap:csv`/`export:kncap:csv`.

     **Scoped to the "current results" catalog only (2021-2026, 52 real
     assessments after excluding one junk/test row) — a real historical
     (pre-2021) corpus exists but recovering it is a separate, unbuilt
     follow-up.** The visible list's own "과거 데이터 포함" (include old
     data) checkbox and every `CHKOLD` value tried (`Y`/`ALL`/`1`/`true`)
     make no difference to what `selectInitList.json` returns — 2021 is the
     hard floor for that endpoint. But it's a real ceiling on the endpoint,
     not on the data: individual detail pages
     (`GET /ncs/KncapResultDetail/initView.jsp?DETAIL_IDX=&DETAIL_YEAR=`) for
     id/year combinations **not** in that 53-row list still return real,
     fully populated records — confirmed live for a 2020 BMW 320d (idx 100),
     a 2020 Kia Sorento (idx 101), a 2018 Hyundai Palisade (idx 97), a
     2017/2018 VW Polo (idx 41), and others back to at least idx 9 (idx 1-3
     confirmed empty, so 4-9 is roughly the real floor). The true year is
     baked into the page itself (a `var data = {...}` JSON blob and a
     `<p class="title">YYYY COMPANY MODEL</p>` line, both independent of
     whatever `DETAIL_YEAR` was passed to unlock the record), so a future
     scraper wouldn't need to guess it — but `DETAIL_YEAR` itself doesn't
     resolve consistently to a single real year per idx (a legacy-era record
     matched a narrow band like 2013/2017/2018 only; a mid-era one matched
     every year 2017 through 2026), so recovering this needs a real
     idx×year sweep with several candidate anchor years per idx, not a clean
     single-dimension enumeration like JNCAP's. Sample density (idx 4-130,
     partial sweep) suggests the true historical corpus could run close to
     the observed max idx (492) — Euro NCAP/JNCAP territory, not the ~50 the
     "current results" list alone suggests. Not started.
     - **License is explicit and stricter than the other three sources**:
       공공누리 제3유형 (KOGL Type 3 — attribution required, **no derivative
       works/modification**), stated directly on the results page — cited in
       `kncap.ts`'s own file comment; nothing here alters published figures.
     - **Model/brand names stay Korean even in English-locale mode** —
       toggling `top_changeLocale('US')` switches the intro page to an
       English variant (`initMainUS.jsp`) but the results list/detail data
       (`COMPANY_NAME`, `BRAND_NAME`, `CAR_TITLE`) is unaffected, still
       Korean. `make`/`model` come from a curated `idx -> {make, model}`
       table (`scripts/src/kncap-names.ts`, 52 entries for the shipped
       2021-2026 corpus), verified against the real registry the same way
       `cncap-names.ts` was — but unlike C-NCAP's fully-Chinese data, many
       KNCAP model names are already Latin/alphanumeric (`EV6`, `K8`, `iX2`,
       `GLB250`) since Korean marketing names for foreign-brand cars are
       often just the English name spelled out; only Korean-brand and
       Korean-phonetic model names (`아이오닉5` → "Ioniq 5", `투싼` →
       "Tucson") needed real translation — a lighter burden than C-NCAP's
       601-entry table, though a full historical recovery would scale this
       table back up toward that size.
     - **A trim/powertrain qualifier in KNCAP's own name is deliberately
       dropped to the base nameplate** (`캐스퍼 일렉트릭` "Casper Electric" →
       `Casper`, `XC40 리차지` "XC40 Recharge" → `XC40`) — `KncapService`'s
       prefix match needs the _stored_ key to be the shorter, more generic
       one, so keeping the qualifier would silently stop matching a registry
       row that only has the bare nameplate. The one exception splits the
       other way (`폴스타2` → model `"2"`, not `"Polestar 2"`): Polestar's own
       naming omits repeating the brand.
     - **One junk/test row exists in production** (`IDX 492`,
       `COMPANY_NAME: "테스트"`) — filtered out by having no entry in
       `kncap-names.ts`, not a special-cased check, same mechanism
       C-NCAP uses for an untranslated `carId`.
     - **The sandbox's assumed "no raw-network Bash access" constraint
       (true for Euro NCAP/JNCAP/C-NCAP) didn't hold for this one** — a
       plain `pnpm ingest:kncap` (real `fetch`, no browser) reached
       `kncap.org` directly and completed the real ingest, 52 upserted, 1
       untranslated (the known junk row) — no cached-then-copied-in HTML
       workaround was needed here. Verified live in the browser for a real
       plate (`ВС0594YВ`, a real 2022 Hyundai Ioniq 5 — 2021 KNCAP rating
       applicable, ★★★★★/★★★★☆/★★★★★ crash/pedestrian/accident-prevention,
       Class 1/5, working "Full KNCAP report" link out to the source detail
       page) and a multi-generation case (`СВ1464YА`, a Tesla Model 3 with
       both a 2021 and a 2025 KNCAP rating — applicable/other-generations
       split correct), in both English and Ukrainian, at 1280px, 375px, and
       320px widths.
     - **Five-tab bar, addressed with a scroll, not a redesign** — the tab
       list gained `overflow-x-auto` and each tab switched from `flex-1` to
       `shrink-0` so a narrow viewport can scroll the tab strip instead of
       squeezing five labels unreadably thin; at every width actually tested
       (down to 320px) all five still fit on one row with no scrolling
       needed, so the earlier note about a sixth source (KNCAP) being where
       a dropdown/select rethink "should actually happen" turned out
       unnecessary here — revisit only if a sixth source ever ships.

  4. **IIHS (US, insurance-industry-funded, distinct from NHTSA) — shipped
     as the sixth safety-ratings source (2026-09-26).** Methodologically
     genuinely additive, not redundant with NHTSA (Good/Acceptable/Marginal/
     Poor across small-overlap frontal, side, headlights, crash-prevention
     tests, plus "Top Safety Pick"/"Top Safety Pick+" awards — a car can
     rate well on one scale and not the other).

     **Re-researched 2026-09-26 with a real browser session (network-tab
     inspection, same method used to confirm JNCAP/C-NCAP/KNCAP) — the
     original "category/search-driven, not a clean paginated list" call was
     wrong**, and this turned out easier to scrape than JNCAP, not harder.
     The shipped scraper's actual discovery mechanism ended up simpler than
     first researched: `https://www.iihs.org/sitemap.xml` lists every
     `/ratings/vehicle/{make}/{variant}/{year}` page directly — 6,023 pages
     across 660 make/variant combos, model years 1994–2027 — so the a–z
     search-sweep and `variant-lookup` calls originally scoped turned out
     unnecessary; the sitemap alone gives a complete, exact page list.
     `GET /api/ratings/get-class-lookup`/`class-summary` and
     `/ratings/top-safety-picks/{year}` exist too but weren't needed for a
     full per-vehicle-year scrape. No bulk CSV/API dump exists (`/topics/data`
     404s) — unlike NHTSA's Socrata alternative — but the sitemap makes one
     unnecessary. No Cloudflare/CAPTCHA, no auth beyond a cookie-consent
     cookie.

     **Schema — `registry.iihs_ratings`** (`migrations/0009_iihs_ratings.sql`):
     unlike the fixed-column shape of euroncap/jncap/cncap/kncap, IIHS's own
     tested-criteria set changes by era (small-overlap front split by seat
     pre-2012, "original" vs. "updated" moderate-overlap/side tests from the
     mid-2010s redesign, roof strength/head restraints only tested through
     the original-test era, pedestrian front-crash-prevention only from the
     2019+ redesign), so each assessment's test results are a `tests jsonb`
     array of `{key, label, rating, qualifier}` rather than one column per
     test — same pattern as `jncap_ratings.test_scores`. `assessment_id` is
     the page's own URL path, doubling as a real "full report" permalink
     (`GET /ratings/vehicle/{assessmentId}`).

     **Scraper — `scripts/src/iihs.ts` + `iihs-parse.ts`** (self-contained,
     no `*-names.ts` translation table needed — IIHS's own text is already
     English, unlike KNCAP/C-NCAP): fetches and caches the sitemap, then each
     vehicle page sequentially (1.5s delay). `parseVehiclePage()` splits
     `"2026 Mercedes-Benz E-Class"` into make/model by growing a leading-word
     prefix of the post-year text until it matches the URL's own make slug —
     the only reliable boundary for a make that can be one word or several. A
     test's rating cell is one of two shapes: `abbr[aria-label]` on the
     modern Good/Acceptable/Marginal/Poor scale (LATCH's "+" grade is a
     sibling `span.gamp-plus`), or a `div[class*="fcp-"]` on the older
     Superior/Advanced/Basic front-crash-prevention scale (`fcp-not-tested`
     → `rating: null`, not the literal text) — both confirmed against real
     pages spanning both eras. Front-crash-prevention tests span two table
     rows (a header-only row naming the test, then a row with the
     availability text and the actual rating) — detected generically by
     `<td>` count, not by scale, so both eras flow through the same code
     path. Verified against 4 real fixtures in `scripts/src/fixtures/`
     (2026 Accord: updated tests + LATCH "+"; 2015 Accord: original tests +
     Superior/Advanced/Basic FCP; 1994 VW Golf: the single-test minimal era;
     2020 Mercedes-Benz E-Class: hyphenated two-word make split + a "Not
     tested" FCP result) — all 5 `iihs-parse.test.ts` cases passed against
     real captured markup on the first attempt.

     **A real bug caught before the full scrape completed**: the sitemap
     encodes a space-containing make as `alfa%20romeo`, and the initial
     scraper didn't decode it — the raw `%20` survived `makeKey()`'s alnum-
     only normalization as stray literal digits (`"20"`), silently dropping
     every Alfa Romeo page. Fixed by decoding each sitemap path up front and
     re-encoding per URL segment only when actually requesting the page.
     Separately, a real full run hit a sharp, sustained transition from 100%
     success to ~100% "fetch failed" partway through (not a permanent
     block — a standalone retry moments later succeeded fine) — added
     per-request retries (`MAX_ATTEMPTS`, growing delay) plus a single
     end-of-run cooldown-and-retry pass over whatever's still failed, so a
     multi-hour scrape doesn't lose a whole stretch of pages to one transient
     episode.

     **API — `iihs.service.ts`**: same `prefixQuery` shape as the other four
     sources, but unlike their self-contained duplication, its brand-mismatch
     fallback imports `brandCandidateKey()` from `euroncap.service.ts`
     directly rather than re-deriving it — IIHS names BMW's series and
     Mercedes-Benz's classes (with the same legacy ML/GLK/GL renames) by the
     exact same convention Euro NCAP does, so a second copy would just be the
     same facts typed twice. `applicableAssessmentIds` is **plural**, unlike
     the other five sources' single id — IIHS rates each body variant of a
     model-year separately (a sedan and a hatchback of the same nameplate
     both count as "applicable" for one year), so a single id can't
     represent it. Verified live end-to-end against real DB data
     (`GET /api/safety/iihs?make=Acura&model=ADX&year=2025` → the 2025
     variant correctly picked as applicable over the also-present 2026 one).

     **Web — `IihsRatings.tsx`**: sixth tab in `SafetyRatings.tsx`, given a
     `body` prop like `NhtsaRatings` — `iihsBodyBucket()` (new in
     `SafetyRatings.helpers.ts`) maps IIHS's plain-English `variantType`
     ("4-door sedan", "crew cab pickup", "minivan") to the same coarse bucket
     `nhtsaBodyBucket()` already uses, and `filterByBodyStyle()` was
     generalized to take a classifier callback instead of being hardcoded to
     NHTSA's `description` field (both call sites, and the existing test
     suite, updated to pass their own classifier — no behavior change for
     NHTSA, confirmed by the untouched assertions still passing). Verified
     live in a real browser session against the real Acura ADX plate above:
     correct applicable/other-year split, all 8 tests with ratings and
     qualifiers, TSP badge, working "Full IIHS report" link — and the NHTSA
     tab re-checked on the same car to confirm the `filterByBodyStyle`
     generalization didn't regress it (still correctly narrows to SUV
     AWD/FWD).

     **Known follow-up, not fixed as part of this work**: at 320px the
     six-tab bar now genuinely overflows (previously five tabs fit exactly,
     per the "Design note" above) — the existing `overflow-x-auto` handles
     it as a horizontally-scrollable strip rather than breaking, but this is
     the first source to actually trigger that fallback in practice. Revisit
     the "dropdown/select rethink" question the design note has deferred
     since KNCAP if a seventh source ever ships.

     **Follow-up fix, same day: collapse re-published model years into one
     card.** Spotted by the user looking at a real plate's Civic result and
     asking why the "other tested model years" list ran 1996-2025 — IIHS
     republishes the _identical_ assessment under every model-year page a
     generation spans (confirmed against real data: this Civic's ~30 scraped
     rows across 1996-2026 collapse to just 6 genuinely distinct
     assessments, since e.g. 2006-2008 and 2020-2021 are byte-identical
     re-publications — the live site itself phrases this as "Rating applies
     to 2023-26 models"). The DB and scraper are unchanged (each model-year
     page is still its own real, separately-permalinked row — right for
     data fidelity); the fix is purely a display grouping, `groupIihsRatings`
     in `SafetyRatings.helpers.ts`: folds consecutive years sharing the same
     variant + award + test-content signature into one `IihsRatingGroup`
     with a year range ("2023–2026"), never bridging a gap year or a
     genuine content change even if it coincidentally matches something
     seen earlier. `IihsRatings.tsx`'s `RatingCard` now takes a group
     instead of a single rating, linking "Full report" to the newest year
     in the group. 5 new unit tests plus a live re-check of the same real
     Civic plate (КА7151ОХ) confirmed the fix: ~30 near-duplicate cards
     became ~18 real ones, correctly keeping 2025/2026 hatchback separate
     (their content actually differs) while merging 2025-2026 sedan
     (identical).

     **Second follow-up, same day: dropped the "other tested model years"
     list entirely.** Even grouped down to ~18 entries, the user pointed out
     it still wasn't useful — a 2025 Civic buyer doesn't care what a 1996
     Civic scored. Asked the user how to handle it (limit to nearby years /
     hide entirely / cap to N entries / leave as-is); they chose hide.
     Structural reason this doesn't apply the way it does for the other five
     sources: Euro NCAP/JNCAP/C-NCAP/KNCAP each test a nameplate once per
     _generation_ (a handful of rows total), so "other tested generations"
     is genuinely useful fallback context when the exact one isn't tested.
     IIHS tests almost every model year, so it _always_ has an exact or
     near-exact match — the "other" list was never filling a real gap, just
     surfacing decades of irrelevant history. `IihsRatings.tsx` now renders
     only the applicable group(s); `groups`/`groupIihsRatings` are unchanged
     (still needed to collapse the applicable side itself, e.g. this Civic's
     2025–2026 sedan). Removed the now-dead `iihsOtherRatings` i18n key and
     the `compact` prop `RatingCard` no longer needs; reworded
     `iihsNoGenerationMatch` in all three locales since it no longer points
     at a list "shown below" that doesn't exist. Re-verified against the
     same real Civic plate: just the two applicable cards (sedan 2025–2026,
     hatchback 2025), full test detail, straight to the source line.

     **Full-fleet ingest completed 2026-09-26**: all 6,023 pages, **6,023
     rows landed** (model years 1994–2027, 1,878 carrying a TSP/TSP+ award).
     Two real issues surfaced and were fixed during the run itself, not
     found by inspection beforehand: the `alfa%20romeo` decoding bug above,
     and one single page (`volkswagen/atlas-4-door-suv/2018`) that came back
     "not a recognizable vehicle page" live but parsed correctly when
     re-read from its own disk-cached HTML moments later — a one-off,
     non-reproducible blip (not a parser bug: identical bytes, different
     outcome), resolved by simply re-running the ingest once more (which
     replays instantly from cache) rather than chased further. `pnpm
export:iihs:csv` committed `scripts/seed-data/iihs-ratings.csv.gz`
     (139 KB); round-tripped back in via `pnpm ingest:iihs:csv` to confirm
     6,023 rows in, 6,023 out, no loss.

  5. **ANCAP (Australia/NZ) — skip, confirmed redundant.** Signed an MOU
     with Euro NCAP in 1999 and aligned protocols by 2018; for any vehicle
     sold in both markets, ANCAP now directly reuses Euro NCAP's own
     crash-test data and star rating rather than re-testing. The only
     unique data is AU/NZ-market vehicles never sold in Europe — a narrow
     slice that partially overlaps JDM imports, but not enough to justify
     a fourth-ish scraper on its own. Not worth building unless a specific
     gap vehicle turns up later.

  **Design note for whichever ships next:** the tab bar in `SafetyRatings.tsx`
  was extended to four tabs for C-NCAP (`px-2`/`whitespace-nowrap` keeps all
  four on one row down to phone width), then to five for KNCAP by adding
  `overflow-x-auto` to the tab list and switching each tab from `flex-1` to
  `shrink-0` — verified down to 320px with all five still fitting on one row,
  no scrolling actually triggered. A dropdown/select rethink, floated in
  earlier drafts of this plan, still hasn't been needed — revisit only if a
  sixth source's labels actually overflow in practice.

  **Follow-up (2026-09-26): persistent per-source coverage captions, and a
  smooth tab-switch transition.** Prompted by a real "why is there no rating"
  question against a genuinely Korean-brand-but-Euro-market car (a Kia
  Cee'd) — the site's existing "no rating found" messages only explained
  _market_ scope (EU-spec, US-market, JDM-domestic, ...), not the _year_
  floor each source's real scraped data actually starts at, and that
  explanation disappeared entirely once at least one rating existed for the
  make/model (even a wrong-generation one, shown under "other tested
  generations"). Every one of the five tabs (`EuroNcapRatings.tsx`,
  `NhtsaRatings.tsx`, `JncapRatings.tsx`, `CncapRatings.tsx`,
  `KncapRatings.tsx`) now renders a persistent one-line coverage caption
  unconditionally at the top — before the pending/error/none/no-generation-
  match branches, so it's visible whether a rating exists, doesn't exist, or
  exists for the wrong year. The floor year in each caption is the real
  `min(rating_year)` in that source's own table, checked directly rather
  than assumed: Euro NCAP 2017, JNCAP 2003 (with the documented 2004-2006/
  2008 gaps), C-NCAP 2006, KNCAP 2021. NHTSA has no scraped table (it's
  live-proxied) so its caption states MY2011 instead — the real year NHTSA's
  current combined 5-star program started, a well-documented redesign, not
  something derived from local data. The floor-year clause that used to live
  inside each "none found" message was moved out to the new persistent
  caption rather than duplicated in both places.

  Separately, `SafetyRatings.tsx`'s tab content (the block rendering
  whichever of the five `*Ratings` components is active) is now wrapped in a
  `<div key={source} className="animate-fade-in">` — reusing the existing
  `animate-fade-in` keyframe utility (`global.css`, already used for the
  stats page's dimension/metric tab switches) rather than inventing a new
  transition. Keying on `source` makes React remount the wrapper on every
  tab change, re-triggering the fade+slide-up on each switch; matches this
  animation's one existing precedent in being enter-only, not a true
  crossfade (the outgoing tab's content simply unmounts, it doesn't fade
  out) — consistent with the stats page's own tab transition rather than a
  new interaction pattern, and no new dependency (e.g. a presence/animation
  library) for what a single CSS keyframe already covers.

- **Known issue, not yet fixed: Euro NCAP's own `tested_variant` label is
  wrong for at least one real assessment.** Found while spot-checking C-NCAP
  against Euro NCAP for the same car (CHERY TIGGO 8 PLUG-IN HYBRID, a real
  registry model): `registry.euroncap_ratings` has two rows under URL slug
  `chery/tiggo+8/{1190,1223ra}`, but both carry the display text "CHERY
  TIGGO 7 PHEV, LHD" — scraped verbatim from euroncap.com's own page
  (`euroncap-parse.ts` reads it as published), so this is a labeling quirk on
  Euro NCAP's own site, not a scrape bug. C-NCAP's equivalent match (奇瑞瑞虎8,
  unambiguously "Tiggo 8") doesn't have this problem, which is what surfaced
  the mismatch. Not fixed as part of the C-NCAP work — flagged here for a
  future pass if it turns out to affect more than this one model.

- **BMW/Mercedes-Benz crash-rating matching fix, plus NHTSA body-style
  filtering ✅ DONE (2026-09-25)** — found by asking how many registered
  models had zero Euro NCAP match at all: 88.5% of distinct brand+model
  combos (61.7% of registered `ЛЕГКОВИЙ` vehicles). Most of that turned out
  to be a matching-key artifact, not a real coverage gap — traced to
  `E 200`/`320D`-style registry model text not resolving in this project's
  own logic against ratings that were already scraped and sitting in
  `registry.euroncap_ratings`.

  **No re-scrape/rescan needed anywhere** — Euro NCAP's fix works entirely
  against the existing 499-row table; NHTSA has no table to rescan at all
  (still live-proxied). This was purely a matching-logic gap, not a data gap.

  **Euro NCAP** (`euroncap.service.ts`) — the registry stores a trim/engine
  code (`320D`, `E 200`), Euro NCAP names by chassis series/class (`3 Series`,
  `E-Class`), so the existing prefix match never connected them.
  `brandCandidateKey()` generalizes the pre-existing Mazda-numeric special
  case into one function: BMW's leading digit maps to its series (`3series`,
  only matches when Euro NCAP happens to have a bare, non-suffixed entry for
  that series — 1/3/5/6 today, so 2/4/7/8 series stay correctly unmatched
  rather than guessing a body style); Mercedes-Benz's leading letter-run maps
  to its class via an explicit whitelist (`e`→`eclass`, plus legacy renames
  `ml`→`gle`, `glk`→`glc`, `gl`→`gls`), matched on the _whole_ leading run so
  a short alias can never swallow a longer current class (`GLE`/`GLS`/`GLA`
  are not `G`- or `GL`-Class). Verified against the real local DB (24.7M
  registrations, real `ingest:full` data, not synthetic): BMW's unmatched
  vehicle count dropped from 247K to 55K, Mercedes-Benz's from 350K to 183K —
  **~475K vehicles recovered**, confirmed live for two real plates
  (`АЕ9991МА` BMW 320D→3 Series 2019 ★★★★★, `НН5077АН` Mercedes E 200→
  E-Class 2024 ★★★★★).

  **NHTSA** (`safety.service.ts`) — checked live against `api.nhtsa.gov`
  rather than assumed: BMW already worked (NHTSA indexes it by the same trim
  code the registry stores, `320I`→`320I`), but Mercedes-Benz had the same
  bug — confirmed `model=E%20200` returns `Count:0` while `model=E-CLASS`
  returns real variants. Fixed by adding an `<LETTERS>-CLASS` candidate to
  `candidateModels()` for Mercedes-Benz, simpler than Euro NCAP's case since
  NHTSA keeps whatever badge a model actually shipped under that year (no
  legacy-rename table needed — `ML-CLASS` stays `ML-CLASS`, confirmed live
  for MY2013).

  **Body-style filter, NHTSA only ✅ DONE (2026-09-25)** — found by manually
  checking whether the Mercedes fix's results were actually correct for a
  real plate (`СЕ5992ЕМ`, E 200, body `УНІВЕРСАЛ`/estate): NHTSA's
  `SafetyRatings/modelyear/.../model/...` query has no body-style parameter,
  so it returned 6 variants (2-door coupe, wagon, 4-door sedan) for one
  make/model/year, not just the wagon this car actually is — a pre-existing,
  brand-agnostic limitation (every brand's NHTSA lookup already mixed body
  styles this way), just invisible for Mercedes-Benz until it had any match
  at all. `SafetyRatings.helpers.ts` gained `registryBodyBucket()` (Ukrainian
  `body` text → `wagon`/`pickup`/`twoDoor`/`fourDoor`, `null` for anything
  unclassifiable — vans, "ПАСАЖИРСЬКИЙ", hatchback, since door count alone
  can't tell a hatchback from a sedan), `nhtsaBodyBucket()` (same, from
  NHTSA's terse `VehicleDescription` tokens — `SW`, `PU/`, `N DR`), and
  `filterByBodyStyle()`, which drops a variant only when _both_ sides
  classify confidently and disagree, and falls back to the full unfiltered
  list if filtering would zero everything out — so a gap in the bucket
  lists can narrow results but can never produce "no rating" for a car that
  has one. `body` threaded down through `SafetyRatings` → `NhtsaRatings`
  from `ResultCard`'s registry data and `VinResult`'s `extractVehicleInfo()`
  (`null`, unfiltered, on the vPIC-only fallback path — vPIC's decode
  doesn't carry a body field this app parses yet). Verified against the
  real 6-variant NHTSA response for `СЕ5992ЕМ`: filters down to exactly the
  2 `SW` (wagon) variants.

  **Not done / open:**
  - The same trim-code-vs-class-name pattern likely affects other German
    brands beyond BMW/Mercedes-Benz (Audi is mostly fine already — its
    registry model text already matches Euro NCAP's own naming, `A4`/`A6`/
    `Q5`; Porsche/Volvo not checked). Worth a repeat of the same
    "distinct-models-with-zero-match" audit after a future re-scrape to see
    what's newly worth a brand-specific candidate.
  - Hatchback vs. sedan stays unresolved on the NHTSA body filter (both
    commonly show as `N DR` with no distinguishing token) — `vPIC`'s own
    `Body Class` decode field could disambiguate this and fill the VIN-only
    fallback path's `body: null` gap, not wired in yet.
  - The Euro NCAP tab was deliberately _not_ given the same body-style
    filter — Euro NCAP tests one representative trim per generation and the
    rating is meant to apply platform-wide, so a body mismatch there is a
    different (and smaller) kind of imprecision than NHTSA mixing unrelated
    body styles into one query. Revisit if it turns out to matter in
    practice.

- **Open (not yet done): VinResult's history section is mislabeled.** Its
  "Registration history" timeline is titled `vin.registryTitle` ("State
  registry data") while `ResultCard`'s identical section is titled
  `result.historyTitle` ("Registration history") — same component, same data,
  different name. Also, `registry.plate` (the VIN's current known plate) is
  fetched by `/api/vin/:vin` but never shown anywhere on the VIN page, unlike
  the plate page which headlines its VIN. Fix agreed in principle, not yet
  applied — see TODO below.
- **Vehicle-color ambient background glow (card + page-wide) ✅ DONE (2026-09-25)** —
  user-requested decorative polish, not a pre-scoped backlog item. Same idea as
  the brand-logo watermark above, but tinted by the vehicle's own color instead
  of its brand: `packages/shared/src/vehicleColor.ts` already had
  `resolveVehicleColor`/`VEHICLE_COLOR_HEX` (used for the vehicle-kind icon);
  gained `fallbackVehicleColor(seed)`, a deterministic hash-based pick from
  `VEHICLE_COLORS` for when the registry's own color is unrecognized/null, so
  a given plate/VIN still gets a consistent (not flickering-on-rerender) color
  instead of no glow at all.

  `ResultCard` and `VinResult` each render a blurred `radial-gradient` behind
  their card content (`-z-20`, `-inset-12`, `blur-3xl`), and `SearchRoute`
  renders a second, page-wide one (`BackgroundGlow.tsx`, `fixed inset-0 -z-10`)
  behind everything — both reuse the same `animate-glow-breathe` utility
  (`global.css`, aliases the existing `watermark-breathe` keyframes, so no new
  keyframes needed) for a slow 10s pulse, plus a `transition-[background]`
  crossfade so color changes never hard-cut. On the default route (no search
  yet, no vehicle color to show), `use-random-vehicle-color.ts` instead cycles
  a fresh random pick from all `VEHICLE_COLORS` every 10s — paused (an
  `enabled` flag) once a real search result is driving the color, so the
  interval isn't running pointlessly in the background.

  **Readability gotcha, found live.** The card's colored backdrop can reduce
  text contrast for some hues, so each field's key/value text got its own
  small `bg-[var(--color-surface)]/20` chip (sized to the text, not the full
  row) rather than a full-row background — applied to `ResultCard`'s `Row`,
  `RegistrationTimeline`'s date/plate line, and `VinDecodeFields`'s `dt`/`dd`
  (shared by both `ResultCard`'s VIN-decode panel and `VinResult`). The first
  version added `backdrop-blur-sm` to those chips for extra smoothing, which
  broke `FieldInfoButton`'s popover: `backdrop-filter` creates a new CSS
  stacking context, which trapped the popover's `z-10` inside its own row's
  context — later rows (each also now a stacking context) then painted on top
  of it regardless of z-index. Fixed by dropping the blur and keeping only the
  translucent color.

  `PhotoThumbnail` (the "search by photo" preview) also grew from a fixed
  128px strip to 256/384px and from `max-w-xl` to `max-w-2xl` (matching the
  search field and result card width) in the same pass.

  **Follow-up (2026-09-25): the card's own glow now tracks the cursor.**
  Previously fixed at a `radial-gradient(ellipse at top left, ...)`; now
  `ResultCard` and `VinResult` each attach a shared `useCursorGlow` hook
  (`apps/web/src/hooks/useCursorGlow.ts`) via `Card`'s new optional `ref`
  prop. The hook listens on `window` (`pointermove`, not scoped to the card's
  own `onMouseMove`), computes the pointer position relative to the card's
  `getBoundingClientRect()`, and writes it straight to `--glow-x`/`--glow-y`
  custom properties on the DOM node — no `setState`, so pointer movement never
  triggers a React re-render. The gradient background reads
  `radial-gradient(ellipse at var(--glow-x, 0%) var(--glow-y, 0%), ...)`,
  falling back to the original top-left corner before the first pointer
  event (touch devices, initial paint). Window-level (not card-scoped)
  tracking was a deliberate choice — confirmed with the user — so the glow
  keeps drifting toward the cursor even outside the card's own boundaries,
  rather than resetting the moment the pointer leaves it. The existing
  `transition-[background]` crossfade shortened from 1000ms to 300ms
  `ease-out` so it reads as the glow trailing the cursor rather than the slow
  color-change pulse it was tuned for originally. `BackgroundGlow.tsx` (the
  separate fixed, page-wide glow behind everything on `SearchRoute`) is
  untouched — still centered at a static `50% 30%`.

  **Follow-up (2026-09-25): 3D cursor tilt added alongside the glow.**
  `useCursorGlow` was renamed to `useCardMotion`
  (`apps/web/src/hooks/useCardMotion.ts`) and extended to also write
  `--tilt-x`/`--tilt-y` custom properties on the same node, consumed by a
  `transform-[perspective(var(--tilt-perspective,1200px))_rotateX(var(--tilt-x,0deg))_rotateY(var(--tilt-y,0deg))]`
  utility on `ResultCard`/`VinResult`'s `Card` — the whole card rotates toward
  the cursor, no zoom (per the frontend.fyi 3D-perspective-card pattern).
  Unlike the glow's deliberately window-wide tracking, tilt is clamped to
  `MAX_TILT_DEG` (currently `1`, tuned down from an initial `10` — subtle
  reads better than dramatic here) and only non-zero while the pointer's
  computed `x`/`y` percentage actually falls within `[0, 100]` (i.e. over the
  card) — outside that range both vars reset to `0deg`, and the existing
  `transition-[transform,box-shadow] duration-200 ease-out` on `Card` eases it
  back to flat rather than snapping. A physical 3D rotation reading as
  continuous ambient motion (like the glow) would look wrong the moment the
  cursor is far from the card, so this is intentionally card-scoped even
  though it piggybacks on the same window-level `pointermove` listener for
  the position math. Also gated behind `prefers-reduced-motion` (tilt vars
  are simply never written when set) since a 3D rotation is a stronger
  motion cue than the blurred glow, which was left as-is.

  **Bug found live: fixed `perspective(1200px)` "zoomed" once the card grew
  tall.** `ResultCard`'s history/ratings/photos sections are togglable and
  can push the card past ~1800px. rotateX/Y's visual swing is proportional to
  a point's distance from the rotation origin (the box center) divided by the
  perspective distance — with perspective pinned at `1200px`, a card taller
  than that starts producing a heavily exaggerated, "zoomed"-looking
  foreshortening for the very same rotation angle that looked subtle on a
  short card. Fixed by writing a `--tilt-perspective` custom property
  alongside `--tilt-x`/`--tilt-y`, computed as `rect.height * PERSPECTIVE_RATIO`
  (`1.6`, chosen to reproduce the original `1200px` look at the card's typical
  ~750px closed height) — perspective now scales with the card's own height,
  so the same `MAX_TILT_DEG` looks the same size whether the card is closed
  or fully expanded. Confirmed live via Chrome DevTools MCP: with all three
  sections expanded (~1888px tall) and forced to an 8° tilt for visibility, a
  fixed `perspective(1200px)` produced an obviously distorted, "zoomed" top
  edge, while `perspective(var(--tilt-perspective))` (≈3020px for that
  height) kept the same rotation reading as a plain, proportional tilt.

  **Follow-up (2026-09-25): user-facing on/off toggle for the tilt.**
  `useCardMotion` now takes a `tiltEnabled: boolean` param — false skips the
  `--tilt-x`/`--tilt-y` recompute on `pointermove` entirely (the glow keeps
  tracking regardless) and immediately zeroes both vars on the toggle
  transition, so the card's existing `transition-[transform,box-shadow]` eases
  it back flat instead of freezing mid-tilt. The preference lives in
  `useUiStore` as a new `cardTiltEnabled` field (`apps/web/src/store/ui-store.ts`)
  — unlike `theme`/`drawerOpen` (in-memory only), it's persisted to
  `localStorage` (`carplates.cardTiltEnabled`, mirroring `i18n`'s
  `initialLang`/`persistLang` pattern) since this is a standing preference the
  user is actively opting out of, not per-session UI state. `CardTiltToggle.tsx`
  (a new small icon button, styled after `FavoriteButton`'s state-via-color
  pattern) renders in a `flex justify-end` strip above the `Card` in both
  `ResultCard` and `VinResult` — both components now return a `<>` fragment
  (toggle + Card) instead of the bare `Card` root that was there before.
  Also fixed a real bug surfaced while adding this: `useCardMotion`'s
  `window.matchMedia(...)` call had no guard, and jsdom (Vitest's test
  environment) doesn't implement `matchMedia` at all — every `ResultCard.test.tsx`
  test was failing with `window.matchMedia is not a function` the moment the
  hook's effect ran, undetected until this follow-up's test run because earlier
  passes only checked lint/type-check, not `pnpm test`. Fixed at the test-env
  boundary, not in app code: `apps/web/src/test/setup.ts` now polyfills
  `window.matchMedia` to always report "no preference," since a real browser
  always has the API and the gap is jsdom's, not something app code should
  defend against.

  **Follow-up (2026-09-25): text looked blurry on hover while tilted.**
  Reported specifically on the `SafetyRatings`/`EuroNcapRatings` "What do
  these numbers mean?" line — small text, and on Windows this is a known
  Chromium/Edge rendering quirk where a GPU-composited layer (which any
  non-zero `perspective()+rotateX/Y()` forces the element into) gets
  resampled at an angle, and on a display with fractional OS-level scaling
  (125%/150%, common on Windows) that resampling visibly softens small text
  — worse than the geometry alone would predict. Couldn't be reproduced
  pixel-for-pixel in the automated Chrome DevTools MCP session used to build
  this feature (that instance runs at 100% scale), so the fix applies the two
  standard, low-risk mitigations rather than a change verified against the
  exact artifact: `backface-hidden` (Tailwind's `backface-visibility: hidden`
  utility) on the `Card` in both `ResultCard` and `VinResult` — the commonly
  cited fix for "blurry content under a CSS 3D transform" — and rounding
  `--tilt-x`/`--tilt-y` to 2 decimal places in `useCardMotion` (was up to 15
  significant digits from raw float math) to stop feeding the compositor
  needless sub-hundredth-of-a-degree noise on every `pointermove`. If this
  doesn't fully resolve it, the next lever is lowering `MAX_TILT_DEG` further
  (already 10 → 5 → 1 across earlier follow-ups) — less rotation means less
  resampling — or moving the tilt off the actual text-bearing DOM entirely
  (a background-only parallax layer instead of rotating the real content),
  which would be a real design change, not a one-line fix.

  **Follow-up (2026-09-25): tilt toggle moved beside the card on wide screens.**
  It originally sat in its own `flex justify-end` row above the `Card`, which
  pushed the whole card down and added scroll for no real benefit once a
  screen was wide enough to have empty margin on both sides of the
  `max-w-2xl` column anyway. `ResultCard`/`VinResult` now wrap `Card` in a
  `relative w-full max-w-2xl` div and render `CardTiltToggle` **twice**: once
  `absolute top-3 -right-14 hidden lg:inline-flex` (floated just outside the
  card's right edge, vertically level with the header, only from the `lg`
  breakpoint up — below `1024px` there usually isn't 40-50px of true margin
  beside the card to float into), and once `absolute top-3 right-12 lg:hidden`
  as a second icon next to `FavoriteButton` inside the card itself, for
  everything narrower. Both read the same `useUiStore` selector, so they're
  never out of sync — only one is ever in the accessibility tree at a time,
  since `hidden` is `display:none`, not just visually hidden. The header rows
  in both components got `pr-20 lg:pr-8` (was a flat `pr-8`) so long
  brand/model titles don't run under the extra icon on the narrow layout.
  Verified via Chrome DevTools MCP at 1280px (toggle floats outside, card sits
  flush under the search field — no gap), 1024px (the `lg` boundary — no
  horizontal scrollbar introduced), and 500px (toggle falls back next to the
  star, title wraps cleanly instead of colliding with the icons).

- **Installable PWA + offline mode ✅ DONE (2026-09-29)** — `vite-plugin-pwa`
  (config in `apps/web/vite.config.ts`). Client-side plus one small API endpoint.

  **Service worker.** Precaches the app code (~1.8 MB) in the background after
  page load, takes control of the open page on first install, and serves
  `index.html` for page loads offline. `PwaUpdatePrompt` shows "Update / Later"
  for new versions and an offline-ready toast; persistent storage is requested
  once installed. Runtime caches are all prefixed `carplates-rt-`: brand logos,
  optimized backgrounds, and Wikimedia images (always fetched in CORS mode so
  the CSS hero background is cacheable too). **Precache gotcha:**
  `manifest.webmanifest` was listed twice, which crashed Workbox at startup —
  nothing was cached or served until fixed. PDF/DOCX libraries are split into
  `export-*` chunks and kept out of the precache (along with the PDF fonts);
  the export menu hides PDF/DOCX while offline.

  **Offline results.** The TanStack Query cache is persisted to IndexedDB
  (`lib/offline-cache.ts`, `lib/offline-storage.ts`) and trimmed on every
  write: 200 plates / 200 VINs / 1200 ratings / 200 wiki entries, 30 days,
  favorites never expire. Saved data is discarded when the shared Zod schemas
  change (so a schema change in `packages/shared` invalidates every user's
  offline copy — intended). `GET /api/stats/version` (hash of the last ingest,
  stats row count, ratings scrape times; `dataVersionResponseSchema`) marks
  saved results "out of date". `/api/stats` (~14 MB) stays online-only, as do
  photo/camera search and advanced search ("needs connection"). Local-only
  stores (history, favorites, storage size) keep working offline; deleting a
  History/Favorites entry removes its saved result unless the other list still
  has it. Sidebar shows storage used + "Clear cached images" (IndexedDB
  untouched). Offline banner, "saved copy from {date}" notice, "offline" badge
  on list rows. `LoadErrorBoundary` wraps lazy routes, sidebar, top-stats panel
  and stats map so a failed chunk load no longer blanks the app.

  **Supporting changes.** `vite-imagetools` re-encodes background photos to
  1920px WebP (34 MB → 2.3 MB). `/api/wiki` returns 1280px Wikimedia
  thumbnails (~300 KB vs. multi-MB originals), attribution still looked up
  from the original file. SPA `Cache-Control` (`spa.controller.ts`): hashed
  assets immutable for 1 year; `index.html`/`sw.js`/manifest `no-cache`; other
  static files 1 day. pnpm: `sharp` added to `allowBuilds`;
  `@vite-pwa/assets-generator` **v2** required (v1's older sharp crashed the
  build next to vite-imagetools). Icons/favicon generated from
  `public/favicon.svg`. Telemetry (only when enabled): `offline_storage`
  (daily), `offline_hit`, `pwa_installed`, `load_error`.

- **Nearby services map ✅ DONE (2026-09-29)** — collapsible section on the
  result card (`NearbyServices.tsx`, `use-nearby-location-actions.ts`,
  `lib/maps.ts`): asks for geolocation on open, handles blocked/failed/non-HTTPS
  cases with retry, and embeds a localized Google Maps search (brand-specific
  dealer search) around **rounded** coordinates (privacy). Needs no key by
  default; optional `VITE_GOOGLE_MAPS_EMBED_KEY` (`apps/web/.env`) switches to
  the official Embed API.

- **Homepage top-5 leaderboards ✅ DONE (2026-09-29)** — top 5
  makes/models/colours/regions below the homepage links, lazy-loaded and fed by
  the shared cached `/api/stats` query; shown on the homepage only (not on
  result pages).

- **Mobile UX pass ✅ DONE (2026-10-01)** — fixes from testing on a Galaxy S24 Ultra over ngrok.
  - **Layout**: mobile drawer sits below the sticky header (its first item, "Search", was hidden
    behind it); search input and `<main>` got `min-w-0` and `body` `overflow-x: clip` (the input's
    intrinsic width caused page-wide horizontal scroll and a header that stopped short); the
    homepage top-stats grid is 1 column on phones (`TopStatsPanel.tsx`); `Layout.tsx` scrolls to
    top on route-path change (not on `?section=`/`?tab=` changes, which `share-section.ts` scrolls itself).
  - **Search buttons**: image/camera/AR buttons are icon-over-label tiles on phones, inline pills
    from `sm` up; shared classes in `components/search-button-styles.ts`.
  - **"Search by image"** no longer sets `capture` on its file input → the phone's normal chooser
    (gallery / files / camera), same as desktop.
  - **"Use camera"** on touch devices (`(pointer: coarse)`) hands off to the **native camera app**
    (`<input capture="environment">`) — real lenses, optical zoom, full-resolution photo, which a
    `getUserMedia` stream can't match (verified: web zoom is digital on one lens, ≈8× cap vs. the
    native camera's 5× optical lens at 9.6×). Desktop keeps the live `CameraCaptureDialog`
    (full-screen black viewfinder + round shutter on small screens, high-res stream, `takePhoto()`
    still with canvas fallback, hardware-zoom slider via `use-camera-zoom.ts`/`CameraZoomControl.tsx`).
  - **AR scan** (`ArCameraDialog.tsx`): quality switch HD / Full HD (default) / 4K, camera picker
    when the browser exposes >1 camera (`enumerateDevices`), actual stream resolution shown,
    zoom slider (range = whatever `getCapabilities().zoom` reports — the browser's cap, not ours).
    Detector frames are downscaled to 1280px (`use-live-plate-detection.ts`) and boxes scaled back, so
    a 4K stream keeps detection fast while OCR crops stay sharp.
  - **Dev gotcha**: opening the native camera backgrounds the tab; through ngrok → Vite dev server
    the HMR socket drops and Vite reloads the page on return, losing the photo. Test camera flows
    against a production build: `pnpm build`, set `WEB_DIST_DIR=../web/dist` in `apps/api/.env`
    (read once at startup — restart the API), `ngrok http 3000`; unset it for normal dev.

- **Link previews + tab title ✅ DONE (2026-10-01)** — first-load meta for shared links, dynamic tab title.
  - **Tab title** (`hooks/useDocumentTitle.ts`): `document.title` = `"<page> · Cars UA"` and `<html lang>`
    follow the UI language. Static routes use their `nav.*` key (`ROUTE_TITLE_KEYS`, called from `App.tsx`);
    `SearchRoute` shows the searched plate/VIN as soon as the URL changes (found or not), then appends
    "Brand Model (Year)" once data loads. Typing alone never changes it.
  - **Meta tags** (`apps/api/src/spa/`): only on a **first load / deep link** (in-app navigation never hits the
    server). `/<plate>` and `/<vin>` get per-vehicle title/description/`og:*`/`twitter:*` + `noindex, follow`
    (millions of per-vehicle URLs stay out of search indexes; unfurlers still read the tags; no sitemap, so
    crawlers only reach them via external links). Static routes use `STATIC_PAGES` in `spa-text.ts`
    (ua/ru/en), rendered once per route×language and cached; unknown paths get home tags + `noindex`.
    `PreviewService` (10-min LRU) shares one lookup between the meta and the image.
  - **Language**: `?lang=ua|ru|en` picks the preview language (default `ua` — crawlers send no language).
    In-app share links (`buildShareUrl`) append the sharer's `?lang=`; opening one applies that language
    for the visit **without persisting it** (`initialLang` in `i18n/index.ts`); an explicit language
    switch rewrites the URL param (`ui-store.ts`).
  - **OG image** `GET /og/<plate|vin|default>.png` (`og.controller.ts`, `og-card.ts`): 1200×630, gradient from
    the car's registry color (`VEHICLE_COLOR_HEX`, `fallbackVehicleColor` when absent) to brand blue, all text on
    dark translucent panels so any color stays readable, plate-style box (VIN shrinks to fit), brand logo.
    **`@resvg/resvg-js` + bundled Noto Sans files** (no system fonts, no Puppeteer); in-memory LRU of 300 PNGs,
    `Cache-Control` 24h, throttled 60/min/IP; unknown keys → generic card (5-min cache). Reads fonts/logos
    from `WEB_DIST_DIR`, else `apps/web/public` (so it works with the dev API without a build).
  - **`robots.txt`**: disallows `/api/` and `/og/` only — plate/VIN pages stay crawlable so `noindex` is seen.
  - **Testing gotcha**: the meta is injected by the **API**, not Vite — `:5173` and `vite preview` never show it.
    `pnpm build`, set `WEB_DIST_DIR=../web/dist` in `apps/api/.env`, restart the API, open `localhost:3000/<plate>`
    in Incognito (an old service worker serves a cached `index.html`). Keep `PORT` at 3000 — the Vite proxy
    targets it. Covered by `spa.controller.test.ts` (no server needed).

- **Dark mode + photo/AR polish ✅ DONE (2026-10-01)** — dark theme follows the system preference, with a persisted
  toggle and a no-flash init script; brand logos made visible on dark. AR scan: pinch zoom, bigger video, overlay
  settings, "found plates" pill. Photo search: polish, stacked-plate reorder, GPS fix.

- **Fuel/CO2 follow-ups, `/safety`, result-card and search polish ✅ DONE (2026-10-02)** — the fuel design and open
  items stay in PLAN.md ("Fuel economy & emissions").
  - **Fuel/CO2**: explains WLTP/EEA/EPA with per-language wiki links; similar vehicles and `/fuel` models link to
    advanced search; cleanest/dirtiest lists expand 5 → 15 and also show on the homepage; About lists both sources.
  - **`/safety`** (`SafetyStatsRoute.tsx`): combined crash-rating stats across Euro NCAP, JNCAP, C-NCAP, KNCAP, IIHS.
    `/fuel` and `/safety` tabs are URL-addressable via `?tab=`, like `/stats ?dim=`.
  - **Stats perf**: `/api/stats` split into a light `/api/stats/top` and per-dimension `/api/stats/field/:dimension`;
    `/top` also feeds the fuel and crash-test ranking chips on the result card.
  - **Result card**: collapsible basic data; share deep links for basic, emissions and nearby sections; wiki hero
    image reserves its height with a skeleton; tilt toggle and animated vehicle icon hidden on mobile; globe icon on
    the official-site link.
  - **Search page**: "+" advanced toggle, inline clear icon, collapsible/consolidated photo warnings, animated
    notices, clearer list labels, shared quick-links footer.
  - **Brand logos**: 38 more (ZEEKR, JAC, FAW, TATA, МАЗ, GMC, …) in `packages/shared/src/brandLogo.ts`;
    Favorites/History rows show the logo (`brandFromLabel` recovers the brand from the stored label).
  - **Car export** (docx/pdf/md): Emissions section, Wikipedia lead image and brand logo; filename
    `brand_model_year_plate_vin_YYYYMMDDHHmmss`.

- **Year-aware hero image + kind placeholder ✅ DONE (2026-10-02)**
  - **API** (`/api/wiki`, `commons-image.ts`): searches Wikimedia Commons for "<brand> <model>" + model year and ranks
    results (landscape jpeg, standalone year, exterior over detail shots), so an older car gets its own generation's
    photo instead of the article's newest lead image; falls back to the lead image. Accepts `?year=` and
    `?source=commons|wiki`; the default is the `WIKI_IMAGE_SOURCE` env var (`commons`). An article whose title lacks
    the model counts as not found (free-text search once returned a person's article for "SCHMITZ S 01").
  - **Web**: with no photo, the hero slot shows a greyscale, blurred per-kind photo (`VehicleKindPlaceholder.tsx`)
    with the kind name and "No photo available"; special/undetermined reuse the specialized photo. Runtime-cached,
    not precached. `pnpm --filter scripts build:kind-images` (sharp) turns `assets-src/kind/*.jpg` into
    `public/kind/*.webp` (8.3 MB → 1.3 MB) — rerun after changing a source photo.

- **VIN decode overview + plate-card split ✅ DONE (2026-10-02)** — the VIN view is no longer a flat NHTSA key/value
  list; code in `apps/web/src/components/vin/`, pure logic (parsing, grouping, formatting) in `vin/helpers.ts` with
  tests in `helpers.test.ts`. No API or schema change — everything keys off NHTSA's stable English variable names.
  - **Tabs** (`VinDecodeTabs.tsx`): _Overview_ (default) | _Raw data_ (the old `VinDecodeFields` list, unfiltered).
    Used by the VIN page and by the plate card's VIN section.
  - **Overview**: decoder status chip/banner (Error Code 0 vs. not) · `VinSegments` (WMI/VDS/check digit/year/plant/serial,
    hover/tap explains each, year/make/plant filled from the decode; model-year letter resolved against NHTSA's
    `Model Year`) · headline · `VinCarSchematic` (top-down SVG: seats, drive axles, front/side/curtain/knee airbags,
    TPMS direct vs. indirect, doors; toggleable layers; seat rows inferred when the decode lacks them and says so) ·
    `VinMotorcycleSchematic` · `VinEngineCard` (cylinder glyph, hp/kW, gauges, GVWR class scale) · `VinOriginCard`
    (flag emoji, plant, map link) · `VinAssists` (ABS/ESC/… chips, standard vs. optional) · `VinDetails`.
  - **Which diagram**: `vehicleShape()` — car/MPV/truck → car plan, but only if the decode carries real equipment data
    (`hasCarSchematicData`); motorcycle → own diagram; bus/trailer/other → none.
  - **Details**: grouped (identity/body/engine/safety/manufacturing/other), plate-style Show/Hide toggles with "(N)",
    engine + safety open by default, "Not Applicable" and decoder bookkeeping rows always hidden in Overview, ❓ field
    explanations (`field-info.ts` → `vin.info.*`), click-to-copy values, tidied numbers (`146.4569…` → `146.5 cu in`).
  - **Plate card**: the old combined "Registration / VIN history" section is now two `VinToggleSection`s —
    _Registration history_ (plate + VIN timelines, `?section=history`) and _VIN decode_ (`?section=vin`, new share
    section). The VIN query runs when either is opened. On the VIN page the registry timeline is collapsed by default.
  - VIN card also shows the animated brand watermark; Favorites/History routes widened to `max-w-2xl` to match the card.
  - Strings in ua/ru/en. Raw-tab labels (NHTSA variable names) stay English for now.

- **Reviews & test drives follow-ups ✅ DONE (2026-10-03)** — on top of the infocar catalog (PLAN.md "Car reviews"):
  year-filtered owner-reviews link (`yearUrl`, `?y1=&y2=&sort=0`), version list over the year..year+1 window,
  much broader registry-model -> infocar-slug matching plus `infocarBrandSlug` (mercedes/ssang-yong/vaz aliases) in
  `packages/shared/src/infocarLookup.ts`; section ❓ info, 🔗 share (`?section=reviews`), infocar and DRIVE2 logos
  in `apps/web`; Auto-Blog dropped. Match-rate numbers and the hidden watermark experiment are in PLAN.md.

- **Regionless plates: legacy codes + DІ/ЕD series ✅ DONE (2026-10-03)** — scan of `current_registration` (16.7M rows)
  for plates `regionName` couldn't place: 68k `LLDDDDLL` with an unknown prefix (63k `DІ`, 4.3k `ОО`, 241 `ЕD`, 51 `ІІ`,
  ~20 noise), 1.3M legacy digits-first (`11АА1234`) and ~80k other shapes (6 digits, temporary/transit, junk).
  - `packages/shared/src/regions.ts`: `LEGACY_REGIONS` (numeric codes 01–27 → oblast, each checked against the
    modal `dep` of that code — 25 = Чернігів, 26 = Чернівці, not alphabetical; stray 34/50 stay unmapped). `regionName`
    falls back to it for the digits-first shape only; `platePrefixesForRegion` includes the codes (region search).
    `REGIONS` itself stays letters-only (`seed.ts` builds synthetic plates from its keys).
  - `PLATE_SERIES` + `plateSeries()`: `DІ` (Latin D + Cyrillic І) = re-registration via Diia, `ЕD` = via the MIA Driver's
    Cabinet (ГСЦ МВС, 2026-01-20; hsc.gov.ua blocks scrapers — details from search summaries). The letters encode the service
    channel, not a region. `ОО`/`ІІ` meaning unknown — they get the generic explanation.
  - `migrations/0022_legacy_plate_regions.sql` adds the 27 codes to `plate_regions` → `stats_by_region*` count the
    legacy plates after `pnpm db:refresh-stats` (~10 min on the full data). Known gap: odd shapes starting 01–27
    (`03ВZY191`) are counted by stats/search but show no region on the plate page.
  - `apps/web`: `lib/plate-region.ts` + `NoRegionBadge` (❓ `InfoPopover`: what Diia / Driver's Cabinet are, or the generic
    reasons — temporary/transit, foreign, data noise) on the result card and not-found panel; timeline and exports use
    `plateRegionLabel`. Strings `result.series.*` / `result.noRegion.*` in ua/ru/en. Changing nothing in the Zod
    schemas, so offline caches stay valid.

### Plate image recognition (camera/upload) — Plate Recognizer cloud ✅ DONE (2026-09-22)

v1 idea (camera/upload → platerecognizer.com via a proxy) implemented for
real, ahead of Phases 2/3: `apps/api/src/recognize/` — `POST
/api/recognize/plate/cloud` proxies Plate Recognizer's Snapshot API
(`guides.platerecognizer.com/docs/snapshot/getting-started`) via
`@fastify/multipart`, gated by `plateRecognizerCloudEnabled(env)` (inert
without `PLATE_RECOGNIZER_CLOUD_TOKEN`) and a per-process monthly request
budget (`PLATE_RECOGNIZER_MONTHLY_BUDGET`, resets on the 1st — revisit with
Redis/DB persistence once there's more than one API process). Web:
`CameraCaptureDialog` + `CameraSearchButton` + `PhotoSearchButton`
(`SearchField.tsx`), client-side image shrink (`lib/image.ts`) before upload,
`use-plate-recognition.ts` navigates to the top candidate's plate result on
success. **On-premise SDK ruled out** — same per-lookup licensing as the
cloud API (no cost win) for photos we're already comfortable sending to
Plate Recognizer's cloud; not pursuing it.

### Own ALPR model — models, step 1 (single-shot OCR service), tiled detection, photo viewer ✅ DONE (2026-09-27 … 10-01)

Moved from PLAN.md's "Own ALPR model + AR overlay" (2026-10-05). Steps 2-4 (live detection, AR overlay, polish) and the
hard-image TODOs stay in PLAN.md.

**Models — researched and verified 2026-09-27 by actually building and
running the container, not assumed from memory.**
[ankandrew/fast-alpr](https://github.com/ankandrew/fast-alpr) (MIT) wraps
[open-image-models](https://github.com/ankandrew/open-image-models) (detector
`yolo-v9-t-384-license-plate-end2end`, MIT) and
[fast-plate-ocr](https://github.com/ankandrew/fast-plate-ocr) (OCR
`cct-xs-v2-global-model`, MIT) — all ONNX Runtime, CPU-only (matches the
Phase 4 VPS's no-GPU sizing, see its "VPS sizing" table). An initial
Ultralytics/AGPL licensing worry (network-copyleft on a self-hosted service)
turned out **moot** — nothing in this chain touches Ultralytics code, it's a
clean MIT stack end to end. Ukraine's plate format (2 letters + 4 digits + 2
letters, only 12 fixed Latin-lookalike letters — `packages/shared/src/plate.ts`)
needs **no Cyrillic OCR and no custom training** for a first cut — a generic
global OCR model reads plain Latin/Roman characters directly into the
existing `repairOcrPlate`/`normalizePlate` pipeline unchanged. **Not yet
verified:** real-world accuracy against actual Ukrainian plate photos — only
tested so far against fast-alpr's own bundled sample image (US-style plate).
Do that before trusting accuracy, and before investing in steps 2-4.

**Step 1 — own-model OCR service, single-shot ✅ DONE (2026-09-27).** Ships
as an automatically-preferred alternative to the Plate Recognizer cloud call,
inside the _existing_ camera/upload flow — validates the model with zero AR
complexity in the same change.

- `services/alpr/` (new top-level dir, deliberately **outside** the pnpm
  workspace — it's Python, not in `pnpm-workspace.yaml`'s globs): `app.py`
  (FastAPI, `POST /recognize` + `GET /healthz`), `requirements.txt`
  (`fast-alpr[onnx]` — `[onnx]` is the CPU extra; `onnx-gpu`/`onnx-openvino`/
  `onnx-directml`/`onnx-qnn` exist if a future deploy target has different
  hardware), `warmup.py` (run once at Docker build time so the ~11 MB of ONNX
  weights bake into the image layer — the running container needs **no
  runtime network access**, matching the "always free, no external
  dependency" goal), `Dockerfile` (`python:3.12-slim` + `libgl1`/
  `libglib2.0-0`, which headless OpenCV needs even for CPU-only inference).
- `infra/docker-compose.alpr.yml` — a separate compose file from
  `docker-compose.yml` (Postgres only), so a dev who just wants the DB isn't
  forced to build the ML image. New root `package.json` scripts:
  `alpr:build` / `alpr:up` / `alpr:down`.
- `apps/api/src/recognize/local-recognize.service.ts` — same contract as
  `cloud-recognize.service.ts` (`recognize(image) => PlateRecognizeResponse`),
  POSTs to `${ALPR_LOCAL_URL}/recognize`, reuses `mapPlateReaderResults`
  unchanged — the Python service's `{results:[{plate,score}]}` response
  shape was deliberately built to match `PlateReaderResponse` exactly, so no
  mapping code needed duplicating. New `POST /api/recognize/plate/local`
  route on the existing `RecognizeController`, throttled looser than cloud
  (30/60s vs. 6/60s — no per-call cost to protect against here). New
  `ALPR_LOCAL_URL` in `env.ts` (optional; unset → 503, same
  inert-unless-configured pattern as `PLATE_RECOGNIZER_CLOUD_TOKEN`/
  `PIXABAY_API_KEY`). **Not added to `apps/api/.env.example`** — that file is
  in Claude's deny-list (unreadable/uneditable this session); add
  `ALPR_LOCAL_URL=http://localhost:8088` there by hand.
- Web: `recognizePlate()` (`apps/web/src/lib/api.ts`) calls only
  `/api/recognize/plate/local`. **Cloud fallback removed (2026-09-30)** — it
  originally fell back to `/cloud` on a 503/network error; now a down
  container just fails the call. The `/cloud` API route is kept but unused by
  the web app. No other web changes — `CameraCaptureDialog.tsx`/
  `use-plate-recognition.ts` are untouched.
- **Verified end-to-end 2026-09-27, for real, not just unit tests:**
  `pnpm alpr:build` was actually run — build log confirms real ONNX weights
  downloaded (`yolo-v9-t-384-license-plate-end2end`,
  `cct-xs-v2-global-model`), not placeholders. The built container was
  started (`pnpm alpr:up`) and hit directly with fast-alpr's own bundled
  sample plate image: `GET /healthz` → `200 {"status":"ok"}`,
  `POST /recognize` → `200 {"results":[{"plate":"5AU5341","score":0.999...}]}`
  — a correct detect+read. `local-recognize.service.test.ts` +
  `local-recognize.service.disabled.test.ts` (mocked fetch, mirroring the
  existing cloud test pair exactly) plus `pnpm type-check`/`pnpm lint` on
  every touched package all pass. **Not exercised:** a full running
  `apps/api` process calling the live container over HTTP end-to-end — the
  unit tests (NestJS-side mapping/error-handling) and the direct container
  test above (Python-side detection/OCR) already cover both halves of the
  chain independently, so this was judged sufficient for step 1; still worth
  doing once picking up step 2 or 3 for real confidence.

**Tiled detection (2026-09-30).** The 384px detector missed small plates in
wide photos (two plates ≈3.5% of frame width → ~13px after letterbox; only one
was read). `services/alpr/app.py` now runs the full frame plus overlapping
fixed-size 640px tiles (25% overlap, capped at 24 tiles by growing the tile;
frames ≥768px only) and merges duplicate boxes by overlap, keeping the most
confident detection. A first fraction-based 2×2 grid was too weak for plates
~1.5% of frame width (parking-lot photos). Web upload cap raised
1600→3200px / 0.9→2.5 MB (`lib/image.ts`; API limit is 4 MB) so tiles keep
real pixels. Exercised against the rebuilt container on the 88-photo eval set
(2026-10-01); `DSC_0098.JPG` still reads both plates.

**Small-frame upscale retry (2026-10-29).** A 447×543 video screenshot of a bus
(plate ≈50px wide) got "No plate found": frames <768px are never tiled and the
full-frame detector missed it (it found the plate on a tight crop at ~0.7). Now
`_predict_tiled` retries a frame that read nothing upscaled (long side →1600, max
3×; 2× still found nothing) so the 640px tiles apply. Retry only, not always:
upscaling every small frame added junk reads (`TOURISM`, `NJUPQ`) and unsettled a
stacked plate (`ua_kaeo3881` 0.835→0.598). The bus plate now reads `BC1552PT` at
0.998; all 90 eval photos give identical reads.

**Photo viewer + limits hint (2026-09-30).** Uploaded-photo preview is now
`object-contain` (whole image, not a cropped strip) and opens a full-screen
`PhotoZoomDialog` (wheel zoom toward cursor, drag/arrow pan, `+`/`−`/`0`,
double-click, Esc; no pinch gesture yet). `SearchField` shows a
`recognize.photoTips` line (formats, the `MAX_DIMENSION` downscale, what
tends to be missed) and a 413 error key. Plate boxes are drawn on the
thumbnail and viewer (`PhotoPlateBoxes`, hideable in the viewer). **Not yet:**
rotating the photo, pinch-zoom on touch.

### Background layers ✅ DONE (2026-10-04; extended 2026-10-05)

header layers button on **every page** (hidden offline), session-only (`live-background-store`; routing never changes the
picked layer — click opens the panel, a press outside/Esc closes it). Modes: photos (default) · Google Maps embed (view captured when the
map is picked: the plate region's capital (`REGION_CENTERS`, zoom 13) on a result page, else all of Ukraine; picking it again re-pins) ·
three YouTube live-stream layers (`LIVE_STREAMS` / `DEFAULT_STREAMS` in `lib/live-background.ts`, one selector each, 480×270 player scaled up =
low quality): 🌍 earth (NASA ISS ×2) · 🚦 traffic (10 street/traffic-cam streams: Brazil, France, Taiwan, Spain, USA) · 🏙️ city (Taiwan).
**Poor-connection guard** (`usePoorConnection`, Network Information API, Chromium-only): on data-saver or ≤3G the stream buttons are
disabled with a hint and an active stream layer falls back to the photos, resuming by itself when the link improves. Lazy-loaded
(`LiveBackground`, `LayersPanel`). Advanced search also embeds an OSM view of the chosen region (`RegionMap`).
Researched dead ends: **live traffic** — Google/Waze switched it off in Ukraine (Waze works abroad, e.g. Warsaw, but
only congestion + reports, nothing moves); **moving vehicles** — travic.app, eway, lad.lviv.ua send
`X-Frame-Options` (not embeddable), city.dozor.tech is empty until a route is picked, citybus.in.ua is an app
landing page. Open: (a) Lviv publishes free GTFS-Realtime vehicle positions
(`track.ua-gis.com/gtfs/lviv/vehicle_position`, ~11 s; licence unchecked) — an API proxy + lazy Leaflet map would
give real moving public transport for Львів only; (b) YouTube streams can be retired or embed-blocked — swap ids in
`EARTH_STREAMS`.

### Car reviews, videos, owner stories, press, 3D & 360° ✅ MOSTLY DONE (2026-10-03 … 10-05)

Moved from PLAN.md's "Car reviews (text) then YouTube" (2026-10-05). Everything below is built and the data is committed as
`scripts/seed-data/*.csv.gz` (all loaded by `pnpm ingest:ratings:csv`). Remaining work (YouTube fallback for models with no
video — daily runs and lookup integration, motorcycles, browser/measurement checks) stays in PLAN.md.

| Source                                           | Table / migration         | Committed seed                | Lookup (`packages/shared`) | Rows                    |
| ------------------------------------------------ | ------------------------- | ----------------------------- | -------------------------- | ----------------------- |
| infocar.ua catalog (test drives + owner reviews) | `infocar_versions` · 0020 | `infocar-versions.csv.gz`     | `infocarLookup`            | 5,546                   |
| infocar.ua videos (YouTube ids)                  | `car_videos` · 0023, 0024 | `infocar-videos.csv.gz`       | `videoLookup`              | 3,739                   |
| e-drive.com.ua owner posts                       | `owner_posts` · 0025      | `edrive-posts.csv.gz`         | `ownerPostLookup`          | 62,598 (99 makes)       |
| Sketchfab 3D models                              | `car_models_3d` · 0026    | `sketchfab-models.csv.gz`     | `model3dLookup`            | 7.8k (1.1k make/models) |
| TopGear UK reviews                               | `topgear_reviews` · 0027  | `topgear-reviews.csv.gz`      | `topgearLookup`            | 1,032                   |
| CarShow360 360° galleries                        | `car_models_360` · 0028   | `carshow360-galleries.csv.gz` | `model360Lookup`           | 1,393                   |
| itc.ua + mezha.ua test drives                    | `press_reviews` · 0029    | `press-reviews.csv.gz`        | `pressLookup`              | ~310 articles           |

UI: one "Reviews, videos & owner stories" toggle in `ReviewLinks` with `SourceGroup` subsections (infocar.ua, ITC.ua, Mezha,
e-drive.com.ua, TopGear, other sites), each list 5 rows then "Show N more"; every source renders as the same hover row; videos
in their own 🎬 toggle (`VideoReviews`, `?section=videos`); 🧊 3D view / 🔄 360° view chips with lazy modals. Data is shown as
links + facts only (no scraped article text). Share/deep-link sections: `?section=reviews|videos|model3d`.

#### Step 0 — link-only helper (shipped 2026-10-03)

**Step 0 — shipped (2026-10-03): link-only helper, no fetching.**
`reviewLinks(brand, model)` in `packages/shared/src/reviewLinks.ts` returns each site's
own page/search (URL patterns opened and confirmed 2026-10-03): infocar
`/test-drive/<brand>/<model>/` + `/reviews/<brand>/<model>/` (brand page when the model
isn't a plain-Latin slug), auto-blog `/uk/?s=`, drive2 `/search?text=` tagged `ru`.
**Superseded by Step 1:** the infocar links now come from the crawled catalog, the UI block is live,
and the guessed infocar URLs described here were removed. avtoporadnyk (no working search) and nv.ua
(403, `/search` disallowed) are left out; drive2 model pages need a numeric id so can't
be built from a name. No year (no verified year/generation URL). Known gap: an infocar
model slug the registry text doesn't match is a dead link → curate a verified
(brand, model) list if common. Nothing is crawled or stored. UI: `ReviewLinks.tsx`, a collapsed "Reviews & test drives"
section in `ResultCard` (between photos and nearby services; `rel="noopener noreferrer
nofollow"`, "RU" chip on drive2). No share-button/`?section=` deep link yet. Per-model
direct paths (infocar `/test-drive/<brand>/…`, drive2 `/cars/<brand>/…`) are
deliberately not guessed — verify in a browser before adding any. autoarmor dropped.

#### Step 1 — infocar catalog ingest (shipped 2026-10-03)

**Step 1 — infocar catalog ingest (shipped 2026-10-03; match-rate measurement left)**

**Status (2026-10-03): shipped, except the match-rate measurement.** Built: migration `0020_infocar_versions.sql` +
Drizzle table; `scripts/src/infocar-parse.ts`, `infocar-robots.ts`, `infocar.ts` (+ tests on the saved pages in
`scripts/src/fixtures/infocar/` — raw windows-1251, `-text` in `.gitattributes`, prettier-ignored); `pnpm ingest:infocar
[-- --brand kia --limit N --dry-run --refresh]`, `ingest:infocar:csv` (also in `ingest:ratings:csv`),
`export:infocar:csv`; `infocarLookup` in `packages/shared`; `GET /api/reviews?brand=&model=&year=`
(`apps/api/src/reviews/`, `reviewsResponseSchema`); web: `reviewsQuery` + a `reviews` offline-cache group (cap 400),
`ReviewLinks.tsx` un-hidden in `ResultCard` (fetches when the section is opened) with `InfocarReviewRows.tsx`. The
guessed infocar URLs were removed from `reviewLinks` (the drive2 search remains; auto-blog was dropped later).

**First full crawl:** 153 brands (88 with test drives) → 5546 rows. Reviews: 1363 models / 1171 versions; test drives:
1152 models / 1860 versions; 1681 model rows have no version cards (they link to the model page); every version has a
year range; zero crawl failures. Committed `seed-data/infocar-versions.csv.gz` (85 KB).

**Follow-ups (2026-10-03, after the first crawl) — done:**

- Year-filtered owner-reviews link: `yearUrl` on `InfocarMatch` = model page + `?y1=<year>&y2=<year+1>&sort=0` (y2
  capped at the current year); only the reviews tree has the filter (test-drive pages ignore it). The version list
  now includes every version overlapping year..year+1, ones covering the year first.
- Model matching (`infocarLookup.ts`): punctuation squashed (`CEE'D` -> `ceed`), BMW trims -> `N-series`, Mercedes
  `E 200` -> `e-class` (`ML` -> `m-class`), leading-word / lone-word / shortened-factory-code matches, a few aliases
  (VW CC/Beetle/e-Golf, Pajero, Forte). `infocarBrandSlug` maps mercedes-benz->mercedes, ssangyong->ssang-yong,
  lada->vaz (used by the lookup and `ReviewsService`; before this Mercedes/ВАЗ/SsangYong never matched).
- **Match-rate measurement** (top 800 registry (brand, model) pairs, ~12.2M rows, owner-reviews tree, year 2013):
  brand-page-only fallbacks 856k -> 441k, unknown-brand 1.8M -> 351k. What is left is mostly not in the catalog
  (ЗАЗ/ГАЗ/DAF/Geely/Lifan/КАМАЗ variants, some Tesla/Audi/Volvo/Dodge models only in the other tree). Next lever if
  wanted: per-model aliases for the remaining high-volume misses; the throwaway eval script was deleted (dump
  `infocar_versions` + top pairs via `docker exec … psql` and run `infocarLookup` over them to redo it).
- UI: ❓ section info + 🔗 share button (`?section=reviews`, new `ShareSection`), infocar logo (`public/icons/infocar.png`)
  beside the Infocar labels, DRIVE2 logo (`public/icons/drive2.png`). A large faint infocar watermark behind the
  Infocar block was tried and **hidden on request** (left-aligned, 224px, 10% opacity) — re-add in `ReviewLinks.tsx`
  if wanted. Auto-Blog removed from `reviewLinks` (irrelevant search results); drive2 stays link-only.
- **Not verified end to end in a browser** — covered by unit tests (shared lookup, helpers, reviews service); open
  ВС6743РН (Kia Ceed 2012) and ВС4170МІ (BMW 328, 2013) and expand "Reviews & test drives" to confirm.

Facts found while parsing: the `/test-drive/` page lists only ~15 brands + a numeric-id `<select>`, so **brands come
from `reviews/marks.html`** (153) and each is tried in both trees (404 → skipped); marks has no Russian/Soviet section
markup — `is_ru` is the second alphabetical run (the list is sorted by display name, so slugs wobble: only a big
first-letter drop counts); version-card `title` attrs say "Отзывы про …" in both trees (copy-paste) — name/years are
read from the card's `<span>`s; a model with no carousel gets just its model row. **infocar never writes an open-ended
range** — a model still in production ends at the current year (max `year_to` 2026), so the lookup's
`null year_to = current year` rule is only a safety net.

Goal: crawl infocar's whole brand → model → version tree once and store, per version, the
name, year range and URL, so a car (brand, model, year) links to its exact generation page
(e.g. KIA CEED 2019 → "Ceed 2018–2021"). Facts + links only — no article text. Other sites
(avtoporadnyk, auto-blog, drive2, driver.top, nv.ua) come later as separate adapters.

Verified structure (2026-10-03, via browser screenshots + page fetches):

- `https://www.infocar.ua/test-drive/` — brand list ("Оберіть марку"/50+ brands).
- `https://www.infocar.ua/test-drive/<brand>/` — "Оберіть модель KIA": model links
  `/test-drive/<brand>/<model>/` (kia: avella … venga, 31 models).
- `https://www.infocar.ua/test-drive/<brand>/<model>/` — "Оберіть версію KIA Ceed": a
  carousel (arrows) of version cards: name ("Ceed", "Ceed GT", "Ceed SW", "ProCeed", …) +
  year range ("2018 - 2021") + link to a version page on a **per-model subdomain with a
  numeric id**: `//kia-ceed.infocar.ua/test_ceed_id5550.html` (protocol-relative `//`).
  Ceed has 17 versions. The same page also lists test-drive articles
  (`/test-drive/kia/ceed/<id>.html`), paginated `./page_2.html`…`page_7.html` — not needed
  for the catalog. Owner reviews live in a parallel tree `/reviews/<brand>/<model>/`
  (`//skoda-octavia.infocar.ua/review_octavia-a7_id5028.html`) — a possible second pass.
- Pages appeared windows-1251 in one fetch tool (garbled Cyrillic) — **check the response
  charset/headers and decode accordingly**; don't assume UTF-8.
- robots.txt: `Disallow` `/*?`, `/fav/`, `/search.html`, `/reviews/add/`, `/forum/`, `/account/`,
  `/new_export/`; `BUbiNG` fully blocked; no crawl-delay, no sitemap. Catalog paths are
  allowed. Fetch plain URLs only (no query strings), ≤1 req/s, honest User-Agent (no
  personal email in it), respect robots.txt at runtime.
- Volume estimate (unmeasured): ~50 brands + ~600 models ≈ 650 requests ≈ 11 min at 1 req/s.
  **Both trees below double that (~22 min), still one run.**
  **Second tree — owner reviews (same ingest, `tree = 'reviews'`)**, verified 2026-10-03:

- `https://www.infocar.ua/reviews/marks.html` — all brands, alphabetical, **with review
  counts** (Acura 37, Audi 312, Hyundai 914, Ford 906, …); sections "international" and
  "Russian/Soviet" (ВАЗ, ГАЗ, ЗАЗ, УАЗ …) — store both, tag the latter.
- `https://www.infocar.ua/reviews/<brand>/` — models with **review counts** and a brand
  average (KIA: 4.5★ from 858 reviews; Sportage 169, Ceed 123, Rio 102 …).
- `https://www.infocar.ua/reviews/<brand>/<model>/` — "Оберіть версію KIA Ceed": version
  cards **with their own year ranges that differ from the test-drive tree** (reviews: Ceed
  2018–2021, 2015–2018, 2012–2015, 2009–2012, 2006–2009, ProCeed 2019–2021, XCeed 2019–2022;
  test-drive tree has 17 versions incl. GT/SW). Version hrefs are on per-model subdomains
  (`//skoda-octavia.infocar.ua/review_octavia-a7_id5028.html` is a single review). **Not
  captured by the page fetcher — read the real version-card hrefs from raw HTML.**
- Same page: model average rating + review count, a list of reviews (title "KIA Ceed 2020",
  engine, gearbox, mileage, per-review rating, pagination `page_N`), and a **"Рік виготовлення
  від … до …" filter** (years 2007–2020 in the dropdown, sort "спочатку з фото") — a GET form
  whose real parameter names are **unverified** (read them from the form markup / DevTools).
  `robots.txt` disallows `/*?`, so **never crawl filter URLs**; but a plain link for a user
  to `…/reviews/kia/ceed/?<year params>` is fine and gives "reviews of this car's year" —
  build it only after the param names are confirmed, and keep the version-card link as the
  fallback (works without the filter).
- Store per model: `review_count`, `avg_rating` (facts, shown in the UI as "Ceed — 123
  reviews, 4.5★"). Do **not** store review text/authors (copyright, personal data).

Build:

1. `scripts/src/infocar.ts` (style of `euroncap.ts`/`kncap.ts`): `pnpm ingest:infocar`
   (crawl, cache raw HTML in `scripts/.data/infocar/`, `--refresh` to re-fetch, `--limit`/
   `--brand` for trial runs, `--dry-run`), `ingest:infocar:csv` / `export:infocar:csv`
   (committed gz CSV in `seed-data/`, like the ratings). Parsing as pure functions in a
   `scripts/src/infocar-parse.ts` with saved-HTML fixture tests (brand list, model list,
   version cards). Version cards: normalise `//` URLs to `https://`, parse "2018 - 2021" →
   `year_from`/`year_to` (open-ended/"н.в." ranges → null `year_to`; check how infocar writes
   current models).
2. Migration `NNNN_infocar_versions.sql`: `registry.infocar_versions` — `tree`
   (`test_drive`|`reviews`), `brand_slug`, `model_slug`, `model_name`, `version_name`,
   `year_from`, `year_to`, `url` (UNIQUE), `review_count` + `avg_rating` (model-level,
   reviews tree only, null otherwise), `fetched_at`. Index (brand_slug, model_slug, year_from). Add the CSV load to
   `ingest:ratings:csv`/`ingest:all`. Zod schema + types in `packages/shared`.
3. Lookup (pure, in `packages/shared`, tested): brand via `brandSlug`; model by slug match
   (registry model text is free-form: try full slug, then first token; infocar slugs like
   `enyaq-iv`, `ev6`); versions whose `year_from ≤ year ≤ year_to` (ranges overlap at the
   edges — return all); prefer the version whose name equals the registry model (`CEED SW`),
   else the plain one; fallbacks: model page → brand page → nothing. Never emit a URL not in
   the catalog (this is the dead-link fix for `reviewLinks`).
4. API `GET /api/reviews?brand=&model=&year=` (Zod, no logic in the controller, explicit
   `@Inject`) returns, per tree, the matching version link(s), the model link and the
   review count/avg rating; add to the persisted-cache rules in `lib/offline-cache.ts`.
   Then un-hide `ReviewLinks.tsx` in `ResultCard.tsx`: two infocar rows — test drive
   (version name + years) and owner reviews ("123 reviews, 4.5★", version link, plus the
   year-filtered link once its params are confirmed).
5. Measure after the first real run: brands/models/versions counts, and the match rate of
   registry (brand, model, year) top combos against the catalog; list the misses.

#### Step 2 — infocar videos: build notes (2026-10-03)

**Step 2 status (2026-10-03): built; full crawl not run yet.** Done: migration `0023_car_videos.sql` + `carVideos` table;
`scripts/src/infocar-video-parse.ts` (+ tests on `fixtures/infocar/video-kia.html`, `video-19231.html`);
`infocar-fetch.ts` (fetch/cache/robots helpers extracted from `infocar.ts`); `pnpm ingest:infocar:videos [-- --brand kia
--max-pages N --limit N --dry-run --refresh]` + `:csv`/`export:…:csv` (CSV `seed-data/infocar-videos.csv.gz` not yet
created). Findings: video pages expose the YouTube id (`iframe` embed) and the model via `link[rel=canonical]`
(`https://kia-stonic.infocar.ua/video19231_stonic_id7412.html`) — so even generic titles ("Готовий до будь-яких
завдань") get a model; year only from titles (rare). The RSS feed has just the latest 20 (incremental use only). Trial
run KIA page 1: 10/10 videos got id + model + date + duration. **API + UI done (same day):** `videoLookup` in `packages/shared` (model slug via `infocarLookup`'s candidates, plus
variant slugs like `superb-combi`; year-in-title first, then newest; max 6), `videos[]` on `GET /api/reviews`
(`ReviewsService` reads `car_videos`), `VideoReviews.tsx` under `ReviewLinks` in `ResultCard` (shares the reviews
query, hidden when empty, thumbnail → `youtube-nocookie` iframe only on click). Test data: 6 brands × 2 pages (119
videos) in the local DB. **Year filter:** the video page's canonical `…_id7347.html` is infocar's generation id = the catalog version page
`test_rav4_id7347.html` (RAV4 2026), stored as `car_videos.generation_id` (migration 0024); `videoLookup` maps it to the
generation's year range via the catalog rows, so a 2017 RAV4 gets 2015-2018 videos only. No generation in the catalog →
title year within ±3 of the car's year, or no title year, ranked after exact-generation videos. UI toggle now has ❓ info,
animated open, and plays in `YouTubeModal`. **Left:** full crawl (one request per listing page + per video, hours at 1 req/s — run
`ingest:infocar:videos`, then `export:infocar:videos:csv`), YouTube API enrichment (optional), add the CSV load to
`ingest:ratings:csv`, check the strip in a browser (e.g. a Skoda Superb or Toyota RAV4 plate). UI since merged: videos now sit in the single "Reviews, videos & owner stories" toggle under an infocar.ua heading (Step 2b).

_Update 2026-10-04: the full crawl ran — 153 brands, 3,739 videos; CSV committed; of the "Left" list above only the optional YouTube API enrichment and a browser check remain (see PLAN.md)._

#### Step 2 — infocar videos: verified sources and design (2026-10-03)

**Step 2 — infocar videos (YouTube channel + infocar's own `/video/` section), after Step 1**

Goal: videos linked to specific cars, with a relation to the infocar catalog from Step 1
(same brand/model/version rows). Channel: `youtube.com/@InfoCarUa` as given; infocar.ua links
`youtube.com/infocartv` / `/user/infocartv` — **confirm they are the same channel** (channel id
via `channels.list?forHandle=InfoCarUa` and `forUsername=infocartv`) before ingesting. The
YouTube page itself couldn't be read by the page fetcher (JS-rendered, returned only the
footer), so subscriber/video counts and title style are **unmeasured**.

Two complementary sources (verified 2026-10-03 on the infocar side):

- **infocar `/video/`** — videos are organised by **category** (`/video/test-drive/`,
  `/video/infocar/`, `/video/chtopochem/`, moto, pranks, crashes …) and by **brand**
  (`/video/<brand>/`, 100+ brands: volvo, toyota, porsche …); single video
  `/video/<id>.html` (e.g. `19259.html`); `/video/all/`; **RSS `/rss/video.php`**. This is
  infocar's own brand tagging, i.e. the car relation for free. Check whether a video page
  exposes the YouTube id (embed/`data-` attr/iframe `src`) — if so that's the join key.
  robots.txt does not disallow `/video/` (only `/*?`, forum, account … — re-read at runtime).
- **YouTube Data API v3** (needs `GOOGLE_API_KEY` — **already added to `apps/api/.env` by the
  user, 2026-10-03; free, no paid plan, 10,000 units/day quota; not yet tested against the
  API; make sure "YouTube Data API v3" is enabled in that Cloud project and the key is
  restricted to it**) — authoritative metadata for the channel:
  `channels.list` (1 unit) → uploads playlist id → `playlistItems.list`, 50 per page, 1 unit
  per page → `videos.list` for details, 1 unit per ≤50 ids. A whole channel of a few thousand
  videos costs on the order of 100-200 units — far below the 10,000/day default; `search.list`
  (100 units, ~100 searches/day) is **not needed** for a single channel. Store `youtube_id`
  (permanent) and refresh title/thumb/views at least every 30 days (YouTube ToS: non-authorized
  data ≤30 days); embed with the standard player/oEmbed; no HTML/transcript scraping.

Ordering: do the **infocar `/video/` + `/rss/video.php` pass first** (no key; brand/category/
article relation, YouTube id if exposed), then use the API only to fill in what that pass
lacks (duration, views, exact publish date, videos not on `/video/`). YouTube's own RSS
(`feeds/videos.xml?channel_id=UC…`, no key) only returns the latest ~15 — fine for
incremental refresh, not for the back catalogue.

#### Step 2b — e-drive owner posts (e-drive.com.ua)

**Built 2026-10-03; full crawl run 2026-10-04 (62,598 posts / 99 makes), CSV committed.** e-drive is a car-owner social
network (user logbook posts: repairs, service, accessories — not editorial reviews), shown as the "e-drive.com.ua"
subsection of the text reviews toggle (`ReviewLinks`: infocar.ua = test drives + owner reviews, e-drive.com.ua = owner
stories, other sites = search links; each list shows 5, then "Show N more"). Videos have their own sibling toggle
(`VideoReviews`, 🎬, ❓ + share `?section=videos`), split out 2026-10-04. Links + facts only
(title, category, cover URL, date) in `registry.owner_posts` (migration 0025); lookup = `ownerPostLookup` in
`packages/shared` (infocar's model-slug candidates; only the car's generation year range; newest first, max 30).

How the crawl works / known limits:

1. `pnpm db:up && pnpm db:migrate` (0025), then `pnpm ingest:edrive` — every make/model/generation, in the background
   (`[n/149] make: N post(s)` log lines). Estimate **~2.5–4 h cold** at the polite 1 req/s: measured Kia = 1,054
   posts in 4 min 13 s (~250 requests; Kia is a bigger-than-average make, estimate from 5 sampled makes). The site's
   own JSON API (`api.e-drive.com.ua/v1`: `cars/makes`, `cars/models?makeId=`, `cars/generations?modelId=`,
   `request/search?filter=posts&makeId=&modelId=&generationId=&lastId=<last createdAt>`; page size fixed at 10, `limit`
   ignored; robots.txt allows all). A make, then a model, with no posts is skipped before its generations are listed
   (most of the catalog) and a short page ends paging. Nothing is cached on disk, so a re-run costs the same; upserts by
   post id make it idempotent and interruption-safe. Optional first pass: `-- --brand toyota` / the top registry brands
2. Known limits: e-drive gives only a generation's **start year** (end = next generation's start − 1, last one open);
   the API exposes no per-post car/generation, so the crawl goes per generation; posts are owner anecdotes (some
   about the make generally) — label them as such, never as reviews. Periodic refresh = re-run (new posts only matter
   for recent generations; a `--since` shortcut could page only until the first already-known `createdAt`).
3. Logos in `public/icons/` (`edrive.png`, new `infocar.png`) shown by `SourceGroup`.

_Still open: measure posts per brand / share of registry (brand, model) pairs with ≥1 post, and a browser check (a Kia Ceed II plate shows only 2012-2017 posts)._

#### Step 2c — TopGear UK editorial reviews (built 2026-10-05)

**Step 2c — TopGear UK editorial reviews (topgear.com/car-reviews): planned 2026-10-03, built 2026-10-05 (steps 1–7 done; text-only, no video; step 8 measure + browser check still open).** Shipped: `scripts/src/topgear*.ts`, migration `0027_topgear_reviews.sql`, `topgearLookup` (shared), `topgear[]` on `/api/reviews`, `TopgearReviews` UI group after e-drive, committed `seed-data/topgear-reviews.csv.gz`. Measured on the real run: sitemap yields **1,073 model pages / 111 makes** after dropping `first-drive-N`/`report-N` article series (not 1,607); 1,032 reviews, 1,016 scored; 731 matched a catalog brand before `MAKE_ALIASES` (mercedes-benz, mg-motor-uk, vauxhall, gwm), the remaining unmatched makes are absent from infocar. topgear.com's CDN 403s the `(+https://carsua.app)` UA suffix — the fetcher sends plain `carsua.app-ingest/1.0`. Original plan below.
verdict + score per model, shown as a "TopGear (EN)" subsection of `ReviewLinks` next to infocar/e-drive. Links + facts
only (title, score, date, blurb, url) — never republish review text beyond the meta description.
**Findings (measured 2026-10-03):**

- robots.txt allows `/car-reviews/` (disallows only `/search*`, `/tags*`, `/taxonomy*`, `/node*`, `/mantis*`,
  `/api/search/*`). Plain HTTP + any UA gets 200, server-rendered; no JS/API reverse-engineering. 340–400 KB/page,
  ~0.7–1.3 s each.
- Sitemap `https://www.topgear.com/sitemap.xml?page=1..N` (Drupal simple_sitemap, ~12 pages) lists 4,141 `/car-reviews/`
  URLs: **1,607 model pages** (`/car-reviews/<make>/<model>`, 193 makes) + variant pages (`first-drive`, `2dr`, `spec`…)
  - the four section subpages (`/buying`, `/driving`, `/interior`, `/specs`). The **model page alone** has JSON-LD with
    `Review` + `Rating` (`ratingValue` of `bestRating` 10 — note it is a string `"6"` on some pages, a number on others, and
    `bestRating` too), `datePublished`, `Car`/`Brand`, plus `meta description` (blurb). Subpages add nothing we need.
- Some model slugs carry a generation year range (`sportage-2017-2021`, `niro-2017-2022`, `e-niro-2018-2022`),
  most don't (`ceed`, `ceed-sportswagon`, `octavia`); `-0`/`-1` suffixes are duplicate-slug generations (`sorento-0`,
  `proceed-0`) — the `datePublished` year is the fallback generation anchor.
- **Videos are unconfirmed.** Static HTML has no YouTube ids; the player is Brightcove (3 mentions per page), and
  `bmw/m3` had no video markup at all. Brightcove embeds need TopGear's account/player id and may be domain-restricted.
- **AutoTrader UK (`autotrader.co.uk/cars/reviews?make=Kia&model=Cee%27d`) is not crawlable** — every request incl.
  `robots.txt` hits a Cloudflare managed challenge. Do **not** work around it; search link only.

**Status 2026-10-05 — items 1–7 below are done** (text-only, no Brightcove video: the `video_ref` column was dropped). Differences from the
plan as written: migration is `0027` (`0026` went to `car_models_3d`); the sitemap has **1,073 model pages / 111 makes** (`first-drive-N`,
`report-N` and section slugs are filtered), so a cold run is ~20–25 min, not 35–55; the fetcher's UA omits the `(+https://carsua.app)`
suffix because topgear.com's CDN 403s it; `parseRobots` now merges repeated `User-agent: *` groups (topgear.com repeats it per rule);
TopGear makes map to infocar brand slugs via `MAKE_ALIASES` in `topgear.ts` (mercedes-benz, mg-motor-uk, vauxhall, gwm). Result: 1,032
reviews, 1,016 scored; makes absent from infocar (Ferrari, Lotus, McLaren …) can't surface. UI: "TopGear" group + EN badge after e-drive in
`ReviewLinks`; the About page now also lists infocar.ua, e-drive.com.ua, TopGear, Sketchfab, Google Maps and YouTube.
**Still open:** item 8 (coverage numbers + browser check of a Kia Sportage / BMW X5 / Mercedes plate); AutoTrader UK search link (item 7, not
added); an optional "search YouTube for this car" link in the Video reviews section (requested 2026-10-05, scope unconfirmed).

9. Known limits to document: TopGear has no per-year pages (coarse generation matching); UK-market models only; scores
   are TopGear's /10 — label the source clearly; periodic refresh = re-run (new reviews are rare, the sitemap `lastmod`
   could drive a `--since` shortcut).

#### Step 2d — itc.ua / mezha.ua test drives (built 2026-10-05)

**Step 2d — Ukrainian tech-press test drives (itc.ua, mezha.ua): researched + built 2026-10-05.** Shipped: `scripts/src/press*.ts`, migration `0029_press_reviews.sql`, `pressLookup` (shared), `press[]` on `/api/reviews`, `PressReviews` UI groups (ITC.ua, Mezha) right after infocar, committed `seed-data/press-reviews.csv.gz`. Findings: neither site has a structured make/model, so the **brand is found in the titles/tags** (`findBrandSlug` against the infocar catalog's brand slugs) and the **model is matched at lookup** (infocar's model-slug candidates must spell a run of ≤4 title/tag tokens, `CR-V` = `crv`; 1–2 character models must follow the brand). No year field: `year_hint` = a model year named in a title, else the publication year; articles >10 years from the car's year are dropped, the rest ranked by distance. Seeds are the Ukrainian "test drive" tag listings (itc `/ua/tag/test-drayv-ua/page/N/`, 50 cards/page incl. sidebars → only `tag-test-drayv-ua` cards counted; mezha `/tag/test-drayv/?page=N`, 20/page, articles under both `/articles/` and `/reviews/`), paged until a page adds nothing. Each article's hreflang alternates give the other editions (itc uk+ru, mezha uk+en), fetched too and stored in a `langs` jsonb. robots.txt: itc disallows `*/?page*` (we use `/page/N/`, allowed), mezha allows all of this. Not crawled: the broader `/ua/avto-ua/` and `/tag/avto/` feeds (news, not reviews) and ru-only itc articles without a Ukrainian edition. Facts + links only — article text is never stored. UI polish shipped with it: every review source (infocar, ITC.ua, Mezha, e-drive, TopGear) renders as the same hover row (highlight, underlined label, trailing ↗), and infocar links gained a fixed one-line description (version / model / brand / year-filter; infocar only yields links, years and counts, so no scraped text). Unverified in a browser at the time of writing — still to check: row layout, logos, UA/RU/EN chips.

#### Step 2e — CarShow360 360° galleries (built 2026-10-05)

**Step 2d — CarShow360 360° galleries (carshow360.net): researched + built 2026-10-05.** "🔄 360° view" chip + modal next to "🧊 3D view" on result cards. Shipped: `scripts/src/carshow360*.ts`, migration `0028_car_models_360.sql`, `model360Lookup` (shared, same infocar model-slug candidates as 3D), `/api/models360`, `Model360Button`/`Model360Modal`, committed `seed-data/carshow360-galleries.csv.gz` (1,393 galleries / 471 make/models), About-page source. Findings: robots.txt allows crawling, but uncached gallery pages are slow (~15 s) and the origin answered 500/522/524 under light load — so the base ingest reads only the gzipped sitemap (`csSitemapGalleries360_1.xml`; 8 language variants collapse onto the numeric id) and never crawls pages; the generation text ("III FL2021 Hatchback") is derived from the URL slug. Embed = `https://carshow360.net/{uk|ru|en}/{brand}/{model}/{slug}-{id}?iframe` (`interior=&` for the cabin; the slug is optional — the id alone resolves). The modal lists every gallery of the make/model as a chip (facelift year, then newest id first), opens on **Interior** by default, has an Exterior/Interior toggle and its own full-screen button; both 3D and 360° modals are `max-w-5xl` with viewport-height viewers, and both chips are disabled offline. Optional `--enrich` fetches page titles (5 s apart, exponential back-off, stops after 10 consecutive failures); every failed request is logged to `scripts/.data/carshow360/failed.json` and `--retry-failed` re-runs only those ids. **Still open:** no browser check of the modal yet (embed headers/ToS unchecked — consider asking carshow360 for permission); galleries without an interior view are untested; `--enrich` not run.

#### Step 2f — Sketchfab 3D models (built 2026-10-05)

Sketchfab Data API search per infocar make/model (`pnpm ingest:sketchfab`, anonymous, 1 req/s, JSON cached in `scripts/.data/sketchfab/`,
back-off on 429, optional `SKETCHFAB_TOKEN` in `apps/api/.env`) → `registry.car_models_3d` (7.8k embeddable models, 1.1k make/models; facts + links
only). `GET /api/models3d` (`model3dLookup`, year-agnostic, most-liked first). UI: "🧊 3D view (N)" chip + lazy modal — Sketchfab embed, prev/next,
thumbnail strip, author/licence credit, share link `?section=model3d&tab=<uid>`; chips share one wrapping row; disabled offline. Needs
`ingest:infocar(:csv)` first. Committed 2026-10-05 (9c5fa26).

#### Superseded design

The generic design written first (one `registry.car_reviews` table + a registry-wide matcher + per-source adapters + `seed-data/generations.csv`)
was **not built**: each source got its own small table and lookup instead (table above), reusing infocar's model-slug candidates for matching.
drive2.ru stays link-only (robots.txt blocks our crawler — never bypass); nv.ua is bot-walled; auto-blog dropped (irrelevant results).

### Fuel economy & emissions — sources, design and refresh cadence (built 2026-10-02)

Moved from PLAN.md; the shipped summary and the tuning TODOs stay there ("Fuel economy & emissions").

Sources (all free, no key; licence terms not re-verified — check before building):

- **fueleconomy.gov** (US DOE/EPA) — first, easiest. `vehicles.csv.zip` bulk download (also `/ws/rest/` JSON/XML).
  1984+, MPG city/hwy/comb, CO2 g/mi, fuel type, EV range + kWh/100mi, GHG/smog score. Public domain. EPA test
  cycle (reads lower than WLTP). Many UA cars are US imports. Key columns: `make`, `model`, `year`, `comb08`,
  `co2TailpipeGpm`, `fuelType1`, `displ`, `cylinders`, `atvType`.
- **EEA CO2 monitoring of new passenger cars** (data.europa.eu / EEA Datahub) — EU-origin cars. Per-registration
  yearly CSVs (large): make, model, variant, engine cc/kW, fuel, CO2 g/km (NEDC → WLTP), consumption on newer
  years. Aggregate to make/model/year/engine/fuel at load time, don't store raw rows.
- **NRCan Fuel Consumption Ratings** (open.canada.ca) — CSV 1995+, already L/100km; fallback for N. American models.
- Optional/later: UK VCA car fuel data (open CSV); Spritmonitor.de (real-world consumption, no API → scraping,
  check ToS). Skip commercial APIs (CarAPI, Auto.dev, API Ninjas: paid or non-commercial free tiers — see the
  "no free RIA-alternative" survey in the parked section).

Design (follow the NCAP pattern — `scripts/src/euroncap.ts` + committed gz CSV in `scripts/seed-data/`):

- Tables `registry.fuel_economy_*` (or one `fuel_economy` table with a `source` column): make/model/year range,
  engine cc, fuel type, `co2_g_km` (**normalize EPA g/mi ÷ 1.609 on load**), `l_100km`, `cycle` (`EPA`|`NEDC`|`WLTP`),
  `source`. Never mix cycles unlabeled — show the cycle next to the number.
- `scripts/src/fuel-economy.ts` + `ingest:fuel:csv` / `export:fuel:csv`, wired into `ingest:ratings:csv`.
  Raw bulk downloads cached in `scripts/.data/` (gitignored); only the aggregated CSV is committed.
- **Matching** registry row → reference row: fuzzy on normalized make + model + year + fuel + engine capacity
  (reuse the NCAP model-name normalization/aliases; registry `fuel` is free text — do the "Fuel-type icons"
  distinct-values research below first, the mapping is shared). Return a **range** when several trims match
  ("6.5-7.2 L/100km"), and say "similar vehicles", never claim an exact match. Measure the real match rate
  on the full dataset before building UI.
- **Refresh cadence — manual/annual, not scheduled.** All sources are bulk files that change rarely, so no
  cron, no live API calls from the app, and no scraping in the request path:
  - fueleconomy.gov: DOE republishes `vehicles.csv.zip` as new model years are certified (several times a year,
    mostly Q4-Q1). Re-run ~**2x/year** (e.g. Jan + Jul) or when a new model year appears; cheap — one ~10 MB zip.
  - EEA: one release per reporting year, final data lands roughly **once a year** (provisional ~mid-year, final
    ~autumn/winter). Re-run **annually** when a new year file is published.
  - NRCan: one new file per model year, **annually** (~autumn).
  - Spritmonitor (if ever added): scraping, so on demand only, rate-limited, never scheduled.
  - Fetch via the script's own download (CSV, cached in `scripts/.data/`), then `export:fuel:csv` → commit the
    aggregated gz CSV. Prod loads the committed CSV (`ingest:fuel:csv`, seconds) — same as the NCAP tables, which
    also have no scheduler. Store the source file's `last_modified`/release year in the table (or a small
    `ingested_resources`-style row) so the script can say "already current" and skip. If a VPS exists (Phase 4),
    optionally a monthly job that only _checks_ for a newer release and notifies, never auto-overwrites.
- **Score (0-100):** linear on CO2 g/km, clamped — e.g. 0 g/km → 0, ≥ ~300 g/km → 100 (constants in
  `packages/shared`, `CONSTANT_CASE`, tune against the real distribution of matched rows). Pure EV → 0 (tailpipe
  only; label as "tailpipe"). Bands for the icon colour: green/yellow/orange/red. Hybrids/PHEVs: use the
  rated combined CO2, note the caveat. Score and colour thresholds live in shared, with unit tests.
- API: add fields to the plate/VIN response (Zod schema in `packages/shared` — note this discards users' saved
  offline data) or a separate `/api/fuel/:...` query added to `lib/offline-cache.ts` persisted rules (small, cache it).
- UI: new `CO2Badge` component (default export, ref-as-prop, hook for logic), i18n keys ua/ru/en, tooltip
  explaining source + test cycle + "estimate for similar vehicles". Hide entirely when no match.

First steps when picked up: download `vehicles.csv.zip`, run the match-rate check against the real registry
(make/model/year/fuel/engine), then migration + shared Zod schema + ingest script with a fixture test; add EEA
second, only if the US-only match rate leaves too many EU cars uncovered.

### "To discuss / research" items that were resolved (moved from PLAN.md 2026-10-05)

- **Car images by year/trim/color ✅ DONE (2026-09-24)** — see Phase 1.5
  "Vehicle photos (Pixabay)" above. Implemented via
  [pixabay.com's image search API](https://pixabay.com/api/docs/) keyed on
  brand/model/year only, not trim/color — Pixabay's search doesn't support
  that granularity, so shown photos are illustrative for the make/model, not
  matched to the registered vehicle's actual color or trim.
- **Car brand logos ✅ DONE (2026-09-24)** — see Phase 1.5 "Vehicle-kind icon
  (animated, colored) + brand logo" above. Went with bundling from
  car-logos-dataset (MIT-licensed, not carlogos.org — that site states no
  reuse license at all), not a live logo service/CDN — a `brand → logo asset`
  lookup (`brandLogoUrl()` in `@carplates/shared`) matching bundled static
  files, same pattern as `plate_regions` for stats.
- **Vehicle body-shape / silhouette images ✅ DONE (2026-09-24)** — see Phase
  1.5 above. **Not** NHTSA vPIC in the end: those per-body-class PNGs
  (`vpic.nhtsa.dot.gov/decoder/images/{bodyClassId}/{n}.png`) turned out to be
  an undocumented, unofficial asset path (no stated mapping from image index
  to body class, no ToS, inconsistent styling between images) keyed to
  NHTSA's own body-class taxonomy — which the Ukrainian registry's `kind`
  values don't share, so using them wouldn't have avoided building a
  `kind → shape` mapping anyway. Used 5 user-supplied SVG silhouettes instead,
  recolored per-vehicle via CSS custom properties.
- **Vehicle-kind icons ✅ DONE (2026-09-24)** — see Phase 1.5 "Vehicle-kind
  icon (animated, colored) + brand logo" above.

### Wikimedia hero-image cache in Postgres + pre-warm ✅ BUILT (2026-10-03 … 10-05)

Moved from PLAN.md 2026-10-05 (commits `6d8a444`, `48d0b44`, `2ce88a8`); steps 6-7 and the hero endpoint added 2026-10-06. Open items (coverage-script grouping, ideas not done) stay in PLAN.md.

**Status.** Built: migration `0030_wiki_image`, DB-backed `WikiService` with retry/backoff and the never-cache-errors
rule, `scripts/src/wiki-images.ts` (+ `failed.json`, `--retry-failed`, `--retry-not-found`, CSV,
`wiki-images:coverage`). **Runbook steps 1-4 are done (2026-10-05)** on the ≥1000-car tier (1,385 models): 1,014 models
with a photo / 370 not_found / 1 failed (chrysler gr.voyager, 400 `cirrussearch-too-busy-error`; the retry resolved it as
not_found; no 429s). The lead-image fallback now also tries the brand's home-country Wikipedia, then Ukrainian
(`leadLanguages()` in `packages/shared/src/wikimedia.ts`; `--retry-not-found` re-ran the 370): **+73 models → 1,093
with a photo, 298 not_found** (mostly VAZ/UAZ numeric codes, Chinese codes, spellings like "bmw 118 i" — no article
exists under that name). Table: 26,703 rows (14,281 ok / 12,422 not_found). Coverage: **59.4% of all registered cars have
a photo** (64.6% in the ≥1000 tier; the 100-999 and <100 tiers are not processed yet). Seed CSV re-exported
(`scripts/seed-data/wiki-images.csv.gz`, 652 KB). **Step 5 done (2026-10-05, ≥100-car tier, `--rps 2`, ~2 h, no
429s):** 2,616 more models → 1,739 with a photo / 876 not_found / 1 failed (a VAZ-like "уаз 3741" search timeout; the
`--retry-failed` replay resolved it as not_found). Running totals over both tiers (4,007 models): **2,832 with a photo /
1,175 not_found / 0 failed** (before step 5: 1,093 / 298 / 0 over 1,391). Table: 58,023 rows (25,851 ok / 32,172
not_found); CSV re-exported (1.2 MB). Coverage by registered cars: ≥1000 tier 64.6% photo; 100-999 tier 44.2% photo
(11.4% not_found, 44.5% still shown as "not processed" — unexplained after a full ≥100 run; check the coverage
script's grouping before step 6); <100 tier 0%; **ALL 62.3% of cars have a photo**
(was 59.4%). (Step 6 was then run — see "Steps 6-7 done" below.) The "stages" 1-3 (title search →
batched imageinfo → lead fallback over several languages) happen _inside every run_, per chunk of 20 models; they are not
separate runs. Ideas not done: search by normalized name for odd spellings ("118 i" → "118i"); non-Latin article titles
(zh/ja/ko) are mostly rejected by the "title mentions the model" guard.

**Steps 6-7 done (2026-10-06).** Step 6 (`pnpm ingest:wiki-images -- --min-cars 1`) resumed after the 2026-10-05 stop and ran
the remaining 5,504 models in ~3.3 h (~21 models/min, no 429s): 2,143 with a photo / 3,360 not_found / 1 failed. Step 7:
`--retry-failed` replayed the 10 pending failures (9 older + 1 new; transient `cirrussearch` 400s and a timeout) → 4 photo /
6 not_found / 0 failed; then `wiki-images:coverage` and `export:wiki-images:csv` (**112,398 rows, 2.0 MB**). **ALL 62.8% of
registered cars have a photo** (≥1000 tier 64.6%, 100-999 tier 44.2%, <100 tier 30.3%); table by status: 72,067 not_found,
ok = 4,092 commons_model + 11,604 commons_nearest + 20,563 commons_year + 4,072 lead. The coverage script still reports 33.0%
of cars as "not processed" although every model with a car was run — a grouping mismatch in the script (open in PLAN.md).

**Photo-only hero endpoint + lazy article text (2026-10-06).** Bug fixed: `GET /api/wiki` fetched the live article first and
only resolved the stored photo when an article matched `titleMentionsModel`, so models with a stored Commons photo but no
article (e.g. MERCEDES-MAYBACH S 580 2025) showed no photo, and every card waited on a live Wikipedia request.

- **API:** new `GET /api/wiki/image?brand&model&year[&source]` → `WikiService.lookupImage` (`{ image }` only): stored
  `(brand, model, year)` row → stored `(brand, model)` row → live Commons/Wikipedia lookup that is then stored. No article fetch,
  no title guard; own 300-entry in-process cache; never memoizes a failed lookup. `GET /api/wiki` is unchanged (article text).
  Shared: `wikiImageResponseSchema` / `WikiImageResponse`.
- **Web:** `use-car-wiki-actions.ts` is replaced by `use-car-hero-image-actions.ts` (`useCarHeroImageActions`: photo query
  `wikiImageQuery` + the ambient-background override; the override's `sourceUrl` is now `null`, the credit line is kept).
  `WikiHeroImage` uses it and still falls back to the per-kind placeholder when no photo exists. `CarWikiInfo` now takes
  `brand/model/year` and runs `wikiInfoQuery` only once the section is open (`enabled: hasQuery && open`; a `?section=wiki`
  deep link opens it, so it fetches immediately); the trigger is disabled only while fetching. "Copy all" still pulls the text
  via `ensureQueryData`. Query key `['wiki', 'image', …]` falls in the existing offline `wiki` group.
- Tests: 3 new `WikiService.lookupImage` cases (stored photo with zero fetches, live fallback + store, null/empty query).

**Runbook — what to execute, in order** (local dev stack: `pnpm db:up`, real registry loaded; run from the repo root)

| #   | Command                                                                      | Covers                                 | Est. time (1 req/s / 2 req/s)               |
| --- | ---------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------- |
| 1   | `pnpm ingest:wiki-images`                                                    | start tier: models ≥1000 cars (~1,400) | done (~35 min at 1 req/s)                   |
| 2   | `pnpm wiki-images:coverage`                                                  | check: % of cars with a photo, by tier | seconds (+ ~1 min registry scan)            |
| 3   | `pnpm ingest:wiki-images -- --retry-failed`                                  | replay everything in `failed.json`     | minutes                                     |
| 4   | `pnpm export:wiki-images:csv`, commit `scripts/seed-data/wiki-images.csv.gz` | seed for fresh clones                  | seconds                                     |
| 5   | `pnpm ingest:wiki-images -- --min-cars 100`                                  | next tier: models ≥100 cars (~4,000)   | ~1-1.5 h / ~45 min                          |
| 6   | `pnpm ingest:wiki-images -- --min-cars 1`                                    | everything left (~15.7k models in all) | ~5 h more / ~2.5 h                          |
| 7   | repeat 2-4 (+ `--retry-not-found` after a new language is added)             | re-check, retry failures, re-export    | minutes — **once, after the last tier run** |

Notes for the runs: every run is resumable (done models are skipped) and Ctrl-C stops after the current chunk, so 5-6
can be split into sessions of ~1 h with `--limit 800` or by brand (`--brand kia`). Models stored `failed` are skipped
by normal runs — only `--retry-failed` (add `--all` to ignore the wait) retries them; the list is
`scripts/.data/wiki-images/failed.json`. Use `--rps 2` (the cap) once a first run shows no 429s. Steps 1-4 are enough to
ship; 5-6 are worth it only if the coverage report shows the ≥100 tier is missing many cars (the tail mostly returns
`not_found`, and any lookup caches itself on first open). Cached search responses live in `scripts/.data/wiki-images/`
(gitignored, kept on purpose; `--refresh` ignores them).

Built as designed below, with these differences: `year` is `smallint`, **0 = the model-level row**; `origin` has four
values (`commons_year | commons_nearest | commons_model | lead`) — `commons_model` is the newest-year photo, `lead` is
only used when Commons gave the model nothing; nearest-year borrowing is capped at 4 years; a failed request never
overwrites an `ok` row; Commons rules + request shapes + retry policy are shared in `packages/shared`
(`commonsImage.ts`, `wikimedia.ts`); `source=wiki` (A/B knob) bypasses the table.

#### Original plan (planned 2026-10-03)

Scope: **the hero photo only** (url, size, attribution) — not the Wikipedia text. The extract keeps its live lookup
via `WikiService` for now; if it later needs caching it becomes a separate table/feature (text is language-specific,
the image is not). Goal: the plate/VIN result gets its car photo from our own DB — no Wikimedia call on the hot path,
no 429/5xx surfacing to users.

Why: `WikiService` (`apps/api/src/wiki/wiki.service.ts`) caches in a 300-entry in-memory map, lost on restart. A cold
image lookup is up to 3 Wikimedia calls (Commons year search, article lead image, attribution); any non-OK answer is a
502 with no retry, and 429s happen in practice.

**Decisions**

- Persist **image metadata only** (url, width, height, author, license, license url). Files stay hotlinked from
  `upload.wikimedia.org` at the standard 1280px thumb — **not downloaded/rehosted** (same "media stays linked" rule as
  Euro NCAP; thumbs are CDN-served, the slowness is the API round trips). A self-hosted thumbnail cache is a Phase 4
  (VPS) option, not now.
- **Language-free**: Commons search never depended on `lang`; the lead-image fallback is taken from the English article
  only. One row serves ua/ru/en.
- Scope: passenger cars only (`kind ILIKE '%легков%'`). IMCDb rejected as a source (movie screenshots, studio
  copyright, Cloudflare bot challenge, no API).

**Schema** — migration `registry.wiki_image`

- Key `(brand, model, year)` normalized lowercase; `year` empty for the model-level fallback row (lead image).
- Payload: `image_url`, `image_width`, `image_height`, `attr_author`, `attr_license`, `attr_license_url`, `source`
  (`commons_year | lead`), `title` (Commons file or article, for debugging).
- Status: `status` `ok | not_found | failed`, `last_http_status`, `last_error`, `attempts`, `next_retry_at`, `updated_at`.
- `not_found` = a **200 with no qualifying image** (Wikimedia answers 200, never 404) → TTL ~30 days, then one fresh
  attempt. `failed` = retries exhausted (429/5xx/timeout) or a non-retryable 4xx → never shown as "no photo".

**Service behaviour** (`wiki.service.ts` image path)

- Order: `(brand, model, year)` row → `(brand, model)` lead row → live fetch (writes the row). The in-memory map stays
  as a hot layer in front. A missing image falls back to the per-kind placeholder as today.
- Retry only 429, 5xx, network timeouts; max 3 attempts, exponential backoff + jitter, honor `Retry-After` (cap ~30 s).
  Other 4xx (400/403) fail immediately and are logged (User-Agent / code problem, would not self-heal).
- On final failure: store `failed` (`next_retry_at`: 1 h → 6 h → 1 d; 7 d for non-retryable 4xx), serve a stale `ok`
  row if one exists, else no image (not a 502 — the photo is decoration). Never store an error as `not_found`.
- Check the User-Agent: Wikimedia wants a real contact URL/email; `PUBLIC_SITE_URL` is localhost in dev and may be
  throttled harder.

**Pre-warm script** — `scripts/src/wiki-images.ts`, patterned on `ingest:infocar`

- `pnpm ingest:wiki-images` — top brand/model/year groups from `registry.current_registration`; options `--min-cars N`
  (default 1000), `--limit N`, `--dry-run`, `--refresh`, `--rps` (default 1, max 2). Resumable (skips existing
  `ok`/`not_found` rows), slows and pauses on repeated 429, ends with a summary
  ("ok · not_found · failed 429×N, timeout×N"). Commons year search returns thumbnail + license in one request, so
  attribution costs nothing extra on that path.
- `pnpm ingest:wiki-images -- --retry-failed` — only `failed` rows past `next_retry_at`; `--retry-failed --all`
  ignores the wait.
- **Every failed request is listed, per stage** (like carshow360's `failed.json`): `scripts/.data/wiki-images/failed.json`
  gets one entry per request that ended in 429/5xx/timeout/other 4xx — `{ stage (search|imageinfo|lead), brand, model,
titles[] (stage 2 batch), http_status, error, attempts, at }` — written as it happens, so a killed run keeps the list.
  The end-of-run summary prints the count by status and stage plus the path. `--retry-failed` replays exactly that list
  (a stage-2 batch is retried as its titles, not re-searched); entries that succeed are removed, the rest stay. Gives
  the same picture as the `failed` DB rows but as a plain file you can read, diff and re-run without touching the DB.
- `pnpm ingest:wiki-images:csv` / `pnpm export:wiki-images:csv` — committed gzipped CSV in `seed-data/`, `ok` +
  `not_found` rows only (`failed` is environment noise, stays local). Add to `ingest:ratings:csv` / `ingest:all`;
  update CLAUDE.md commands.
- `pnpm wiki-images:coverage` — rows with/without image by status and tier, plus weighted by cars (share of the 24.7M
  registered cars that get a photo). Replaces ad-hoc SQL.

**Sizing — naive per-year search; superseded by the batching section below** (real registry, 24.7M rows, passenger
cars; measured 2026-10-03; 1 request ≈ 1 row of work)

Requests = one Commons search per brand/model/year group + one English lead-image lookup per model (+ ~1 attribution
lookup per lead image, ~1 in 10 models).

| Tier                                         | Groups / models | Requests | At 1 req/s              |
| -------------------------------------------- | --------------- | -------- | ----------------------- |
| Start: groups ≥1000 cars + models ≥1000 cars | 2,953 / 1,391   | ~5,700   | ~1.6 h                  |
| Groups ≥100 cars + models ≥100 cars          | 14,803 / 4,008  | ~19,200  | ~5.3 h                  |
| Everything                                   | 97,135 / 15,769 | ~129,000 | ~36 h (18 h at 2 req/s) |

Tiers 1-2 are worth running; the long tail is mostly rare/garbled spellings that come back `not_found` — skip it, a
user lookup caches itself on first open. Cap at 2 req/s. Rows are well under 1 KB → a few MB in the DB, ≤1 MB gzipped.

**Batching — probed against the live Commons API (2026-10-03), use this instead of one search per year**

The MediaWiki API cannot batch several _searches_ in one call, but it batches everything after the search:

1. **One search per model, not per year** — `list=search` (`srsearch="Kia Ceed" filetype:bitmap`, `srnamespace=6`,
   `srlimit=500`) returns titles only (cheap). Probe: "Kia Ceed" → 195 hits in one response, no continuation;
   141 titles carry a standalone year (2018×39, 2021×19, 2025×17, 2012×2, 2013×1 …). Pick the year match locally with
   the existing `pickCommonsCandidate` rules. Models with >500 hits need `sroffset` paging or a narrower query.
2. **Batched imageinfo for the chosen files** — `titles=File:A|File:B|…` (up to 50 per request, across any models)
   with `iiprop=url|size|mime|extmetadata&iiurlwidth=1280`. Probe: 50 titles → 50 thumbnails + 50 licenses, one request,
   no warnings. (`generator=search` + `prop=imageinfo` is NOT the way: imageinfo with thumbs is capped per request and
   returns an `iicontinue`.)
3. **Lead-image fallback only where Commons gave nothing** for the model (English `generator=search` + `pageimages`).

Side benefit: with every file title for a model in hand, a missing year can fall back to the **nearest year** (the Ceed
has photos for 2012-2013 but none for 2011/2017) with no extra requests — better than per-year search, which returns
nothing for a gap year. Seen in the probe: Commons spells it `Kia cee'd` / `Ceed` / `Сee'd` — the search normalizes
most variants, but add a few spelling aliases to the pre-warm query builder.

Revised request counts (replace the sizing table above): stage 1 = one per model; stage 2 ≈ chosen files ÷ 50; stage 3
≈ ~30% of models (estimate). Start tier (1,391 models): ~1,900 requests ≈ **~30 min**. 100+ tier (4,008 models):
~5,500 ≈ ~1.5 h. Everything (15,769 models, ≤97,135 groups): ~23,000 ≈ **~6.5 h at 1 req/s** (~3 h at 2 req/s).
The `--min-cars` tiers then matter far less; running everything becomes reasonable.

Unverified idea for the fallback stage: one Wikidata SPARQL query for all car models with an image (`P18`) and Commons
category (`P373`) would replace stage 3 with a single request — but Wikidata labels match registry strings loosely.
Try only if stage 3 turns out to be the slow part.

**Order**

1. Migration + DB-backed image cache in `WikiService` (+ tests: hit, miss, lead fallback, stale-serve, TTL).
2. Retry/backoff/`Retry-After` + never-cache-errors rule (+ tests with a mocked `fetch` returning 429/503/timeout).
3. Pre-warm script, `--retry-failed`, CSV export/import, coverage report, CLAUDE.md command list.
4. Run the start tier in the background, review coverage, then decide on the 100+ tier and the per-model trial.

#### Alias passes — factory indexes and engine-code names (2026-10-09)

The registry stores factory indexes (`21104`, `110307-42`, `T13110`) and engine-code names (`E 270 CDI`, `116 i`, `corolla 1.33l`) that Commons /
Wikipedia know under a marketing name. `packages/shared/src/wikiAliases.ts` (`wikiSearchName(brand, model)`, unit-tested) returns the search
brand/model + a Wikipedia `leadQuery` (Cyrillic where the article is ru/uk-named); `scripts/src/wiki-images.ts` uses it for the Commons title search,
year/title matching and the lead-image stage (cached under a `-alias` slug). **Rows keep the registry key** — only the search is aliased.
`--aliased` selects every aliased model of any size and redoes it even when stored `not_found`. Rules key on the **first word of `brand`**, because many
registry rows carry the model inside `brand` (`ваз 21063`, `заз-daewoo t13110`, `mercedes-benz e 200`) — the first pass missed those (the biggest groups).

Runs: pass 1 = 447 models, pass 2 (brand-with-model rows) = 752, pass 3 (GAZ/UAZ/LuAZ/IZh, Geely MK, Mercedes ML/GL/Sprinter, Smart, Lexus,
Kia Magentis, … + trailing-engine-size strip) = 919 (834 photo, 83 not_found, all tiny trim-code models); 0 failures left; seed CSV re-exported.

**Coverage-script bug found on the way:** `wiki-images-coverage.ts` grouped by `lower(btrim())` without collapsing whitespace while the pre-warm
(`wikiImageKey`) collapses it — the registry holds `DAEWOO  LANOS`, so ~⅓ of cars showed as "not processed". Fixed (`[[:space:]]+` → one space;
a JS template literal turns `'s+'` into `'s+'`, so use the POSIX class). **Real coverage: 62.8% → 98.0% of registered cars** (13.10M; 266k cars / 2.0% still not_found).

Not used: autoussr.ru, zaz.drive.place, zaz.ua, 24tv, sovietcarmodels.com — copyrighted press/manufacturer photos; only freely licensed Commons files are
stored (hotlinked, author + licence kept). They remain a reference for index → model names. Open items: PLAN.md "Wikimedia hero-image cache".

**2026-10-10 follow-up — live fallback + not_found tail:** `wiki.service.ts` (`fetchLeadImage`, `fetchCommonsYearImage`) now searches under `wikiSearchName` too (Cyrillic lead
titles accepted for aliased models, as in the script), so an aliased model missing from the table no longer misses live. New alias rules for the biggest
`not_found` models: a model repeated in the brand (`seat leon` + `leon` → brand `seat`; guarded so `land rover` + `range rover` is untouched), Geely JL7152 / CK-2 / FE-1,
UAZ 3151/469/3163/2206, GAZ 3221/2217/31105, IZh 2125/2717, Lada Granta (2190/2191), Daewoo Sens `t1311` / Nubira / `lanos tf69y`, Mercedes Vito / T1 / G-Class /
old numeric names (200, 230 е, 190 → E-Class / 190; Cyrillic "е" normalised), BMW `330е`, Infiniti G/EX/QX/JX/M, Mazda `2`, Citroen `c 2`, Volvo `v40cc`, Peugeot `e2008`, VW CC / LT.
`--aliased` was run and **stopped early** (≈1,800 of 2,212 models; cache on disk, re-run resumes). Seed CSV re-exported (112,833 rows).
**Coverage 98.0% → 99.0%** of cars (not_found 266k → 126k cars; 12.2k groups). Left: Geely JL7162 / FE-2, Honda M-NV, СКС RDS-02РП (special vehicles), Fiat Grande Punto /
Doblo Panorama / Nuovo Doblo, Kia Optima, Renault Taliant, ZAZ T13010 / TF69 (check the Chance mapping), 47 groups `failed` (run `--retry-failed`).

**2026-10-10 second session — tail pass:** `--aliased` resumed to the end (1,838 models; 300 gained a photo), `--retry-failed` cleared the failed groups
(one left, `вс cj cj`, now `not_found`). New rules: Fiat (Nuovo) Doblo / Doblo Panorama → Doblo, Kia Sorento `jc 5248`, Mitsubishi L400 / Space Star ("speace star") /
Carisma ("carizma") / Pajero trims, Peugeot Expert and trim words after the number (`307 xs 2.0 e` → 307), Geely LC (`lc-1a`) and FC (`mr-7180`). Two findings:

- **Diacritics broke title matching.** `normalize` in `commonsImage.ts` dropped every non-`a-z0-9` character, so "Doblò" became "dobl" and never matched "doblo"
  (same for Citroën, Škoda …). It now folds diacritics (NFD) first; this also helps the live API fallback.
- **The pre-warm cache is not keyed by the search query**, only by the group plus an `-alias` suffix. After changing an alias rule, delete that group's `-alias`
  files from `scripts/.data/wiki-images/{search,lead*}/` (glob by brand) before re-running `--aliased`, or the stale `null` lead is reused (that hid Sorento / Pajero / L400).
  **Coverage 99.0% → 99.1%** of cars (not_found 126.1k → 114.7k cars; 11.4k groups). Seed CSV re-exported (112,842 rows). Still `not_found` (left unmapped on purpose):
  Geely JL7162 (~9.8k cars; model line unclear), Honda M-NV (4.3k, Chinese EV with no Commons photos), СКС trailers (~10k, no photos expected), Fiat 220L / 223L / 230L,
  Renault Taliant / FCT, ZAZ T13010 / TF48YP, Geely FE-2 / CE-1 / CE-2 / GC2 / MK-2. Fiat Doblo resolved only through the lead image.

### YouTube fallback for models with no infocar video — design, trial and build notes (ingest built 2026-10-05)

Moved from PLAN.md 2026-10-05 (commit `0efd54f`). The staged ingest (`pnpm ingest:youtube-videos`, migration `0031_youtube_videos.sql`,
`registry.youtube_videos` + `youtube_model_runs`, `scripts/src/youtube-videos.ts` + `youtube-videos-filter.ts`, CSV export/import) is built.
The real run, the `videoLookup` integration + UI label and generation/year matching are still open — see PLAN.md "Step 2a".

_Trial_ (`scripts/src/youtube-videos.ts`, now the real ingest; run with
`pnpm --filter @carplates/scripts exec tsx --env-file=../apps/api/.env src/youtube-videos.ts [model…]`): 10 gap models
(Touran, Fusion, Lancer, Doblo, Laguna, Omega, Lanos, ВАЗ 2107, Getz, Note), 3 queries each, 3,010 units total
(≈301/model). `GOOGLE_API_KEY` is valid (HTTP 200). 16–24 kept per model of ~17–27 found; the kept ones are mostly real
reviews (carwow, Carbuyer, What Car?, AcademeG, Зенкевич, ArchiLow, Auto BOSS). Calls used: `search.list`
(`part=id&type=video&videoEmbeddable=true&maxResults=10`) then one `videos.list`
(`part=snippet,contentDetails,status,statistics`) per model, parsed with Zod.

_Languages — priority cascade ua → ru → en (decided 2026-10-04):_ run the ua query first and **stop as soon as ≥3
videos survive the filter**; only then-missing models get the ru query, then en. ua `"<brand> <model> огляд
тест-драйв"`, ru `"<brand> <model> обзор тест-драйв"`, en `"<brand> <model> review"` (brand/model in Latin as in the
registry; for ВАЗ/ЗАЗ/ГАЗ also the Cyrillic + Lada/Zaz spellings), each with `maxResults=50`. Measured on the 10 trial
models: **all 10 stopped after the ua query** (26–48 kept of 50) — 101 units/model instead of ≈301. Caveat: the ua query
mostly returns _Russian-titled_ videos (only ~2 of 10 models had a `lang=ua` title in the top results), so "ua first"
is a search-phrase priority, not a guarantee of Ukrainian-language videos. If a real ua video matters, count the
threshold on `lang=ua` titles instead — that makes most models fall through to ru/en again (≈200–300 units/model);
decide before the full run. Store a `lang` column (`ua|ru|en`), keep the top ~6–8 per model by views with a **cap per
language** (≤3 en; en is lowest priority — the trial's English hits skew to PakWheels/US channels); the UI orders by
the user's `lang` first. Language comes from the title script, not the API (`defaultAudioLanguage` is mostly empty):
`іїєґ` → ua, `ыэёъ` → ru, other Cyrillic is ambiguous (~⅓ of titles) → treat as `ru`.

_Title filter (works, keep):_ require a model alias in the title (Latin + Cyrillic: `touran`/`туран`, `lancer`/`лансер`,
digits for ВАЗ — hand-curated alias table per gap model; `nissan note` needs the brand because `note` is a common
word); drop non-embeddable (the modal player needs it), duration < 150 s, and dealer/used-car listings (regex
`автопідбір|автоподбор|авторинок|під замовлення|з німеччини|продаж|ціни|в наявності|…`). Known false positives of the
dealer regex: honest reviews titled "…з Німеччини" (e.g. Ivan Rybka's Touran) — accept, or drop `з німеччини` from it
and rely on channel signals.

_Still missing (build these):_ (1) **generation/year matching** — the trial keeps a 2003–2010 and a 2018 Touran video
for every Touran; parse a year or generation word (`MK1`, `Mk2`, `B`, `3`, `X`) from the title and map it to a
generation year range via the infocar version catalog (as `videoLookup` already does for infocar videos), else store the
title year and let `videoLookup` filter by it; (2) the **gap-model target list** — derive from the registry, not a
hand-written array: top N (brand, model) pairs where `videoLookup` returns 0 (the throwaway script that produced the
PLAN list; collapse doubled spellings "LANOS LANOS", skip trucks/trailers/odd entries), ordered by registrations;
(3) **persistence** — migration `NNNN_*.sql` + a **new sibling table `registry.youtube_videos`, not an extension of
`car_videos`** (that one has `infocar_video_id` NOT NULL UNIQUE and an infocar page `url`, and its crawl/CSV/refresh are
infocar-specific; YouTube rows need `lang`/`channel`/`views`/`query` and a quota-limited refresh) (`youtube_id` unique, `brand_slug`/`model_slug` as the
registry-side normalized slugs, `lang`, `year`, `generation_id` null, `channel`, `views`, `duration_s`,
`published_at`, `query`, `fetched_at`), upsert by `youtube_id`, a **resumable per-day run** (skip models already done;
stop cleanly when the API returns `quotaExceeded`, 403), `--model`, `--limit`, `--dry-run`, and CSV export/import like
the other ingests (`export:youtube-videos:csv`, `ingest:youtube-videos:csv` into `ingest:ratings:csv`, CLAUDE.md list);
(4) **lookup integration** — `videoLookup` (`packages/shared/src/infocarVideoLookup.ts`) takes these rows as a second
source after the infocar ones (dedupe by `youtube_id`; infocar first), `MAX_VIDEOS` still caps the section, the UI
labels them as YouTube search results rather than infocar picks; (5) tests for the alias/dealer/duration filter and the
language bucketing (pure functions, colocated).

_Quota & time:_ `search.list` = 100 units, `videos.list` = 1 unit per ≤50 ids, daily default 10,000 (resets midnight
Pacific). With the cascade ≈101 units/model (measured: 1,010 units for the 10 trial models) → ~99 models/day: ~80 gap
models (top-400 list, de-duplicated) ≈ 8k units ≈ **under 1 day**; ~150 with the long tail ≈ 15k ≈ **~1.5 days**
(models that fall through to ru/en cost +100 each; budget ~1.5–2 days to be safe). Without the cascade (3 queries
always) it was ≈301/model ≈ 2.5–3 days for 80. Runtime per day is only ~10–15 min — quota is the limit. Levers:
`maxResults=50` costs the same 100 as 10, so one wide query beats several narrow ones; a quota-increase request (free
form, unknown approval time). Build estimate ≈ 3–4 h. Cheaper add-on: trusted channels' uploads via `playlistItems.list` (1 unit/call), matched locally.

**Next-session steps, in order (YouTube fallback):**

1. **Decide the stop rule** (default: ≥3 kept videos of _any_ language after the ua query — ~101 units/model; the
   alternative, ≥1 `lang=ua` title, is ~200–300 units/model). Check `git status`: `scripts/src/youtube-videos.ts` (the
   trial), the videos CSV and the PLAN edits may still be uncommitted.
2. **Target list**: query `registry.current_registration` for the top N (brand, model) pairs (start N≈400) where
   `videoLookup` returns 0 videos; collapse doubled spellings ("LANOS LANOS"), drop trucks/trailers/odd entries, order
   by registrations. Write it out as a reviewable file (brand, model, registrations) and hand-add the Cyrillic aliases
   per model (the trial's `aliases` array is the format); models without an alias fall back to the Latin model name.
3. **Migration + table** `registry.youtube_videos` (next free `NNNN_*.sql`, Drizzle schema in `packages/db`), plus the
   (brand, model) → done/query-count bookkeeping so a run resumes where it stopped.
4. **Turn the trial into the ingest** (`youtube-videos.ts` → real, still dry-run-able): the cascade, filter, language
   bucketing, ≥1 `videos.list` per query, upsert by `youtube_id`, stop cleanly on 403 `quotaExceeded`, `--model`,
   `--limit`, `--dry-run`; pure helpers (alias/dealer/duration filter, `titleLang`) split out with colocated tests.
5. **Generation/year matching** (item 1 above), then **`videoLookup` integration** (item 4) and the UI label.
6. **Run it**: `--limit 10` first, eyeball, then the full list in daily batches (~99 models/day at 10,000 units);
   watch the units counter the script prints.
7. **CSV + wiring**: `export:youtube-videos:csv`, `ingest:youtube-videos:csv` into `ingest:ratings:csv`, root
   `package.json` scripts, the CLAUDE.md command list; commit the seed.
8. **Verify** (the "Done when" checks) and measure again: share of the top-400 pairs with ≥1 video (was 74.1% of
   registrations), share of lookups with a year-matched video.

### Auto news (RSS) ✅ v1 BUILT (2026-10-05)

Moved from PLAN.md 2026-10-05. Open items (cron, Hot toggle, measure step, more sources, backfill) stay in PLAN.md "Step 2d".

**What was built:**

- **Sources are data, not code:** `scripts/news-sources.json` (Zod-checked in `scripts/src/news-parse.ts`): `id`, `name`, `url`, `lang`,
  `enabled`, optional `onlyCategories` (whole-site feeds: keep only items carrying one of these `<category>` values, exact + case-insensitive),
  `note`. Edit that file to add / disable / retune a feed — no code change.
- **Ingest** `pnpm ingest:news` (`scripts/src/news.ts`): fetch each enabled feed (1 s apart, UA `carsua.app-ingest/1.0`, 20 s timeout), **checks the
  host's robots.txt first** (`infocar-robots.ts`; a disallowed feed is reported `SKIPPED`), decodes the charset from the XML declaration (infocar =
  windows-1251), parses RSS 2.0 with cheerio (CDATA; image from `<enclosure>` / `media:content` / the first `<img>` in the description; summary =
  plain text ≤300 chars), applies `onlyCategories`, tags every headline once (`tagNews` in `packages/shared/src/newsLookup.ts`: brand via
  `findBrandSlug` over title → feed categories → summary; model = longest infocar catalog slug of that brand spelled in the **title** via
  `namesModel`; year via `titleYear`), upserts by url into `registry.news_items` (migration `0032_news_items.sql`), prunes rows older than
  `--keep-days` (180). A failing or empty feed is reported and skipped; it never fails the run. `--source <id>` (repeatable), `--dry-run`, `--list`.
  Idempotent — run on demand now, a scheduler on the VPS later (every ~6 h; hourly for whole-site feeds with a tiny window). No CSV seed (ephemeral).
- **Lookup** `newsLookup` (`packages/shared`): brand rows → the model's items first (same model year before newer, then newest) → brand-only
  items (cap `MAX_BRAND_ONLY_NEWS` = 4), max `MAX_NEWS` = 8; each item carries `match: 'model' | 'brand'`. Unknown or newsless brand → empty (no general
  fallback on a plate page).
- **API** `GET /api/news?brand=&model=&year=&lang=` (`apps/api/src/news/`), `Cache-Control: public, max-age=3600`; without `brand` it returns
  the latest `MAX_LATEST_NEWS` = 12 overall (homepage). `lang=uk` filters to Ukrainian-language items — **the Ukrainian UI sends it, ru/en show
  everything** (`newsLangFilter` in `apps/web/src/lib/news.ts`). Not in the persisted offline groups (`['news', …]` query keys), short `staleTime`.
- **UI:** homepage `NewsTicker` (lazy, after the statistics panels; CSS-only two-copy marquee, 14 s per card, pauses on hover/focus,
  reduced-motion = scrollable row); on a result card a collapsed **📰 News section, last** (`NewsSection`, ❓ `section.about.news`, share link
  `?section=news`, thumbnail-left rows via `NewsCard horizontal`); and a desktop-only (≥1400 px) fixed right-hand `NewsWidget` that fetches as soon as the
  car is known, renders nothing without news and fades in after ~80 px of scroll. `NewsGroups` ("About <make model>" / "About <make>") is shared.
  A bare-car-name headline from the infocar `new-models` feed is shown as "New model: <name>" (`newsTitle`).
- Tests: `newsLookup.test.ts` (tagger + lookup), `news-parse.test.ts` (parser, summary cap, windows-1251, sources schema, `hasCategory`, `matchesUrl`). A source may also set `excludeUrls` (regex list on the item link) — for whole-site feeds with no usable `<category>` (Car and Driver).

**Sources verified 2026-10-05** (`curl` + robots.txt + a tagger run over the real items):

| Source                                                      | Verdict                                                          | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| news.infocar.ua `news.php` / `new-models.php` / `tests.php` | ✅ enabled                                                       | 100 / 20 / 50 items; windows-1251; 66 % / 85 % / 96 % tagged with a make, 23 / 9 / 41 with a model                                                                                                                                                                                                                                                                                                                                                              |
| eauto.org.ua `rss.xml`                                      | ✅ enabled                                                       | 50 items, market analytics, mostly untagged (general news)                                                                                                                                                                                                                                                                                                                                                                                                      |
| autoua.net `/rss/`                                          | ✅ enabled                                                       | 20 items over ~10 days, ru, all with images, 19/20 make, 11/20 model; its `<category>` is dirty — the title is the source                                                                                                                                                                                                                                                                                                                                       |
| mezha.ua `/feed/`                                           | ❌ disabled 2026-11-28 (was `onlyCategories` Авто/Електромобілі) | whole-site tech feed, only 10 items (~3 h); 0 car items at test time; its car articles carry the tags Авто / Електромобілі + the make **Disabled 2026-11-28:** Cloudflare "managed challenge" (`403`, `cf-mitigated: challenge`) on the Contabo VPS IP, `200` from a home IP with the same user agent; the VPS never fetched it (the 5 items came from the seed). Not worked around (no proxies or browser spoofing); re-enable if mezha.ua allowlists the VPS. |
| caranddriver.com `/rss/all.xml/`                            | ✅ enabled (en) with `excludeUrls`                               | added 2026-10-05; 50 items ≈ 1 day, no `<category>`, `<media:content>` images; `excludeUrls: ["/photos/", "/auto-loans/", "/shopping-advice/"]` drops ~40 % (galleries, loans); 22/30 make, 10/30 model                                                                                                                                                                                                                                                         |
| motor1.com `/rss/news/all/`                                 | ✅ enabled (en)                                                  | added 2026-10-05; 20 news items, `<enclosure>` images; 16/20 make, 3/20 model                                                                                                                                                                                                                                                                                                                                                                                   |
| carscoops.com `/category/news/feed/` · `/tag/reviews/feed/` | ✅ enabled (en)                                                  | added 2026-10-05; 18 + 18 items; full-content feeds (260 / 800 KB, only the ≤300-char summary is kept), robots.txt empty; 11/18 + 17/18 make, 5 + 9 model; reviews feed updates slowly                                                                                                                                                                                                                                                                          |
| novyny.live `/rss/news_ua.rss`                              | ✅ enabled with `onlyCategories: ["Авто"]`                       | 146 items ≈ 1 day, ~8 "Авто"/day, empty `<description>`, avif images, only ~1 in 8 names a make (the rest show on the homepage ticker only); "Транспорт" is railways — not kept                                                                                                                                                                                                                                                                                 |
| itc.ua `/ua/feed/`                                          | ❌ rejected                                                      | robots.txt `Disallow: */feed/` — covered by the HTML tag crawl (`ingest:press`) instead                                                                                                                                                                                                                                                                                                                                                                         |
| 24tv.ua `rss/all.xml`                                       | ❌ rejected (added, then removed)                                | whole-site, ~3 h window, no categories, no auto feed (`/rss/auto.xml` is empty); 0 of 60 headlines named a make                                                                                                                                                                                                                                                                                                                                                 |
| rbc.ua `ukrnet.strong.ukr.rss.xml` / `all.ukr.rss.xml`      | ❌ rejected                                                      | no auto category; 0 of 65 / 402 items name a make                                                                                                                                                                                                                                                                                                                                                                                                               |
| fakty.com.ua `/ua/feed`, telegraf.com.ua `/ukr/rss`         | ❌ rejected                                                      | no auto category; 0 of 20 / 250 items name a make (telegraf's "авто" hits are traffic, washing machines, enlistment offices)                                                                                                                                                                                                                                                                                                                                    |

Lesson: general news sites have no car-model news — only auto-section sites do. Untested candidates: auto.ria.com/news, autocentre.ua, avtoradnyk,
nv.ua/auto. (mezha: see its row above, blocked from the VPS.) A mezha backfill is possible from the HTML tag pages (`mezha.ua/tag/avto/`, ~110 pages, robots allow it), not from RSS.

#### Original plan and agreed strategy (2026-10-04)

**Step 2d — Auto news (RSS): v1 built 2026-10-05** (`pnpm ingest:news`, `scripts/news-sources.json`, `registry.news_items`, `GET /api/news`, homepage `NewsTicker` + desktop-only scroll-in `NewsWidget` on plate/VIN pages; not yet: cron, Hot toggle, more feeds, measure step). Original plan: A "News" subsection/toggle that shows recent Ukrainian
auto-news headlines relevant to the car (make+model+year → make+model → make only). Links + facts only (title, ≤300-char
description, image URL, date, url) — never republish article text.
**Feed findings (measured 2026-10-04, all plain HTTP 200, robots allow):**

- `https://eauto.org.ua/rss` is the _how-to_ HTML page; the real feed is `https://eauto.org.ua/rss.xml` (UTF-8, 50 items, uk;
  `?lang=en` exists). Market analytics from Інститут досліджень авторинку (prices, sales, registrations). **No `<category>`**
  — make/model must come from title text. Mostly market-wide, few car-specific items.
- `https://autoua.net/rss/` (UTF-8, ru, 20 items, `autonews.autoua.net` links + `<enclosure>` image). **Has `<category>`
  tags but dirty** (brand names "Toyota"/"Tesla" mixed with `electric.vehicle`, `china`, `США`) — usable as a hint, but
  the title is the primary source. Only latest 20 → needs periodic polling to accumulate.
- infocar.ua page_106 lists the real feeds (windows-1251 — decode with `TextDecoder('windows-1251')`; `<category>` is
  generic "Авто"/body-type, **not** a brand): `news.infocar.ua/rss/news.php` (**100 items**, uk), `/rss/new-models.php`
  (20; title = "Volvo XC40", link host `volvo-xc40.infocar.ua` and `_id7424` = **exact catalog model**, already in
  `infocar_versions` → best match quality), `/rss/articles.php` (50, evergreen history/advice), `/rss/tests.php` (test
  drives), `/rss/video.php`, `/rss/reviews.php` (30 owner reviews, `<category>` = brand, link has `/brand/model/year/`;
  overlaps the existing infocar reviews crawl — skip). `avtobazar.infocar.ua/rss/bazar.php` is classifieds — skip.
- Other candidates to check later (not fetched): autocentre.ua, auto.ria.com/news RSS, avtoradnyk, nv.ua/auto, 24tv auto.

**Agreed strategy (2026-10-04) — supersedes the items below where they differ.** One daily (later every 6 h — infocar
news' 100-item window is only ~2-4 days) job merges all feeds into a single store; plate requests never touch the
sources, they filter the store on demand.

1. **Merge, don't overwrite.** Key by URL, upsert, prune > 180 days. A rolling archive keeps brand-only news available
   after the short feed windows roll over.
2. **Tag once at ingest** (`brandSlug`/`modelSlug`/`year` stored per item); the request is a filter, not a title scan.
3. **Store: table `registry.news_items` preferred** (consistent with `owner_posts`, safe with API and cron on different
   hosts). A gitignored `data/news.json` (temp file + atomic rename, API caches it in memory and reloads on mtime change)
   is acceptable only if both run on the same box. Decide when building.
4. **Fallback tiers, each capped and labelled in the response** (`match: model | brand | general`): brand+model(+year) →
   brand+model → brand only → general latest. General news only fills slots left over, never displaces real brand news.
5. **Response caching:** `Cache-Control: public, max-age=3600`; `/api/news` stays out of the persisted offline cache (or a
   very short maxAge).
6. **Polite fetching:** conditional GET (ETag/If-Modified-Since), identifying User-Agent, a failing feed must not fail the
   run, log items per source and warn on a source returning 0 items (feed broke). windows-1251 decode for infocar.
7. **Display only** title, short summary, image URL, source, date, link out — no article text, images hotlinked lazily.
8. **Run:** manual `pnpm ingest:news` locally; cron on the VPS in Phase 4.
   Build order: parsers + fixtures (per-feed, pure, tested) → tagger + tests on real titles → table/migration + merge/prune
   → `newsLookup` in `packages/shared` + `/api/news` → UI section → measure (step 7 below).

**Original design.** Feeds only hold the latest N items, so news is **polled into a table and accumulated**, not fetched
live per request (same persisted-catalog pattern as `owner_posts`).

1. **Migration `0026_*`** (renumber if topgear lands first) `registry.news_items`: `url` PK, `source` (enum-ish text),
   `title`, `summary` (trimmed, tags stripped), `image_url`, `published_at`, `lang`, `brand_slug` (nullable),
   `model_slug` (nullable), `year_from`/`year_to` (nullable, only when the title names a year/generation), `kind`
   (`news` | `hot`), `fetched_at`. Indexes `(brand_slug, model_slug, published_at desc)`, `(published_at desc)`.
2. **Tagging (`scripts/src/news-tag.ts`, pure + unit-tested on real titles).** Reuse `infocarBrandSlug` (alias table
   already handles Cyrillic/Latin) over title+summary; model = longest catalog model name for that brand found in the
   title (`infocar_versions` slugs; whole-word, case-insensitive, ≥2 chars, ban ambiguous names like "Up"/"X"/"E"); year =
   4-digit 2000-2030 in the title only. Source hints: infocar `new-models` link host/`_idN` gives brand+model directly;
   autoua `<category>` brand if it resolves via `infocarBrandSlug`. Unmatched items keep null brand and still appear in
   the generic "latest news" strip. Windows-1251 + CDATA + `<img>`-in-description handling in the parser.
3. **`scripts/src/news.ts` + `pnpm ingest:news`** (`--source eauto|autoua|infocar-news|infocar-new-models`, `--dry-run`):
   fetch each feed (conditional GET with ETag/Last-Modified if sent, 1 req/s, set UA), upsert by `url` (idempotent).
   Cheap enough to run hourly; later the VPS cron / a Nest `@Cron` job (Phase 4). No CSV seed (ephemeral data) — but add a
   tiny retention rule (drop > 18 months, keep rows with a model match longer).
4. **Hot news.** Define `kind='hot'` at query time, not by a source flag: published ≤ 7 days AND (model match OR
   source = infocar new-models). Avoids inventing an editorial signal; a real "hot" ranking (clicks) is Phase 5.
5. **Lookup `newsLookup(rows, brand, model, year)` in `packages/shared`**: tiers 1) brand+model(+year within generation
   range if the item has one), 2) brand+model, 3) brand only (cap 3 so it doesn't drown tiers 1-2); newest first inside a
   tier, max ~10 total; each item carries `match: 'model' | 'brand'` so the UI can label "about your model" vs "about
   {Make}". Zod response schema; `news[]` on `GET /api/reviews` **or** a new `GET /api/news?brand=&model=&year=` — prefer
   the separate endpoint: news changes hourly while reviews are near-static, and it keeps the persisted offline cache of
   `/api/reviews` from going stale (add `/api/news` to `lib/offline-cache.ts` with a short maxAge or leave online-only).
6. **UI — decision to make when building (investigate in a browser):** (a) a **News** `SourceGroup` inside `ReviewLinks`
   (cheapest, consistent), or (b) its own collapsible `SectionHeader` section under reviews with a **News / Hot** toggle
   (two chips; Hot hidden if empty). Recommendation: (b) — news is time-bound and a different intent from reviews; reuse
   `SectionHeader` + the show-5/"Show N more" pattern; source favicon + date + 2-line clamp; en/ua/ru strings. Feed
   languages are uk/ru — show as-is with a small `UA`/`RU` chip like the DRIVE2 links (no translation).
7. **Measure:** items/day per source, % tagged with a brand / model, and for the top-50 registry (brand, model) pairs how
   many have ≥1 news item in 30/180 days (expect most popular brands yes, most models no → the brand-only tier matters).
8. **Risks / limits:** title-matching false positives (model names that are common words: Polo, Fit, Up, Note, Jazz —
   require brand co-occurrence); ru text for some sources; feeds only keep recent items so a new DB starts empty until
   polled (backfill = none; infocar news `news.infocar.ua` paging could backfill, check robots first); copyright → link
   - short summary only, always link out and attribute the source.

### VIN photo search ✅ BUILT (first slice + second slice, 2026-10-05)

A "VIN photo" button, **last** in the search row (after AR). Deliberately no AR/live mode: a VIN needs a sharp
still, and plate-style frame tracking buys nothing. Both phones and desktop use the plain image picker.

**Flow.** `VinSearchButton` → `usePlateRecognition.recognizeVin` (same hook as plates, `mode: 'plate' | 'vin'`) →

1. `lib/vin-barcode.ts`: browser `BarcodeDetector` (Chromium only; code_128/code_39/data_matrix/qr) — exact, free;
2. else `POST /api/recognize/vin` (`VinRecognizeService`, throttled 30/min, needs `ALPR_LOCAL_URL`) →
   `services/alpr` `POST /recognize/vin`: RapidOCR (`rapidocr-onnxruntime`, models bundled in the wheel, ONNX CPU)
   returns raw text lines + scores only;
3. `extractVins` (`packages/shared/src/vin-read.ts`) finds and ranks VINs; the response is
   `vinRecognizeResponseSchema` (`candidates: { vin, score, checkDigitOk, box? }[]`); the top one is navigated to.
   404 → `recognize.noVin`.

The recognize controller moved from `api/recognize/plate` to `api/recognize` (`plate/local`, `plate/cloud`, `vin`) —
plate URLs are unchanged.

**Why a separate model, shared UI.** `fast-alpr` is trained on short plate crops and can't emit 17 characters; a
general text OCR can. Capture UI, hook, route shape and navigation are shared.

**Ranking lesson (bug found on a real registration certificate).** The first version sorted candidates by check
digit, then confidence, over every 17-char window of every line and of each line glued to the next. A certificate is
full of other text; the I→1 / O→0 remap made labels like "Vehicleidentification number" fit the VIN alphabet, and
~1 in 11 junk windows pass the check digit by chance — while the real EU-built VIN (Kia, Slovakia) fails it. A junk
window won. Fix: rank by **source** first (a line that is exactly 17 chars > a window inside a longer line > a VIN
wrapped over two fragments that are each <17 chars and both used), then check digit, then OCR score; windows must
end in 4 digits (ISO 3779), exact lines need ≥3 digits. Regression tests use that certificate's OCR lines. The check
digit stays a ranking hint, never a rejection (mandatory in North America only). Known trade-off: a VIN inside a
longer line that doesn't end in 4 digits is missed.

**VIN photos skip plate-specific UI.** `PhotoThumbnail.mode`: no EXIF date/GPS row (EXIF isn't even read), no
"photo is N years old / before registry" warnings (a VIN never changes); a VIN-specific quality tip
(`recognize.photoTipsVin`) and, since the second slice, a VIN-specific misread warning (`recognize.accuracyWarningVin`).

**Checked on real photos:** 3 windshield/door-jamb photos OK; the registration certificate OK after the ranking fix;
a stock photo of a VIN on a rain-covered windshield shows only 15 characters (cropped), so it correctly yields "not
found". **Not done:** eval set, multi-frame voting, LLM fallback, water/glare tuning — see PLAN.md.

#### Second slice (2026-10-05): outlines + found list, stamped VINs, junk rejection, offline VIN-prefix fallback

Triggered by real user photos that failed or returned junk. What changed and why:

- **Outlines + "Also found" chips.** `services/alpr` `/recognize/vin` now returns each text line with a `box` (fractions
  of the image, like the plate boxes). `extractVins` carries a box per VIN: a VIN word inside a longer line gets that
  word's slice of the line box (character position, horizontal lines only), a wrapped VIN gets the union of both lines.
  The client maps VIN reads onto the plate-candidate shape (`plate: vin`), so `PhotoPlateBoxes` / `PlateCandidates`
  work unchanged. A barcode read has no box.
- **Junk rejection (all found on real photos; each has a regression test in `vin-read.test.ts`).**
  - Badge/watermark text fits the VIN alphabet after the O→0 / I→1 remap ("MINI COOPER CLUBMAN" →
    `M1N1C00PERCLUBMAN`, stock-photo "IMAGE ID: 2701628693" → `1MAGE1D2701628693`). Rules: a 17-char _line_ needs a
    numeric 4-char tail **or** a passing check digit; a line with `:` `/` `-` or a letters-only word of 5+ letters is
    never glued into one VIN-shaped string (its words are still read one by one — a 17-char word like the VIN in
    `V.I.N WMW…` counts as an exact read, which also removes shifted-window junk).
  - Wrapped-VIN joins need both fragments ≥ 6 chars and, when boxes are known, stacked (second below the first,
    overlapping horizontally, small gap) — otherwise an approval number (`e9·92/61.0065.00`) or scraps from retry
    passes get glued onto a partial read.
  - Stamped VINs are fenced by asterisks that OCR reads as `X` (`XKLATF08Y1VB363636X`, 19 chars) → trimmed.
  - **Look-alike correction by WMI.** A read whose 3-char prefix isn't in the table but is one look-alike swap
    (M/N, 8/B, 5/S, 2/Z, 6/G, 0/D, U/V) from one that is (`NNC…` → Ford Thailand's `MNC…`) is replaced by the fixed
    VIN (the raw read is _not_ listed beside it — same text on the plate, one wrong letter). Only first-3-char
    errors are caught; a misread later in the VIN still needs a human check against the outlined photo.
- **OCR service tuning (`services/alpr/app.py`, rebuild with `pnpm alpr:build` + `alpr:up`).** `unclip_ratio=2.5`
  (merges spaced characters; fixed a misread letter on a Nissan chassis plate); the image is **padded** before OCR
  (a VIN touching the photo edge — a tight crop — lost its first letter once `unclip` grew boxes past the edge), boxes
  mapped back to the original frame; when the plain pass yields no VIN-shaped line (≥ 12 alnum chars, ≥ 4 digits) it
  retries on width-**squeezed** copies (×0.5, ×0.35, with/without CLAHE) — embossed/stamped characters with wide gaps
  are otherwise detected as scraps or not at all (the Audi door-jamb stamp `*WAUZZZ8E02A048406*` only reads this way).
  Only VIN-shaped lines are taken from the retries. A no-VIN photo now costs up to 4 extra OCR passes (~1-3 s here;
  the API's upstream timeout is 15 s). Tried and **rejected**: grayscale + CLAHE + 2× upscale, and inverted — made
  things worse on the dotted-metal photo.
- **Gotcha: `@carplates/shared` is consumed from `dist`.** The API (and web) resolve the package through its built
  `dist/`, so a change in `packages/shared/src` is invisible to the running API until `pnpm --filter @carplates/shared
build` ("still the old result"). The PWA also needs a hard refresh after a web rebuild.
- **Offline WMI fallback + labelled gap fields (VIN decode page).** NHTSA vPIC only has detail for US/Canada-market
  vehicles; for a VIN it doesn't know the Overview used to be empty or "—". `packages/shared/src/wmi.ts` is a curated
  table (≈190 prefixes: KR/JP/CN/EU/RU/UA/TH/IN/US + a country-by-first-chars fallback; `lookupWmi`, `hasKnownWmi`).
  `buildFallback` (`apps/web/src/components/vin/helpers.ts`) fills **only** what NHTSA left empty, priority NHTSA >
  our registry record for that VIN > VIN prefix > year code, each value carrying its source. UI: dashed
  "≈ registry / VIN prefix / year code" chips (`VinDerivedChip`, tooltip) + an explanatory note (`VinFallbackNote`,
  lists only the sources used); the Raw tab is untouched. Client-side only — no API/schema change, so users' offline
  caches survive.
  - The VIN-parts tooltips now spell out WMI / VDS (positions 1–3: country/region, maker, type; positions 4–8:
    manufacturer-defined, decodable only by NHTSA for US-market cars or the maker's catalog) and mark prefix-derived
    values; the VDS tooltip says "NHTSA has no decode, raw code …" when it has none.
  - Overview sections with no data (Engine & weight / Built in / All details) are hidden entirely, heading included
    (`hasEngineData` / `hasOriginData` / `groupFields`).
  - Not offline-decodable by design: model/trim/engine (manufacturer-specific) and Japanese domestic _frame numbers_
    (`NCP51-1234567` — not a 17-char VIN; only manufacturer parts catalogs decode them).
- **Checked on real photos (through the live API):** MINI `WMWLN5105J2H03769`, Hyundai `KM8J33A4XMU312822`, Nissan
  `PN8EAAC24TCA14792` (stock photo with watermark), door-sill stamp `KLATF08Y1VB363636`, Audi stamp
  `WAUZZZ8E02A048406`, Ford Thailand plate `MNCLSFE405W491230` (after the M/N fix) — all found; a Toyota
  certification label (model/paint codes, **no VIN printed**) correctly 404s. **Still failing:** a Jincheng engine plate
  (`LJCPCBLCX11000237`) — the detector reads only the last 14 characters (`PCBLCX11000237`), so nothing is returned
  (better than the 5 junk candidates it produced before the join rules); a tight crop of the VIN line works.
  `AAJ3030150S100354` is not a valid VIN (position 10 is `0`, unknown WMI) — NHTSA's error text explains it.
- **Not done / ideas:** a "VIN looks malformed / prefix not recognised" note and a check-digit warning for VINs
  where NHTSA gives no verdict; a second recognizer pass on the cropped VIN band (would likely fix the Jincheng
  case); editing a candidate before searching.

### Auto news archive (/news) ✅ BUILT (2026-10-06, `c04716c`)

Follow-up to "Auto news (RSS)" above; open items stay in PLAN.md "Step 2d". Not verified in a browser by the author of this note.

- **Route** `/news` (`apps/web/src/routes/news/NewsRoute.tsx`, lazy-loaded in `App.tsx`): newest first, 10 per page (`NEWS_PAGE_SIZE`), a chip per outlet
  (`NEWS_SOURCE_GROUPS` in `lib/news.ts`: infocar.ua = 3 feeds, eauto, autoua, mezha, novyny.live, Car and Driver, Motor1, Carscoops = 2 feeds), a date-sort toggle and a title
  search (opens on demand, 350 ms debounce, ≥ 3 characters = `NEWS_SEARCH_MIN_CHARS`). The whole view lives in URL params `source` / `q` / `order` / `page`, so it is shareable.
  The UI language narrows the items the same way the plate-page widget does (`newsLangFilter`: Ukrainian UI shows Ukrainian items only).
- **API** `GET /api/news/list?source=&q=&order=&lang=&page=&pageSize=` (`apps/api/src/news/`): `source` = comma-separated feed ids (≤ 20), `q` = 3-100 characters matched
  case-insensitively against the title with LIKE wildcards escaped, `order` asc|desc (default desc), `pageSize` 1-50 (default 10); `Cache-Control: public, max-age=600`.
  The response adds `total`, `page`, `pageSize` and `sources` (per-feed counts over the **language slice only**, so the chips' numbers don't change with the selected chips).
  Schemas `newsPageResponseSchema` in `@carplates/shared`; `newsItemSchema.match` is `null` for archive rows.
- **Entry points:** a "📰 News" link in the sidebar (`nav.news`) and a "more →" link beside the homepage ticker's heading (`news.more`); link-preview meta for `/news` in `apps/api/src/spa/spa-text.ts` (ua/ru/en).
- **Caching:** live data only — not in the persisted offline cache (`['news-page', …]` keys), never prefetched.

### 360° view polish ✅ BUILT (2026-10-06, `65bd114`)

Follow-up to "Step 2e — CarShow360 360° galleries"; only the modal changed (`Model360Modal`, `Model360Button`, `lib/model360.ts`). Not verified in a browser by the author of this note.

- **Readable generation labels:** a gallery whose label is only a roman numeral ("III") read like a dummy chip — `model360ChipLabel` spells it out ("III generation", i18n `model360.generation`); other labels pass through.
- **Segmented exterior / interior toggle** in the modal.
- **View in the share link:** the `tab` param is `<galleryId>` for the cabin view (the default) and `<galleryId>-ext` for the exterior (`model360ShareTab` / `parseModel360Tab`); the modal gets `initialInterior` next to `initialId`.

### Brand YouTube channel videos ✅ BUILT (2026-10-06, `68fb513`)

Requested and built the same day (open items are in PLAN.md "Step 2f"). Goal: a free, anonymous "what is the make posting" feed on result cards. The first idea (an X/Twitter timeline panel) did not work; YouTube channel feeds did.

**What was built:**

- **Table** `registry.social_posts` (migration `0033_social_posts.sql`; `url` PK, `platform` default `youtube`, `channel`, `title`, `summary` ≤ 300 chars, `image_url`, `published_at`, `fetched_at`; index on `(channel, published_at desc)`). Facts + links only — nothing is re-hosted.
- **Channels** are code, not a JSON file: `SOCIAL_CHANNELS` in `packages/shared/src/socialChannels.ts` — **54 channels = 50 makes (keyed by infocar brand slug) + 4 parent groups** (`group:bmw-group`,
  `group:gm`, `group:renault-group`, `group:hyundai-group`), each with a verified YouTube channel id. `socialChannelsFor(brand)` returns the make's channel first, then its group's; the API and the
  ingest share the table, so there is one source of truth (a JSON file in `scripts/` would not be visible to the API).
- **Ingest** `pnpm ingest:social` (`scripts/src/social.ts` + `social-parse.ts`, tested): fetches `youtube.com/feeds/videos.xml?channel_id=…` per channel (1 s apart, 20 s timeout, ~1 min total) —
  public Atom, **no API key and no quota**, the channel's latest ~15 uploads (title, `media:thumbnail`, `media:description`, date). Upsert by `url`; rows older than `--keep-days` (365) pruned; `--channel`
  (`audi`, `group:gm`), `--dry-run`, `--list`. A dead feed is reported, never fails the run. **It prints the feed's own channel title next to the configured name**, which is how wrong ids were caught.
  First run: 783 videos upserted, 749 in the table after pruning. Not part of `ingest:all`; no CSV seed (daily in SCHEDULE.md).
- **API** `GET /api/social?brand=` (`apps/api/src/social/`): per channel (make, then group) the 8 latest rows; a channel without rows is omitted; unknown brand → `{ channels: [] }`; `Cache-Control: public, max-age=3600`.
- **UI:** the result card's collapsed section was renamed from "Video reviews" to **"Videos"** (ua "Відео", ru "Видео"; share/export section id stays `videos`). `VideoReviews` shows infocar's model videos ("This model"), then
  `BrandChannelVideos` ("Official channel": a link to the channel plus a Make / Group toggle when both channels exist). `InfocarVideos` became the generic `VideoStrip` (thumbnail → `YouTubeModal`; the iframe is
  only created on click), used by both. Both queries run only once the section is opened (`socialQuery`, live data, not in the persisted offline cache); a failing channel feed leaves the model videos untouched.
  Checked in a browser on Audi КА6336СК only: 6 model videos + 8 Audi channel videos, and no left panel.

**Discovery (2026-10-06, throwaway script in the scratchpad — handles tried: brand name, then variants):**

- **YouTube** `youtube.com/@<handle>` → `<link rel="canonical" …/channel/UC…>` gives the channel id, but handles can resolve to unrelated channels (`@HyundaiGlobal` = a person, `@BYD` / `@TriumphMotorcycles` = spam
  / a person), so every id was kept only after the feed's own title matched. **Dropped** (empty or stale feed): Dacia, Land Rover, Kawasaki, Triumph (the real "Triumph Motorcycles" channel's feed was empty), Volkswagen Group (`vwgroup`),
  DS (last upload 2012), JLR (2023), Citroën global (one 2010 video → `Citroën do Brasil` used instead). Geely International has only 2 videos. Stellantis: no channel under any handle tried.
- **X / Twitter timeline embed — rejected.** Built first (left-hand panel, `platform.twitter.com/widgets.js` `createTimeline`); in a real browser the request
  `syndication.twitter.com/srv/timeline-profile/screen-name/<handle>` returned **429**, so the box stayed empty, the script reports success anyway (no way to detect it), and it sets X cookies. The X API has no free read tier.
  All X code was removed before it was ever committed.
- **Bluesky — rejected.** `public.api.bsky.app` is open and free, but brand-named handles are mostly squatters or random people (`bmw.bsky.social` = "BD - e/acc", `chevrolet.bsky.social` = "Nissan Honda"),
  the genuine brand accounts have 0-few posts, and ownership cannot be verified automatically. (A keyword-search Bluesky widget that needs no handles was built later the same day — see "Side widgets".)
- **Left-hand "Brand videos" side panel** (a `NewsWidget` twin on the left gutter) was built on top of the YouTube data and removed the same day in favour of the Videos section; the gutter is free for other widgets (the Bluesky + share-price column now uses it — see "Side widgets").

### Side widgets: Bluesky posts + share price ✅ BUILT (2026-10-06, `037f7a7`, `7b225cb`, `c8d9950`)

Desktop-only widgets in the gutters beside a plate result. Open items are in PLAN.md "Side widgets".

- **Gating** (`useSideWidgetsVisible`): the widgets mount — chunk **and** fetch — only at ≥ 1400 px, online, after the first scroll, and slide in with `starting:` variants. Each is dismissible for the current route. Their chunks
  (`NewsWidget`, `BlueskyWidget`, `StockWidget`) are excluded from the PWA precache in `vite.config.ts` (live third-party data, only mounted online). They also show after a _photo_ search that resolves to a vehicle (`c8d9950` dropped
  the `!photo` gate in `SearchRoute`; recognition errors still hide them).
- **Layout:** News on the right; **Bluesky (top) and share price (below) share one fixed left column** — either alone takes the top slot, and `BlueskyWidget` flows inside that column instead of being fixed itself.
- **Bluesky** (`lib/bluesky.ts`, `BlueskyPostCard`, `BlueskyWidget`): a keyword _search_, not brand handles — `app.bsky.feed.searchPosts` on `MAKE MODEL (YEAR)`, falling back to `MAKE MODEL`; fetches 25, drops text-less
  posts and authors carrying the `!no-unauthenticated` opt-out label, shows 2 (text + image / link-card thumb) with a "More on Bluesky" link. Zod-validated in the browser (`zod` added to `apps/web`); plate results only; hidden when
  there are no posts. This is a different use from the "Bluesky — rejected" handle idea under _Brand YouTube channel videos_ (that one needed verified brand accounts; a search needs none).
- **Share price** (`GET /api/stocks?brand=&range=1d|1mo|1y`, `apps/api/src/stocks/`; `stockCompanies.ts` + `stockResponseSchema` in `@carplates/shared`): the listed company behind the make (infocar brand slug → company, parent-group
  fallback; **32 Yahoo tickers**). The API proxies Yahoo Finance's unofficial chart endpoint (`query1.finance.yahoo.com/v8/finance/chart`; browsers can't call it — CORS), 5-min in-memory cache (200 entries), stale-on-error, 10 s timeout;
  `company: null` when the brand has no listing. Web: `StockWidget` + a dependency-free SVG `StockChart` (price, ▲/▼ %, 1D/1M/1Y chips, Yahoo link).
- **News widget:** shows at most 3 items plus a "More news" link to `/news?q=<make model>` (make only when there are no model-level headlines). The `/news` page got a **Reset** button (visible when not at defaults) restoring
  source chips, search and sort order. `NewsSection` on the result card now fetches after the first scroll on wide screens (or for `?section=news`), so `/api/news` loads together with the side widgets through the shared query.
- **Sidebar:** the drawer now also closes after toggling the theme, like the nav links and language buttons.

### Skeleton placeholders ✅ BUILT (2026-10-06, `de0a53c`)

`ui/Skeleton` (pulse block); `StatsSkeleton` (registry + rating variants) and `StatsMapSkeleton` replace the "Loading…" spinners on `/stats`, `/fuel`, `/safety` and the map view; `HomeStatsSkeleton` (top + models
variants) fills the homepage top-5, CO₂ and crash-test sections while loading, so the news ticker below doesn't jump when the data arrives.

### About page: new sources and icons ✅ BUILT (2026-10-06, `9b974fd`)

Wikimedia Commons, Bluesky, Yahoo Finance and Travic added to the sources list (ua/ru/en); the YouTube entry mentions Dream Trips ISS and the brand channel uploads. Each source shows a 32 px `SourceAvatar` from
`apps/web/public/icons/sources/` (24 logos, 64 px WebP plus 4 SVGs).

2026-10-11: Google Translate and Hugging Face / OPUS-MT (the on-device "Translate" sources) added; Wikidata and DVSA got logos (`wikidata.svg`, `dvsa.svg`, `huggingface.svg`). Euro NCAP stays logo-less (its terms forbid reusing the mark).

### Accounts, stage A — Google sign-in, paid-feature opt-ins, admin ✅ BUILT (2026-10-06, uncommitted when written)

Phase 5's first slice; the open stages (pricing, backlog, profile page) stay in PLAN.md "Phase 5".

- **Decision: own thin auth — no auth SaaS, no Passport, no `google-auth-library`.** The stack already has Nest + Postgres; an ID-token verify is ~100 lines and avoids a vendor, per-MAU pricing and a second user store
  (Auth0/Clerk/Firebase/Supabase rejected for that reason; Better Auth is the pick if email + password lands).
- **Flow:** Google Identity Services renders the button (script loaded only when the sign-in popover opens, online only) → the page gets an ID token → `POST /api/auth/google` verifies it locally against Google's JWKS
  (`apps/api/src/auth/google-id-token.ts`: RS256 signature, `iss`, `aud` = our client id, `exp`/`iat` with 60 s skew, `email_verified`; keys cached per `Cache-Control: max-age`, re-fetched at most once a minute on an unknown `kid`)
  → an opaque 256-bit session token in an **httpOnly, SameSite=Lax, Secure (production) cookie `carsua_sid`**; the DB stores only its SHA-256. Sliding `SESSION_TTL_DAYS` (30) lifetime, extended once past half. SameSite=Lax is the
  CSRF guard (JSON-only API, no mutating GETs). Expired sessions are purged on each sign-in.
- **Button language:** Google ignores `renderButton({ locale })` (the button iframe URL carries no language); the language comes from `?hl=` on the script URL, so `loadGoogleIdentity(hl)` drops the old script and loads a fresh
  copy on every UI-language change (ua→`uk`, ru, en). Checked in a browser: one script, one button, "Вход через аккаунт Google" in Russian.
- **DB** — new **`app` schema**, migration `0034_app_accounts.sql` (kept apart from the derived `registry`): `users` (unique lower-cased email, `role user|admin`), `auth_identities (provider, subject)` (one user can later link
  password/other providers by verified email), `sessions`, `user_features (user_id, feature, enabled, updated_at)`. All FKs `ON DELETE CASCADE`, so deleting a user wipes everything.
- **API:** `GET /api/auth/config` · `GET /api/auth/me` (anonymous = `200 {user:null}`) · `POST /api/auth/google` (20 / 15 min) · `POST /api/auth/logout` · `DELETE /api/auth/me` · `GET|PUT /api/features` (SessionGuard) ·
  `GET /api/admin/users` (AdminGuard). Controllers return `WithSessionCookie` and a global interceptor sets/clears the cookie (no `@Res()`). Contract in `packages/shared/src/account.ts` — **deliberately not in `schemas.ts`**, whose
  hash is the offline-cache buster. Env: `GOOGLE_CLIENT_ID` (not a secret; absent → `auth/config` says `null`, sign-in answers 503), `SESSION_TTL_DAYS`.
- **Admin = DB only:** `UPDATE app.users SET role='admin' WHERE email='you@gmail.com';` (the user must have signed in once). Admins see everything a user sees plus `/admin` (accounts + which features each switched on). No API grants roles.
- **Web:** `LoginButton` in the header right of the layers button (person icon → avatar), `AccountMenu` (name/email, admin badge, Paid features, Admin, Sign out, Delete account), `DeleteAccountDialog` (portaled `alertdialog`: what is
  deleted, Cancel focused, Escape/backdrop cancel except while deleting; the header menu ignores clicks from it), `/features` (a checkbox per feature + Save, then "Coming soon" and "Under consideration" lists) and `/admin`. Both routes
  redirect to the homepage when not signed in / not admin / offline. `PaidFeatureSections` adds a **placeholder section on the result card per enabled feature** (platesmania only for plate results, auction history only for VIN
  ones). Auth is server state (`useSession`, TanStack Query), never persisted; **offline the user counts as anonymous** and all account UI disappears. The account chunks (`GoogleSignInButton`, `AccountMenu`, `FeaturesRoute`,
  `AdminRoute`) are excluded from the PWA precache; `/api/*` is not runtime-cached.
- **Adding a paid feature:** extend `PAID_FEATURES` (`packages/shared/src/account.ts`), add `paid.<id>.title|desc|placeholder` i18n keys, `PAID_FEATURE_ICON`, and `APPLIES_TO` in `PaidFeatureSections`.
- **Tests:** `google-id-token.test.ts` (valid token, wrong aud/iss, expired, future, unverified email, tampered payload, unknown kid refetch limit, bad alg) and `session-cookie.test.ts`; endpoints exercised by hand with a throwaway
  user + session (401/403/400 paths, save, admin list, delete). A real Google sign-in has worked end to end (the owner's account exists with a login timestamp, later promoted to admin by SQL).
- **Not done on purpose:** billing, real RIA/Platesmania/auction calls, cloud sync, email login, cookie-consent surface (the session cookie is strictly necessary).

### Accounts — Telegram sign-in ✅ BUILT (2026-10-13)

Second provider next to Google; same session machinery (`carsua_sid`, sliding `SESSION_TTL_DAYS`).

- **Flow:** Telegram Login Widget (script injected only when the sign-in popover opens, `lib/telegram-login.ts`, global callback `carplatesTelegramAuth`) → signed user object → `POST /api/auth/telegram` (20 / 15 min, counted as `login`) →
  `verifyTelegramLogin` (`apps/api/src/auth/telegram-login.ts`): HMAC-SHA256 keyed with SHA256(bot token) over the sorted `key=value` check string (all fields incl. unknown ones), `timingSafeEqual`, `auth_date` ≤ 24 h old / ≤ 60 s in the future.
- **Identity:** `auth_identities ('telegram', <numeric id>)`, stable across renames. **No email, no phone** → migration `0066_users_email_nullable.sql` drops `NOT NULL` on `app.users.email` (unique index keeps NULLs distinct); `SessionUser.email` is `string | null`, UI falls back to name.
  Telegram users are never merged into Google accounts (nothing verified to match on) — linking is the open "add email" item in PLAN.md.
- **Config:** `TELEGRAM_BOT_TOKEN` (secret) + `TELEGRAM_BOT_USERNAME`; both needed, else `auth/config.telegramBotUsername` is `null` and the button is hidden / the route answers 503. BotFather `/setdomain` needs https →
  local test through a tunnel (`cloudflared tunnel --url http://localhost:5173`; the free domain changes on every restart, so re-run `/setdomain`). `localhost` gives "Bot domain invalid".
- **Web:** `TelegramSignInButton` (lazy, `globIgnores`d from the PWA precache) under the Google button in `LoginButton`; `useAuthActions().signInTelegram`.
- **Legal/About:** privacy paragraph `legal.privacy.account.p` and the `about.source.telegram` entry (ua/ru/en) updated; `docs/legal-and-monetization.md` notes provider data.
- **Tests:** `telegram-login.test.ts` (valid, extra signed fields, wrong token, tampered field, expired/future, malformed).

### Accounts, stage A+ — sync, settings, labels, admin statistics ✅ BUILT (2026-10-07)

Five commits on top of stage A; open items stay in PLAN.md "Phase 5 → Stage C".

- **Favorites/history sync** (`apps/api/src/sync/`, web `use-saved-sync-actions.ts`, `SyncBanner`, migration `0035_user_saved_entries.sql`): table `app.user_saved_entries (user_id, list favorite|history, kind plate|vin, value, label, found, date, deleted)`. IndexedDB stays the source of truth; first sign-in merges local + server; deletes are tombstones (`deleted: true`, purged after 30 days); conflicts = newest `date` wins per `kind:value` (client clock clamped by the API). Lists capped at `FAVORITES_LIMIT` 100 / `HISTORY_LIMIT` 200 (oldest dropped, no age expiry). "Cloud sync" removed from the "coming soon" list.
- **/settings** (`apps/api/src/settings/`, `routes/settings/`, `store/settings-store.ts`, `use-user-settings-actions.ts`, migration `0036_user_settings.sql`): one JSON document per user in `app.user_settings`, schema `userSettingsSchema` in `packages/shared/src/account.ts`. localStorage `carplates.user-settings` is the working copy; sync is whole-document last-write-wins by `updatedAt`. Holds the default layer, saved streams (auto-saved when a stream is picked in the layers panel) and ≤ 5 background presets (preset editor + slider rows). For signed-in users the active preset (or built-in defaults) is pushed into `useBackgroundStore`; signed-out behaviour is unchanged.
- **Favorite labels** (migration `0037_saved_entry_tags.sql`, `tags` on saved entries): ≤ 10 labels per user in `userSettings.labels`, managed on `/settings` → Labels (`LabelsTab`), colors auto-assigned from the `--label-N` HDR palette in `global.css`; label ids stored per favorite and assigned from the result card (`FavoriteLabelsButton`) and the favorites list (`LabelChip`).
- **Admin Statistics** (`/admin?tab=stats`, `apps/api/src/usage/`, migration `0038_usage_events.sql`): a global `UsageInterceptor` logs plate/VIN/photo lookups and sign-ins into `app.usage_events` (kind, UI language, found, has-cookie — never the plate/VIN, IP or user id); `GET /api/admin/stats` aggregates it; `GET /api/admin/analytics` proxies PostHog HogQL (10 min cache; env `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID`, optional `POSTHOG_API_HOST`, `SENTRY_ORG_SLUG`). `AdminRoute` split into `AdminUsersTab` + `AdminStatsTab`. A new counted route needs `ROUTE_KINDS` + `USAGE_KINDS` + `admin.stats.kind.*` i18n. Web telemetry init fixed (`lib/telemetry.ts`).
- **Paid features trimmed:** only AUTO.RIA ads is offered for now (`lib/paid-features.ts`); the rest are "coming soon". Sidebar tweaks (`ca969e6`).

### Result-card polish and YouTube fallback in the lookup ✅ (2026-10-06 → 07)

- **Result card** (`4469fa0`): brand-site chip with a dealer badge (`BrandSiteChip`), engine capacity with units, tilt-toggle ("drunk mode") tweak, section-header/export-menu cleanup, Bluesky entity-decoding fix (`lib/bluesky.ts`, tested). Favorites star got a tooltip.
- **YouTube fallback videos** (`9602cd7`): `ReviewsService.lookup` falls back to `registry.youtube_videos` when infocar has no video for the model (dedupe by `youtube_id`, infocar first, `MAX_VIDEOS` caps the section); `videos[].source` (`infocar|youtube`) + `lang` added to the schema; the Videos section notes that fallback videos come from a YouTube search. Ingest: ≥ 5,000-car tier finished and ≥ 1,000 tier started on 2026-10-07 (Day 3; seed CSV re-exported).

### VehiclesDB cross-market data ✅ BUILT (2026-10-07, uncommitted when written)

Research and decisions: `DATASETS_PLAN.md` (four candidate datasets; carguru and sortedcars skipped, gor3a blocked on autoevolution's
reply). Built from the VehiclesDB catalog (https://vehiclesdb.com, release 2026.10.0, **CC BY 4.0**, 14,997 model rows from 15 official
registers incl. Ukraine's).

- **Data layer.** Migration `0039_vdb_models.sql` -> `registry.vdb_models`; `scripts/src/vehiclesdb.ts` (+ `vehiclesdb-parse.ts`, Zod,
  tests) downloads `dist/vehicles.csv` (cache `scripts/.data/vehiclesdb/`) or loads/exports the committed `scripts/seed-data/vehiclesdb.csv.gz`
  (305 KB); `pnpm ingest:vehiclesdb[:csv]`, `export:vehiclesdb:csv`, the `:csv` load is in `ingest:ratings:csv`.
- **Matcher** `packages/shared/src/vdbMatch.ts` (`matchVdbModel`; rules and gaps in DATASETS_PLAN.md). Real-registry coverage ~84% of rows
  (models >= 20 cars), 92.6% of passenger cars in the rollup. Tests use real registry strings, including must-stay-unmatched cases.
- **API** `apps/api/src/vdb/`: `GET /api/vdb?brand=&model=` (live match, contract in `packages/shared/src/vdb.ts` — own file so the offline
  cache is not busted) and `GET /api/vdb/stats`. Offline cache group `vdb` (400); `vdb-stats` stays online-only.
- **Result card.** `VdbChips` sits in the TOP chip row (after the stats chips, before 3D/360°/brand site): 🇺🇦 UA-only, 🌍 also sold in
  (flags; country names on hover and for screen readers), 📊 "Top X% of models in N markets" (X = decile band; it is the mean of the
  model's per-country deciles over the markets listing it, equal weight — NOT a Ukrainian rank), 💎 rare elsewhere (decile >= 8), and a
  "?" InfoPopover with one bullet per chip + the CC-BY credit + a `CODE — Country` legend of all 15 registers (names localized; gotcha:
  `Intl.DisplayNames` needs UPPER-case codes). Flag emoji show as letters on Windows.
- **/stats Markets panel.** Migration `0040_stats_vdb.sql` -> `registry.stats_vdb` (per matched model, `vdb_id` NULL = unmatched bucket);
  `scripts/src/vdb-stats.ts` (`pnpm db:refresh-vdb-stats`, ~11 s); `VdbStatsPanel` shows cars by popularity band (most of the fleet is in
  the 10-30% bands), "common here, rare elsewhere" (Lada 2172, Toyota Venza, ZAZ 968…) and "only in Ukraine" (ZAZ Lanos/Sens, Lada 2108…).
- **Refresh automation.** New `scripts/src/derived-refresh.ts` (+ CLI `refresh-derived.ts`, `pnpm db:refresh-derived`) runs fuel-stats,
  safety-stats and vdb-stats. `ingest.ts` calls it after every registry refresh unless `--skip-derived`; `ingest-full.ts` skips it in its
  child ingests and runs it once at the end; `ingest:all` passes `--skip-derived` and runs `db:refresh-derived` after the CSV loads.
- **About** lists VehiclesDB with the CC-BY credit; i18n keys `vdb.*`, `stats.vdb.*`, `about.source.vehiclesdb` in ua/ru/en.
- **Not done / follow-ups:** see DATASETS_PLAN.md "Known gaps" and "Remaining ideas".

### VehiclesDB polish + plate-region table fix ✅ BUILT (2026-10-08, stages A/A2/A3 of DATASETS_PLAN.md)

- **Cross-make alias**: `CROSS_MAKE_ALIASES` / `vdbRelatedMakeKeys` / `matchVdbModelAcrossMakes` in `packages/shared/src/vdbMatch.ts` (Renault
  Dokker = Dacia Dokker; +15,031 cars, `stats_vdb` 92.7%); API and `scripts/src/vdb-stats.ts` share it.
- **Result card**: `/api/vdb` returns `crossMake` + `aliases` (`displayAliases`); one "🏷️ Also known as …" chip (cross-make name + aliases), popover names
  bold+underlined via `InfoText`'s `highlight` prop, alias lines and an "approximate match"
  line (`how === 'prefix'`) in the "?" popover. **/stats** Markets panel: `formatShare` (one decimal under 1%).
- **Plate regions**: `REGIONS` was the v1 table with 54 of the statute's 108 pairs and `КК` wrongly = Crimea; now all 108 (МВС order № 166
  Додаток 4), `КК` = Kyiv, `LEGACY_REGIONS` + code 31; migration 0045 mirrors it to `registry.plate_regions`; `regions.statute.test.ts` holds
  a fixture copied from VehiclesDB's `plates/_decode/ua-regions.yml`. Needs `pnpm db:refresh-stats` to reach the region rollups.

### Test-drive racer game ✅ BUILT (2026-10-08, uncommitted when written)

A "Free test drive" promo opens a pseudo-3D racer in a modal. Desktop only, online only, no PWA precache.

- **Source and licence.** Engine ported from jakesgordon/javascript-racer v4 (MIT). Its **sprites are ripped from Sega's OutRun and its music is licensed to that project only** (its README), so neither is used. Roadside scenery (trees, signs, billboards) and the sound effects are generated in code (background music: one Pixabay-licensed track, see features-reference "Background music"); cars and the photo backdrops are real assets (see "Racer art pass" below). Credit: modal footer, About (`about.source.racer`) and the header comment of `engine.ts`.
- **Engine** `apps/web/src/lib/racer/`: `engine.ts` (`createRacer(canvas, config, onHud)` → `setConfig / restart / setSound / destroy`; fixed 60 Hz step, projection, road builder and traffic AI as in the original), `sprites.ts` (canvas-drawn atlas: 7 car bodies in rear view, semis, pine/oak/poplar/bush/boulder/sunflowers, road posts, billboards carrying `carsua.app` and the player's plate; `makeBackdrop` layers tile seamlessly over 1280 px), `config.ts` (option lists are `as const`-derived, themes, `bodyForKind`, `sceneryForHour`, share token `encodeRaceConfig`/`decodeRaceConfig`, `RACER_SIZE_KB`), `sound.ts` (Web Audio: speed-following engine tone, off-road rumble, crash, lap chime; the AudioContext is only created when sound is switched on). Best lap in localStorage `carplates.racer.best`.
- **UI** `apps/web/src/components/game/`: `RaceGameButton` (banner xl+, 🎮 circle on lg, hidden below; absolutely positioned in the card wrapper to the right of the card at `top-0`; the tilt toggle moved to the left of the card; revealed after `REVEAL_DELAY_MS` = 3 s, instantly later in the session, fade/slide via Tailwind `starting:`), `RaceGameModal` (intro → playing; HUD overlay; 🔗 share; sound toggle), `RaceGameSettings` (+ `RaceGameGroup`/`RaceGameChip`; chips blur after a click so the keys keep steering), `use-race-game-actions.ts` (dynamic `import()` of the engine after the confirm click; creates/destroys the racer; remembers `carplates.racer.loaded` so later opens show a plain Start instead of the size notice).
- **Settings (all live, the lap carries on):** colour (starts as the registry colour, + free picker), body type (starts from the vehicle kind), scenery day/sunset/night/winter, lanes 2/3/4, traffic few/normal/many, resolution 640/1024/1280. **Since 2026-10-08 scenery, backdrop, lanes, traffic and resolution start random on every opening** (`randomScenery`/`randomBackdrop`/`randomLanes`/`randomTraffic`/`randomQuality` in `config.ts`; a share link overrides them; the old `sceneryForHour` clock rule is gone) **and the HUD shows speed only** (the top-right lap/last/best readout was removed from `RaceGameModal.tsx`; lap timing and the stored best lap still run in the engine, the `race.hud.lap|last|best` strings are unused). Sound is off by default and not remembered.
- **Share link:** `?section=race&tab=<body>-<scenery>-<lanes>-<traffic>-<quality>-<hex>` (+ `lang`); `'race'` added to `SHARE_SECTIONS`. Opening it shows the intro with those settings (the download is never automatic). Decoding validates every part. The API ignores `section`/`tab`.
- **PWA.** `vite.config.ts` `globIgnores`: `assets/RaceGameModal-*.js`, `assets/engine-*.js`. Real size: engine 6.9 KB + modal 3.3 KB gzip.
- **Gotchas.** (1) `import { type Racer } from '…/engine'` keeps a side-effect import and pulls the engine into the modal chunk — use `import type` (Vite warns INEFFECTIVE_DYNAMIC_IMPORT). (2) The Card's tilt transform breaks `position: fixed`, so the modal is a portal (as Model3dModal). (3) Arrow keys are `preventDefault`ed on the window while the racer lives. (4) The wrapper's top edge is the card's top edge, so `top-0` aligns the side controls with the card. (5) Update `RACER_SIZE_KB` after big changes: read the chunk sizes from `pnpm build`.
- **i18n:** `race.*` (incl. `race.banner.*`, `race.body.*`, `race.backdrop.*`) in ua/ru/en. **Follow-ups:** see PLAN.md "Test-drive racer game".

#### Racer art pass: rendered car sprites, photo backdrops (2026-10-08)

- **Cars.** Rear-view sprites rendered from 3D models by `scripts/racer-render/` (three.js in a browser tab, **no Blender**): `serve.mjs <Kenney 'Models/GLB format' dir> <out dir> [photos dir]` serves `render.html` (models → `exportModel` / `renderCustom`), `backdrop.html` (`/bg`: photos → layers) and `preview.html` (`/preview`: inspect a model; `parts()` paints each material to find the body paint); the pages POST WebP files back to the server. Per model: `<name>.webp` + `-l`/`-r` steering and, for tintable ones, a transparent `<name>[-l|-r]-mask.webp` of the body paint; `assets/plates.json` = number-plate rect per file (Zod-parsed). Runtime `vehicle-assets.ts` (top-level await, so the engine chunk resolves after decode): tint = colour layer clipped to the mask, multiplied over the grey-bodied render (very dark paints are lifted to rgb 34 so shading survives), plate painted into its rect. `BODY_MODEL` maps each `CarBody` to a model; a missing model falls back to the procedural car in `sprites.ts`.
- **Sources / licences (first round — the Kenney sedan/hatch/sport/suv/pickup/van and the Quaternius bus were later replaced by the Sketchfab rounds below).** Kenney **Car Kit** (CC0): sedan, sedan-sports (sport), hatchback-sports (hatch), suv, truck (pickup), van + taxi, police, ambulance, firetruck, garbage-truck, delivery, truck-flat. Kenney models share one 512 px `colormap.png` palette, so body paint = a texture cell (`cellsOf` lists cells by area; sedan 13,1 / hatch 7,1 / suv 7,1+7,2 / pickup 7,1 / van 15,1; the plate swatch is cell 13,2). **Bus** = Quaternius Public Transport `Bus.obj` (CC0; its MTL has no colours, so `renderCustom` assigns flat colours per material; body = `Top`). **Motorbike** = Sketchfab "Motorcycle" by animanyarty (**CC BY 4.0, credited on About**; body = material `Moto_2.002`). Rejected: Kenney Pixel Vehicle Pack (side views only), HCR2 bus (open back). The Poly Pizza links offered were Poly-by-Google CC-BY 3.0 and were not used.
- **Gotchas.** (1) Steering files are named by camera yaw, which leans the car the opposite way: Kenney models swap them in `vehicleSprite`, but the custom-rendered `bus`/`moto` were rendered with the opposite camera handedness and do **not** (`CUSTOM_RENDERED`) — check any new custom model in the game. (2) Long vehicles need a small `steer` yaw in their spec (bus 5°, moto 10°) or the crop box grows with the side face. (3) `LOGICAL_PER_PX = 0.26`: the sedan lands at the old 80 units. (4) `scripts/node_modules/sharp` can be a stale pnpm symlink — the render tools deliberately need no sharp. (5) Windows can hold `assets/*.webp` open (dev server), so `cp` fails with Permission denied — stop `pnpm dev`, copy, restart.
- **Second model round (2026-10-08).** Hatch = Sketchfab "Hatchback" by MaG80 (CC BY 4.0, material `CarPaint`, `hide: ['Shadow']`), sport = "Low-poly sports car" by JUFF (CC BY 4.0, material `Material.001`); files `hatch-mag80*` / `sport-juff*` (custom-rendered, so listed in `CUSTOM_RENDERED`; the old Kenney `hatchback-sports`/`sedan-sports` files are gone). Credited on About. Rejected from the owner's `models_2`: AMC Matador sedan and Osaka City Bus (**CC BY-NC**, not allowed), pickup (a lifted monster truck), SUV and PS1 van (paint baked into texture atlases, can't be tinted), the 657k-triangle sports car (20 MB). **Third round (`models_3`)**: sedan = "Generic Toyama XR Sedan" by mk2design (CC BY 4.0, `Body_Paint`, hide `Shadow`, `colors` for the red/orange tail-light materials), van = "GMC Vandura 1976 Van" by snafuj (CC BY 4.0, `Body.001` — a textured body material still tints, because the mask only needs the material identity), files `sedan-toyama*` / `van-gmc*`. Rejected there: all five buses and the Ford F-350 / van-game-asset (**"SKETCHFAB Standard" licence — not CC, not redistributable**; always read `asset.extras.license` in the GLB), both pickups (single atlas material, body can't be separated), Bentley (plough + boat), PSX sedan (single material), Futuristic SUV (reads as an open-bed EV pickup). **Fifth round (`models_5`)**: pickup = "Pickup Truck" by Han66st (CC BY 4.0, material `pickup1_body`, 1.2k triangles, crew cab with closed tailgate; plate on the tailgate), files `pickup-silv*`; the Kenney `truck*` sprites are gone (`truck-flat*` stays). Passed over: Conquer '89 (compact single cab) and the roll-bar commercial truck. Only the Kenney van-family specials (taxi, police, ambulance, fire, garbage, delivery) and the Sketchfab motorbike are left from the earlier rounds. **Fourth round (`models_4`)**: SUV = "Mid Size Off Road SUV" by Houdini1561 (CC BY 4.0, material `carpaint`, 1.25M triangles / 44 MB — fine, it is only rendered offline; plate sits on the bumper under the spare wheel), bus = "Green Bus Low Poly" by cgart.com (CC BY 4.0, own livery, never tinted), files `suv-hummer*` / `bus-green*`; the Quaternius bus credit is gone from About. Rejected there: the MAZ 203 bus (476-unit scale, 17 MB, renders nothing at default camera), the rotted USSR bus (ground plane), the white city bus (fine, but the green one fits the style), Orange SUV and the other SUVs (single atlas material), Suburban (faces the other way, ~40 textured materials), the Dodge/VW/European vans (the GMC van already works). `render.html` specs gained `hide` (drops baked-in shadow planes); `serve.mjs` also serves already-saved sprites so plate rects can be measured on a grid.
- **Sixth round (`models_6`, 2026-10-11).** Bus = Sketchfab "City bus" by MaG80 (CC BY 4.0, material `BusPaint`, `hide: ['Shadow']`, `rearYaw` 180, `width` 1.6, `steer` 5, 14k triangles), files `bus-city*` — it replaces the green cgart bus (`bus-green*` deleted), and unlike it the bus now **takes the viewer's paint** (mask) and traffic buses get a random colour (`makeAtlas` passes `pick(colors)` to the heavies; models without a mask ignore it). Verified in the game: tint, plate on the bumper, steering direction. **Brand badge**: the badge position follows the per-view plate rect in `plates.json`, so those rects must be measured per steering view (the Kenney ambulance/police/garbage/firetruck/taxi ones were auto-detected wrongly and the badge stayed put or shrank — re-measured by hand on a gridded contact sheet); its size comes from the straight view's rect, never the steering one; `LOGO_LAYOUT` overrides size/height per model (bus: bigger, mid-panel). Rejected: Mentalist "Bus" (61k triangles, 24 textures, body material is a textured atlas shared with the interior), Ecoline (hollow — the interior shows through the rear), SMP bus (3 materials, no tail lights), White Bluebird (tints fine and is a school bus — runner-up). `render.html` needs `/colormap.png` to finish loading: for non-Kenney model folders drop any PNG named `colormap.png` into the out dir.
- **Seventh round (`models_7`, 2026-10-12) + siren/horn.** Own-livery replacements (never tinted, no masks; all CC BY 4.0, **credit them on About**): police = "Police car" by Mateusz Woliński (`police_car.glb`, `rearYaw` 180), ambulance = "russian ambulance" by REM_Yankee (`rearYaw` 180), firetruck = "Fire Engine" by elenaisakova248 (`rearYaw` 180), taxi = "Canyon '75 Taxi" by Daniel Zhabotinsky (`rearYaw` 270, `widthAxis: 'z'`). All four are in `CUSTOM_RENDERED` (no steering swap). Plate rects re-measured per view on a gridded sheet. No garbage truck was in the folder (the Kenney one stays). Rejected: `fire_truck.glb` (KHR_materials_pbrSpecularGlossiness renders black in three 0.170), Crown Victoria taxi (cyan glass), the Lancer police and the Raf/Shvan ambulances (runners-up). **Sound:** `SIRENS` (emergency bodies only) and `HORN_HZ` in `config.ts`; `sound.ts` `setSiren` / `setHorn` are synthesised, independent of the 🔊 toggle (the viewer's own click creates the AudioContext). Siren = toggle button (under the canvas and on the touch overlay; state keyed to the body, so switching car silences it); horn = hold the button, the touch 📯 button or the H key (`RacerInput.horn`).
- **Special vehicles.** `CAR_BODIES` also has taxi, police, ambulance, firetruck, garbage, bus (own livery, never tinted in traffic). `bodyForKind(kind, bodyText)` reads the registry `body` text (ПОЖЕЖ→firetruck, МЕДДОП/САНІТАР→ambulance, СМІТТЄВОЗ→garbage, ПІКАП→pickup, ХЕТЧБЕК→hatch, КУПЕ/КАБРІОЛЕТ→sport, МІКРОАВТОБУС/ФУРГОН→van); taxi/police are manual chips only (no registry value says taxi/police). `bodyText` is plumbed ResultCard/VinResult → RaceGameButton → RaceGameModal.
- **Top speed per category** `TOP_SPEED_KMH` (config.ts; sport/police/moto 120 … garbage 70; HUD km/h = speed/100, engine ceiling 120); acceleration scales with it. The numbers are guesses.
- **Photo backdrops.** `backdrops/bg-<id>-sky|ridge.webp` (1280x480, mirror-tiled so they wrap; ridge = the photo with the sky colour-keyed out, opaque dark base below the horizon at y=256) for `BACKDROPS` = carpathians (SAM_2970), spruce (DSC_0026), forest (SAM_2922), grove (20150819), all the owner's own photos (~50-120 KB per id, 408 KB in total). **Lazy**: `backdrop-assets.ts` fetches only the chosen id; the hook awaits it before the first frame and `setConfig` swaps it live. Day uses the photo sky; sunset/night/winter keep the generated sky (stars/moon) and wash the ridge (`PHOTO_WASH` in sprites.ts, `source-atop`). Random id at modal open, chips + 🎲 in settings, last part of the share token (`…-<hex>-<backdrop>`). Rebuild: `serve.mjs` + `/bg`, `build(photo, {skyX, skyY, ridgeX, ridgeY})` then `save(id)`.
- **Full screen + mobile (2026-10-11, untested on real phones).** ⛶ button (`requestFullscreen()` on the canvas + HUD wrapper in `RaceGameStage.tsx`; iPhone fallback = pseudo-full-screen `fixed inset-0` + ✕), `Racer.setInput` + `RaceTouchControls` / `RaceTouchButton` (pointer capture, `(pointer: coarse)` only), portrait "rotate" hint, settings in a collapsed `<details>` on touch, a "test drive" chip, touch intro/controls texts. Not done: landscape lock, lower default resolution on touch, tilt. Design notes: `GAME_PLAN.md`.
- **Live updates.** `setConfig` only swaps the player sprites when just colour/body/plate changed (road, scenery and traffic keep their state); scenery/lanes/traffic/quality still rebuild the world.

### VehiclesDB stage B — motorcycle / truck / bus matching ✅ BUILT (2026-10-08, stage B of DATASETS_PLAN.md)

- Migration 0046 adds `vehicle_kind` (car/motorcycle/truck/bus) to `registry.vdb_models` / `stats_vdb`; `vdbVehicleClass` maps the registry `kind`,
  `vdbCatalogKinds` limits which catalog kinds a class may match, so a truck never matches a car with the same name.
- `/api/vdb/stats` and the `/stats` Markets panel report coverage per class. Open items and gaps: DATASETS_PLAN.md "Known gaps".

### RDW specs (EU / NL) ✅ BUILT (2026-10-08, stages C / C2 / C3 + regroup of DATASETS_PLAN.md)

CC0 Dutch-registry aggregates shown as a collapsible "Specs" block ("EU (NL) data") on the result card. Convention, file map and gotchas:
`docs/features-reference.md` "RDW specs"; flags: `docs/commands-reference.md`; refresh cadence: `SCHEDULE.md` (6 months).

- **C** (`51f8395`, migration 0047): min / median / max of power, displacement, unladen mass and CO2 per kind/make/model/year from one
  server-side joined SoQL query per make (~17M raw rows never downloaded); `GET /api/rdw`, `rdwMatch.ts`, Specs block, About credit, Emissions
  section falls back to RDW CO2.
- **C2** (`26296e8`, migration 0048): gross mass, wheelbase, seats, doors, towing, length/width/height, top speed; partially filled measures
  carry `*_n` and are hidden under `RDW_MIN_DISPLAY_N` (10).
- **C3** (`495e77f`, migration 0049): NL new price (incl. VAT/BPM), kerb mass, cylinders, consumption, EV kWh/100 km and range, noise, jsonb
  tallies (fuel mix, colours, body types, energy labels) shown as `RdwShareRow` chips; hybrid fuel-row-2 join; ingest BATCH 500 (114 columns
  hit the bind-parameter limit).
- **Regroup** (`4e0927f`): rows in 📂 folders (`SPEC_GROUPS`), electric rows hidden for combustion cars and vice versa (`appliesToFuel`), the
  open-recalls row removed (data kept for stage D), Emissions rendered right after Specs.
- **Size-class scale bars** (`fd56f1f`): `RdwScaleBar` under wheelbase/length/width/height (class ticks, model min-max shade, median dot).

### VIN page: typical model data + localized decode ✅ BUILT (2026-10-08, `1bb6bfd`, `9334754`)

- **Typical data** (`components/vin/VinTypicalData.tsx`, `typicalLookup` in `helpers.ts`): VehiclesDB chips + RDW Specs + Emissions for the VIN's
  make/model/year, framed "≈ typical, not decoded"; NHTSA make/model/year/fuel/type/displacement are mapped to the registry-style inputs the
  plate-card components expect, and the block says so when those inputs were themselves estimates (registry / VIN prefix / year code).
- **Localized decode** (`vin-text.ts`, `use-vin-text.ts`): all 140 NHTSA variable names and ~330 enumerated values translated for ua/ru
  (compound values part by part, context overrides, localized units, plant country via `Intl`), English original shown beside; keys
  `vin.var.* / vin.val.* / vin.vv.* / vin.unit.*`. The Raw tab stays English. Fixed the wrong NHTSA names for ABS and rear cross-traffic assists.
- Crash ratings and wiki info render in the Overview tab only (`overviewExtras` slot of `VinDecodeTabs`), so Raw stays exact decode data.

### RDW recalls (stage D of DATASETS_PLAN.md) ✅ BUILT (2026-10-09, uncommitted when written)

Model-level recall campaigns from RDW open data as a collapsible "Recalls" block on the result card (EU (NL) data, RDW's Dutch text). Details, file map and decisions:
`DATASETS_PLAN.md` "Stage D — done"; conventions: `docs/features-reference.md` "RDW recalls".

### Small web polish (2026-10-08)

- **Copy on click:** clicking the plate or VIN on the result card copies it and still navigates (`use-copy-feedback.ts` shared with `CopyButton`).
- **Shareable AR scan:** the AR dialog's open state is `?section=ar` (`'ar'` in `SHARE_SECTIONS`) with a 🔗 button in the header.
- **No paid wording:** see PLAN.md Phase 5 Stage A.
- **AVIF-first images** (`ba6a5b5`, `d8abc4e`): backgrounds via vite-imagetools avif q50 + webp q70 in `image-set(type())` with a `CSS.supports()`
  guard; kind placeholders as `<picture>`; `public/logos` PNGs downscaled (8.45 -> 5.0 MB, kept PNG for the OG renderer / report export);
  `build.target` pinned to Chrome/Edge 111, Firefox 128, Safari 16.4.

### Load-performance pass ✅ BUILT (2026-10-09, uncommitted when written)

Trigger: the dev server showed ~22 MB / 337 requests before the first result. That was Vite's unbundled dev serving (HTTP/1.1,
`.tsx` sources), not production; the real first view was 446 kB gzipped JS+CSS (`pnpm preview:prod` + summing the
`index.html` references). After this pass: **302 kB gzipped** + one ~60 kB language file.

- **`LazySection`** (`components/LazySection.tsx`): result-card sections below the fold (specs, emissions, ratings, reviews, videos,
  wiki, nearby, photos, news, social, stock) mount only within 600 px of the viewport (`IntersectionObserver`), behind a
  collapsed-header-height placeholder, or at once when `?section=<id>` targets them (`sections` prop). Latched. Each section still
  scrolls/opens itself on mount, so share links keep working (a short delay while the chunk loads). Not lazy: basic, VIN, history,
  verification, value chip, paid sections (session-dependent).
- **Idle UI:** photo/camera/AR/VIN-photo buttons moved to `SearchButtons` (loaded via `useIdleReady`, reserved row height); favorite
  button and vehicle SVG icon lazy with reserved slots; `VinResult` lazy in `SearchRoute` (keeps VIN-only sections out of the entry graph);
  hero image `fetchPriority="high"`.
- **i18n per language:** `ua/ru/en.json` are separate chunks; non-ua also loads `ua` (the fallback — en lacks ~480 keys). `main.tsx`
  awaits `i18nReady`; `setLang` is async with `langLoading` (sidebar spinner, buttons disabled meanwhile, last pick wins, offline failure
  keeps the current language). Tests `await i18nReady`.
- **Chunking** (`vite.config.ts`): `vendor-react|query|i18n` for cache stability, `helpers-ratings|specs|value|media` for pure helpers
  shared by lazy chunks. Components are never grouped (would pull a group into the first load).
- **Tooling/docs:** `pnpm preview:prod` (+ `apps/api/preview.env`) builds and serves the SPA from Nest; `docs/deploy.md`
  (Caddy/nginx/Cloudflare h2/h3, Brotli, UDP 443).
- **Verified in Chrome** on the production build: no console errors; `?section=news` opens and scrolls to News. Not measured: Lighthouse,
  LCP/CLS before vs after.
- **Left:** the full prioritised list (measure for real, language preload, Brotli, edge cache, eager chunks, hero preload, PostHog delay) is tracked in PLAN.md Phase 4.
- **Measured on production 2026-10-28** (https://carsua.app/, DevTools MCP trace, mobile 412×823, Fast 4G, 4× CPU, cache off): LCP **1174 ms**
  (text badge, TTFB 2 ms, 99.8 % render delay), critical path 247 ms, no preconnects, ~155 requests, PostHog 377 ms main thread
  (recorder, dead-clicks, web-vitals, surveys loaded eagerly). **CLS 0.79** (bad): `Presence` mounted collapsed (`entered=false`) and
  animated `grid-template-rows`/`margin-top` open after load (shifts 0.42 + 0.30), plus the bottom `NAV` 0.07. Fix: `Presence` starts
  expanded when `show` is already true on first render. Seen: JS/API answered with gzip through Cloudflare (no Brotli seen), `/api/*`
  `cf-cache-status: DYNAMIC`, `index-*.js` preload map lists every route, language chunk starts after the entry graph.
- **Re-measured after the deploy 2026-10-29** (same setup; Caddy fix `@direct not header Cf-Connecting-Ip *` first, the earlier deploy failed on
  the matcher): **CLS 0.01** (was 0.79), LCP 1362 ms (was 1174; still a text badge, TTFB 2 ms, 99 % render delay, so the change is run-to-run
  noise, not a regression from the hints), requests **103** (was ~155), PostHog **225 ms** main thread (was 377), critical path 467 ms
  (`manifest.webmanifest` now the longest link), Lighthouse mobile: a11y 96, best-practices 96, SEO 100. Brotli verified (`content-encoding: br`,
  `cf-cache-status: HIT` on `/assets/*.js`). `/api/fuel/stats` still `cf-cache-status: DYNAMIC` (Cache Rule not created yet).
  Lighthouse fails: `color-contrast` (CO₂ value `#e42525` on `#191e29`, 3.64:1), `inspector-issues`, `llms-txt`, `ai-catalog.json` schema.
  **Measuring pitfall:** the service worker precaches the previous build, so right after a deploy a trace (even with cache off) runs the OLD
  build (first re-run showed CLS 0.38 from `index-Bg8bPWRj.js`). Unregister the SW and delete `caches` (or use a fresh profile) and check
  `document.scripts` against the `index-*.js` in a no-store fetch of `/` before tracing.

- **Contrast fix verified 2026-10-29** (Deploy Web #25, build `index-B1rOudh2.js` confirmed against a no-store fetch of `/` after clearing the SW
  and `caches`): Lighthouse mobile **a11y 100** (was 96, `color-contrast` passes), best-practices 96, SEO 100, agentic browsing 50. Remaining
  fails: `inspector-issues`, `llms-txt`, `ai-catalog.json` schema (both files still absent, awaiting a decision). The audit covers the home page
  only; light theme and the yellow/orange/green bands are not rendered there, so they are unverified in a browser.
  ✅ Then checked on `/fuel` (CO₂ value text in lists and tables; same build `index-B1rOudh2.js`, SW + `caches` cleared): **dark and light
  both a11y 100**, `color-contrast` passes; red, orange, yellow and green bands were all rendered. New findings there: **CLS 0.22**
  (the home page is 0.01; cause not investigated) and `td-has-header` (the "% of group / % of the model" table has no `<th scope>` on its row
  cells), both open in PLAN.md.
  **Fix (2026-10-29, not yet deployed):** a PerformanceObserver showed one shift of 0.22 whose sources were `QuickLinks` (`NAV` + its
  `div.mt-6`) moving from y 663 to off-screen: while the lazy route chunk loads, the `Suspense` fallback is a 16 px spinner, so the footer
  sits inside the first screen and jumps below the fold when the page (skeleton, then content) renders. `App.tsx` now wraps the fallback in
  `min-h-svh`; the same applies to every lazy route. `td-has-header`: `PowertrainDetail` row names are `<th scope="row">` and the empty
  second header carries an sr-only view name (`fuel.pt.view.*`). Verify after deploy.
  ✅ **Verified after deploy (2026-10-29, Deploy Web #26 / PR #58):** SW unregistered + `caches` deleted, hard reload; `document.scripts` and a
  no-store `fetch('/')` both give `index-9bscfYBG.js`. Trace 412x823, Fast 4G, 4x CPU, cache off: `/fuel` **CLS 0.00** (was 0.22), LCP 1670 ms;
  `/safety` CLS 0.00, LCP 1327 ms; `/about` CLS 0.00, LCP 1484 ms (the taller fallback does not shift short pages). Mobile Lighthouse on `/about`
  (the page that happened to be open; `/` and `/fuel` a11y 100 were verified earlier): a11y 100, best practices 96 (`inspector-issues`),
  SEO 100; agentic-browsing 50 (`llms-txt`, `ai-catalog.json` only). `td-has-header` not re-run on `/fuel` after deploy.
  ✅ **Edge cache verified (2026-10-29, via chrome-devtools `fetch`, `cache: 'no-store'`, two requests each):** Cloudflare Cache Rule "Cache model
  lookups" created (expression in `docs/deploy.md`): `/api/vdb`, `/api/vdb/stats`, `/api/rdw`, `/api/rdw/recalls`, `/api/wiki`, `/api/wiki/image`
  all MISS then HIT with the origin `Cache-Control`; `refresh=true` stays `no-store` + DYNAMIC. Audit of "Cache API rollups" found the bare
  `/api/stats` (prefix `/api/stats/` does not match it) DYNAMIC; `"/api/stats"` added to the `in {}` list, now MISS then HIT. `/api/stats/version`
  stays DYNAMIC. The rule editor must stay in "Edit expression" mode: "Use expression builder" discards `starts_with` / `in {}`.
  ✅ **`inspector-issues` + `td-has-header` (2026-10-29, mobile Lighthouse on `/fuel`):** a11y 100 (`td-has-header` passes), best practices 77, SEO 100.
  `inspector-issues` = two Report-Only CSP `kEvalViolation`s from our own chunk: Zod 4 probes `new Function` when a schema is _constructed_, and
  `z.config({ jitless: true })` in `main.tsx` ran after the chunk that builds the schemas (the entry chunk statically imports it, so ES import
  order in the source does not help). Fix: `apps/web/src/lib/zod-config.ts` (first import of `main.tsx`) plus `vendor-zod` and `zod-config` groups in
  `vite.config.ts` so Zod core and its config are separate chunks the entry imports before the schemas. Verified locally on `vite preview`: no
  `Function` constructor calls on load (a `Proxy` on `window.Function`, control call registered), page renders, console clean. ✅ Re-measured on prod after
  deploy (SW unregistered, `caches` deleted, hard reload; loaded `index-xr31a3ZQ.js` = no-store `/`; `vendor-zod` + `zod-config` chunks loaded): `/fuel` mobile
  a11y 100, best practices **100** (was 77), SEO 100, console clean, no CSP eval issue. `deprecations` passed this run, so the Cloudflare script
  warnings are intermittent.
  **`llms.txt` + ARD manifest (2026-10-29):** `apps/web/public/llms.txt` (H1, summary, links to the stable public pages). `ai-catalog.json` (Lighthouse
  `ard-schema`): this Lighthouse probes `/.well-known/ai-catalog.json` (the spec's newer name is `ard.json`), so both files are published with the same
  content; the schema requires `specVersion: "1.0"` and only `specVersion` / `host` / `entries` at top level (checked with Ajv against the bundled
  schema, plus a negative control). The single entry points at `/.well-known/openapi.json`, a curated OpenAPI document built in `main.ts` from the full
  generated one (`publicOpenApiDoc`: path allowlist `/api/stats*` + `/api/wanted/stats`, unreferenced schemas pruned, no UI, always on regardless of
  `ENABLE_SWAGGER`). Deliberately **not** listed: per-vehicle lookups (enumerable), admin / auth / account routes, and anything built on scraped
  third-party sources (wiki, specs, safety ratings; `docs/legal-and-monetization.md`). Widen the allowlist one prefix at a time.
  ✅ **Verified after deploy (2026-10-29):** `/llms.txt`, `/.well-known/ard.json`, `/.well-known/ai-catalog.json` and `/.well-known/openapi.json` return 200 with the
  right content types; the OpenAPI document lists `/api/stats`, `top`, `distribution`, `size-models`, `ev`, `imports`, `origin`, `field/{dimension}`,
  `version` and `/api/wanted/stats` only (4 schemas); `/api/docs` still returns the SPA shell (Swagger UI off). Mobile Lighthouse on `/about`:
  agentic-browsing **98** (was 50), a11y 100, SEO 100, best practices 81 (the intermittent Cloudflare `jsd/main.js` `deprecations` came back this run).
  `ard-schema` is valid; its 0.9 is a Low note that `application/vnd.oai.openapi+json` is not one of Lighthouse's standard discovery types. `deprecations` (new, 3 warnings: FencedFrame, StorageType.persistent, Protected Audience) all come from Cloudflare's injected
  `/cdn-cgi/challenge-platform/scripts/jsd/main.js`; only switching off JS Detections would clear it.

### Estimated value, weight rankings, community widgets and export ✅ BUILT (2026-10-09, `86cc500` … `bb9f055`)

Write-ups of the conventions are in `docs/features-reference.md` ("Estimated value", "Weight rankings", "Community posts", "Export, wiki text
and brand logos"); this entry records what shipped and why.

- **C4 estimated value** (`86cc500`, `1bd058a`, `fb512f5`, `ca1fe0a`): chip `~ € X–Y` = Dutch new price (RDW C3 median) x BPM depreciation
  curve, plus Ukrainian import customs (duty 10 %, excise, VAT 20 %) and NBU EUR/USD/UAH (`GET /api/fx`, cached 6 h, stale on error). No ingest
  except `rdw_specs.price_by_fuel` (migration 0050; RDW re-ingested, 106k rows). Range ±15 % to 10 y widening to ±35 % at 20 y+; 5 % old-car
  floor (our assumption, flagged). Per-fuel "New price by version" table, copy button (shown currency only), NBU "?" popover and dated-table
  link in the UI language. Never called a market price; AUTO.RIA is a link only. Design notes: `DATASETS_PLAN.md` "Stage C4 — done".
- **Weight rankings** (`3f7a596`, `131e5ba`): migrations 0051-0053 `registry.stats_weight`, `db:refresh-weight-stats`, `/api/stats/top`
  `weightBoards`, `/stats` panel with vehicle-group tabs, home cards, 🏋️ / 🪶 chips. Home fuel/safety/weight/news sections are `LazySection`s
  that start their fetch and chunk only on approach (`fallback` prop keeps placeholder height).
- **Stack Exchange + Lemmy** (`5e26e82`, `bb9f055`): keyless browser-side searches in the Social section and as a second side-widget column
  (>= 1760 px); About sources entries with icons (Stack Exchange, Lemmy, NBU, plus RDW / Belastingdienst from `565e57f`).
- **Export** (`2458f32`, `d360c7e`): "Copy all info" gathers RDW, VehiclesDB, reviews, value breakdown and NBU rates; new `chart` section; per-format
  icons in the menu. VIN typical data moved to the VIN page only.
- **Wiki** (`5606461`): "Read more" body, description subtitle, English fallback. Stage I (car generations) proposed in `DATASETS_PLAN.md`
  with a probe script (`scripts/src/wiki-generations-probe.ts`), not started.
- **Logos / chips** (`fb93ac6`, `f1d5cd5`, `565e57f`): brand logos as capped WebP (4.8 -> 1.8 MB), logo in the sticky header; stable header chip
  row with a skeleton + `animate-chip-in` (`useChipsPending`); side widgets latch once shown (`useScrolledOnRoute`); test-drive banner click hint.
- **Race** (`fb512f5`, `b202abb`): standalone `/race` route with presets per body type and a km odometer; car label in the modal title.
- **YouTube fallback Day 5** (`5c08787`): +39 models, CSV 1,792 videos (104 models left in the >= 1,000-car tier).

### topgir.com.ua feed and UI polish ✅ BUILT (2026-10-09, uncommitted when written)

- **News source `topgir`** (`scripts/news-sources.json`, `https://topgir.com.ua/feed/`, uk): WordPress automotive portal, 10 items (~1 day), robots.txt only blocks `/wp-admin/`. All 10 sampled items were car news and the `<category>` values are useless (mostly "Новини", some junk tags), so there is **no `onlyCategories`**. First run: 10 items, 5 with a brand, 2 with a model. `/news` chip in `NEWS_SOURCE_GROUPS`; About entry `about.source.topgir` (ua/ru/en) with `icons/sources/topgir.webp` (the site's square "ТЖ" icon at 64x64 webp, ~1 KB — the wide wordmark does not fit the 32 px slot).
- **360° modal:** the model/year chips row moved from the bottom to directly under the Exterior / Interior / Alt. interior tabs (all three views; hidden when there is only one model). Only the "… on CarShow360 / Winner Imports" note stays at the bottom.
- **Advanced-search tooltip** (`SearchField`): bold title `search.advancedToggle` ("Advanced search") + a muted second line `search.advancedHint`, `max-w` 13rem so it wraps instead of covering the "Advanced search" link; the button's `aria-label` is the short title only.
- **Estimated value:** the "Charts and explanation" folder content has `p-3` on all sides (wrapper in `EstimatedValuePanel`, not in `EstimatedValueDetails`, which the chip popover also renders and which is already padded).
- **`SegmentExplainer`** (plate and VIN segment chips + hint): root has `mt-3` above the chips.

### NHTSA recalls + complaints (stage F of DATASETS_PLAN.md) ✅ BUILT (2026-10-10, uncommitted when written)

Live NHTSA API behind a 7-day (recalls) / 30-day (complaints) in-memory cache, merged into the Recalls block as a collapsed "US (NHTSA) data" sub-section (footnote, complaints summary, campaigns) beside a collapsed "EU (NL) data" one, with SVG market flags. No migration, ingest, seed or schedule row.
Full decisions, API quirks (HTTP 400 for no match, `dd/mm` vs `mm/dd` dates) and spot checks: `DATASETS_PLAN.md` "Stage F — done"; conventions: `docs/features-reference.md` "NHTSA recalls + complaints".
Files: `apps/api/src/nhtsa/*`, `apps/api/src/safety/nhtsa-models.ts`, `packages/shared/src/nhtsaRecalls.ts`, `apps/web/src/components/NhtsaRecallList.tsx` / `NhtsaComplaints.tsx` / `RdwRecalls.tsx`.

### Model alias unification (stage M1–M3 of DATASETS_PLAN.md) ✅ BUILT (2026-10-10, uncommitted when written)

- **M1 — one source.** `modelFamily.ts` now holds the ZAZ / Daewoo / Lanos / Sens knowledge: `modelFamily`, `zazFactoryFamily(text, leading?)` and
  the `ZAZ_FAMILY_SEARCH` photo-name table. `wikiAliases.ts` reads the table and the code rules instead of its own copies. Checked against a snapshot of
  `wikiSearchName` / `modelFamily` / `vdbCandidateKeys` over all 74,988 distinct registry brand/model pairs before the change: the only difference
  was the intended `T13010` → Sens photo rule (4 pairs). Existing tests unchanged; new `aliasUnification.test.ts` pins the four Lanos spellings and both Sens codes.
- **M2 — the matcher.** `vdbCandidateKeys` appends the family name and the make-glued name (`lanos`, `daewoolanos`) as `alias` candidates, and
  `vdbRelatedMakeKeys` adds the `daewoo` / `zaz` catalog makes for family rows only. Own make and all earlier keys still win; a miss still hides the section.

  |                                             | before               | after               |
  | ------------------------------------------- | -------------------- | ------------------- |
  | `stats_vdb` cars matched                    | 12,397,984 (92.7 %)  | 12,406,985 (92.8 %) |
  | motorcycles / trucks / buses                | 46.7 / 66.5 / 37.5 % | unchanged           |
  | RDW-matched passenger cars (`stats_weight`) | 9,615,654            | 9,982,106           |

  Explained per group with the HEAD matcher against the new one: stats_vdb +9,001 cars = Sens 4,839 (`daewoo|sens`, `zaz|sens`), Lanos 2,829, Nubira 1,286,
  Leganza 47 (previously no match); RDW ≈ +333k newly matched = Lanos 327,577 (RDW files it as `daewoolanos`, so the plain key never hit), Leganza 2,613,
  Nexia 1,491, Nubira 1,286; a further 39k Nexia cars move from a trim row (`nexia15igl3d`) to the generic `daewoonexia`. The `stats_weight` delta (+366,452)
  is ~33k above that sum; not attributed (the rollup runs the RDW matcher twice, over a different candidate set and only for weight-valid groups of ≥ 200 cars, so it is not
  comparable one-to-one). Prefix → alias flips only drop the "loose match" caveat.

- **M3 — photo rules.** Geely `jl7162` (and `jl7152`) → MK, Chrysler `gr.voyager` → Grand Voyager, Citroen `c1sx` → C1, Skoda `octavia a8` → Octavia, ZAZ
  `t13010` → Sens (from M1). 21 stale `-alias` cache files deleted (`search`, `lead`, `lead-uk`), `ingest:wiki-images -- --aliased` re-run, `wiki-images.csv.gz` re-exported
  (112,846 rows). **`pnpm wiki-images:coverage`: 99.3 % of cars have a photo (13,272,102 of 13,371,190; was 99.1 %), 88.2 % of groups (was 88.0 %).**
- **M4 — stats grouping (2026-10-10).** Migration 0057 adds `registry.stats_model_grouped`: `stats_by_model` with every pair `modelFamily` knows folded into its family row (382 of 78,808 raw pairs → 78,448 rows), other pairs copied as-is. Rebuilt from `stats_by_model` alone (no registry scan, seconds, no 15-min refresh) by `scripts/src/model-family-stats.ts` (`pnpm db:refresh-model-family-stats`, part of `db:refresh-derived`; run after `db:refresh-stats`). `StatsService` top-models boards read it; `stats_by_model` stays raw for the search suggestions. Folded counts are sums, so a plate typed under two spellings counts twice. Result: **Daewoo Lanos is first (378,476 plates)**, ZAZ Sens sixth, Slavuta twelfth. Chevrolet Lanos stays its own row (`modelFamily` keeps the brand).

- **M3 follow-up (2026-10-11).** Tried four more photo rules; only Smart `cabrio` → Fortwo worked (787 cars; kept and pinned in `aliasUnification.test.ts`). The other three are
  genuine Commons gaps, so no rule was kept: Renault `taliant` (743 cars) has only PNG files (the pre-warm takes JPEG only); Honda `m-nv` (4,300) has one JPEG with no year in the
  title (the plan needs a year); BYD `leopard 3` has no Commons file under any name. `wiki-images.csv.gz` re-exported (114,507 rows); coverage 99.3 % of cars / 88.2 % of groups, unchanged.

## Body "-B" spelling merged ✅ DONE (2026-10-11)

`КАБРІОЛЕТ-B` (12,899 cars, registered 2013–2020) and `КАБРІОЛЕТ` (20,903, registered 2021–2026) are the same body type; 31 body names carry the suffix. `normalizeBody` + `mergeBodyStats` in `packages/shared/src/vehicleBody.ts` (tests in `vehicleBody.test.ts`), used by the result card, AR card, export, the field-info popover, `/api/stats`, `/api/stats/field/body`, body suggestions and the search filter. Read-time only: no migration, no `db:refresh-stats`. Browser-checked on АА6988ТХ (Smart Cabrio 2006): shows `КАБРІОЛЕТ`. Not checked: the advanced-search UI and the /stats page.

**Follow-up (2026-10-12).** `normalizeBody` now strips every licence-category suffix (`-A`…`-E`, `-B1`, Latin or look-alike Cyrillic): `МОТОЦИКЛ-A`, `СІДЛОВИЙ ТЯГАЧ-E`, `АВТОБУС-D`, `ФУРГОН-C` merge with their plain names in `/api/stats`, the body field page and search. Stats/search UI pages not browser-checked. Photo gaps closed with aliases: Renault `taliant` → Dacia Logan III (its own Commons files are PNG only), Honda `m-nv` → "Ciimo M-NV" (the Commons name; 2021/2023 files). Stale `search`/`lead*` cache files for the old `honda-m-nv` key had to be deleted before the re-run. BYD `leopard 3` stays a Commons gap.

**Matcher follow-up (2026-10-12).** `vdbMatch.ts`: Renault `taliant` → Dacia Logan (cross-make chip), `nuovo` stripped like `new`, engine figure after the nameplate ("A4 1.8", "6 2.5") retried as the base model, curated variant aliases (Grand Scenic, A4 Avant, A6 Allroad, CC Sport). `/api/vdb` also adds the names of catalog rows that list the matched row as an alias (Renault Symbol → "Dacia Logan"). About 25k more cars reach VehiclesDB / RDW / recalls. VW Multivan and Chinese models (Chery QQ, Geely CK, BYD …) left: no catalog row.

## UK MOT "Common faults" (stage G) ✅ DONE (2026-10-10)

Strategy, profiling numbers, decisions, size report and the all-years forecast: `DATASETS_PLAN.md` ("Stage G"). Conventions for working on it: `docs/features-reference.md` ("UK MOT Common faults").

- **What shipped.** Migration 0058 (`mot_keys`, `mot_stats`, `mot_issues`, `mot_baseline`, `mot_reasons`, `mot_meta`), `pnpm ingest:mot` / `:csv` / `export:mot:csv` (seed `scripts/seed-data/mot.csv.gz`, 3.22 MB, part of `ingest:ratings:csv`), `GET /api/mot`, contract `packages/shared/src/mot.ts`, the lazy "Common faults" section (`?section=faults`) with a fail-rate-by-mileage chart, per-group rows with their own lines and expandable specific reasons, a Both / Failed / Watch for toggle, a table view and a glossary, ua / ru / en strings (80 reasons translated), the About credit with the OGL v3 statement, a `SCHEDULE.md` row.
- **Data loaded:** DVSA 2021 + 2022 + 2023 (cars 95.7M, vans 2.8M, motorcycles 2.9M normal tests; 4,422 stored make/models; 250,766 rows, ≈ 64 MB). 2019 / 2020 were not available locally; 2018 and older are not loaded (decision 0).
- **km-vs-miles check (user-guide warning):** median mileage per vehicle age agrees across 2021 / 2022 / 2023 within a few per cent → 2021 kept, plus a plausibility filter (> 40,000 miles per year of age dropped).
- **Findings worth remembering:** the ZIPs are **Deflate64** (Node zlib / `unzipper` cannot read them → `unzip -p` / bsdtar); the **2021 pair is 12 quoted comma-delimited part files whose item rows are scattered across all parts** (so "tests with the issue" needs exact per-test bookkeeping — a per-run counter over-counted by ~36M rows); the 2022 item ZIP carries a `__MACOSX` resource-fork `.csv`; `rfr_id` → top group is class-independent; 2,515 ids merge into 2,022 reason codes (top 80 ≈ 90.6 % of counts).
- **Opel = Vauxhall:** the MOT-only alias `opel -> vauxhall` lifts Opel matches from a few hundred tests to millions (Astra 2.2M); the service takes the larger of the two samples.
- **Browser-checked** on the dev stack (real DB): shared link `?section=faults` opens and loads, band highlight across charts, group → reasons expand, dark and light, 390 px mobile (no horizontal overflow), English and Ukrainian, no console errors. Not checked: Russian visually, a real touch device, the production build / service worker (`/api/mot` is online-only), a car with no MOT match in the browser (API returns `match: null`, the section shows the usual empty line).
- **Known gaps:** shares use a "." decimal in ua / ru; motorcycles match only 18 % of the registry (Chinese / UA-market brands are absent from MOT); the stored band edges and the 200-test cutoff are fixed at ingest time (re-run to change).

### UK MOT refresh, step 1: 2025 merged into the DB ✅ DONE (2026-10-12)

Stage G2 of `DATASETS_PLAN.md`, 2025 only (2024 = step 2). Numbers and decisions are in that stage's "Step 1 result". Built: `mot-zip.ts` reads Zip64 / stored ZIPs through 7-Zip (falls back to unzip / tar.exe), parses the 2024+ `\"` quote escape; `mot-lookup.ts` reads the loose `dft_item_*_extract.csv`; `mot.ts` finds `dft_test_*_extracts_<Y>.zip`; `mot-aggregate.ts` skips short rows and drops the unused sliding window in exact mode; **`--merge`** (`mergeMotData` / `mergeMot` in `mot-store.ts`, migration 0064 `mot_meta.years`) adds a year onto the tables and refuses an already-pooled year; the CSV seed carries the exact year list. Tests: `mot-store.test.ts`, `mot-zip.test.ts` (escaped quote). Browser-checked in step 2. Known gap: the old 2021–23 run reported 32.8M `revisitedBeyondWindow` rows, i.e. the sliding-window path may have under-counted 2022/23 issue rows — unverified; exact mode for all years would settle it (needs those ZIPs again).

### UK MOT refresh, step 2: 2024 merged into the DB ✅ DONE (2026-10-12)

Stage G2 of `DATASETS_PLAN.md`, 2024 (stage complete; pool = 2021–25, 6,265 tracked models). Runbook: dry-run on 2024 alone (35.0M tests indexed; car fail rate 22.8 % vs 22.4 % for 2025 and 22.8 % for 2021–23, so no anomaly), backup (`scripts/.data/mot/backup-before-2024.csv.gz`), `--reuse-aggregate --merge`, `pnpm export:mot:csv` (seed 4.55 -> 4.78 MB), browser check of "Common faults" (Ford Focus: 4 754 680 checks, 2021–2025, charts render). No code changes. Gotcha: pnpm here forwards `--` literally, so run `pnpm ingest:mot --dir …` without it. Remaining known gap unchanged: the 2021–23 sliding-window under-count risk.

UK MOT follow-up A — **Follow-up A (2026-10-12) — 2021–23 counting verified, gap closed.** Dry-ran 2022 and 2023 in window mode (`RECENT_TESTS`) and in exact mode (new `--exact` flag on `ingest:mot` forces `MotFiles.scattered` for single-file years): per-year totals (tests 34,203,099 / 34,640,366; fails; advisories; dangerous), all 13 group fail/advisory counts and every model×band row (16,345 / 20,614) are **identical (0.000 %)**, and the window run never raised `revisitedBeyondWindow` / `interleavedTests`. The old 32.8M `revisitedBeyondWindow` therefore did not come from 2022 or 2023 (2021, multi-part, is exact). No UI rate moves; no rebuild needed.

### UK MOT trim families (query-time pooling) ✅ DONE (2026-10-12)

After merging 2024–25 (1,843 new keys, 69,718 more registry vehicles matched, mostly recent EVs / hybrids) a prefix match showed one trim only (EV6: 2,109 of 7,230 tests; Highlander 1,109 of 1,755). `apps/api/src/mot/mot-family.ts` pools all trim keys on a prefix match (tests `mot-family.test.ts`); no re-ingest, exact matches unchanged. Not done: folding trim keys into an existing base key at ingest (≈ 3 % of big models such as Kuga, BMW X5) — it needs a real-model list to avoid merging "range rover sport" into "range rover".

### Registration status — last-operation chip + advanced-search filter ✅ BUILT (2026-10-10)

Result card shows a chip with the latest operation (🪖 Тимчасовий облік (військовослужбовець) · 2024, 🚫 Знято з обліку, 🔁 Зміна власника …); Advanced search got a "Registration status" dropdown (grouped by status, with a vehicle count per operation code). Migration 0059 (`ix_current_reg_oper_code`, `stats_by_oper`). Conventions: `docs/features-reference.md` → "Registration status".

### /fuel Powertrains panel ✅ BUILT (2026-10-10)

Electric/hybrid/gas/… breakdown on `/fuel`: table of classes (cars, % of fleet, models, brands, top model, avg CO₂) with a drill-down for top models, top brands, rare models and the model-year trend. Details: `docs/features-reference.md` "Powertrains panel".

### Canada recalls ✅ BUILT (2026-10-10, stage H cut down)

Third market group ("Canada (Transport Canada)") in the Recalls block, holding only the Canadian safety campaigns with no US (NHTSA) twin: 1,595 campaigns / 10,762 model-year links of 7,648 since 2010 (79.1 % have a twin).
Why cut down: overlap research the same day showed ~97 % of Canadian campaigns repeat NHTSA; the rest are Canada-specific rules and models the US does not sell (Qashqai, X-Trail, Sprinter CDI names).
Full write-up, twin rule, numbers and files: `DATASETS_PLAN.md` "Stage H — done"; conventions: `docs/features-reference.md` "Canada recalls without a US twin".

### Wikimedia hero-image cache — alias passes and coverage run log (moved from PLAN.md 2026-10-11)

**2026-10-09 — alias passes done (✅):** `packages/shared/src/wikiAliases.ts` (`wikiSearchName`) maps registry factory indexes / engine-code
names to searchable names (VAZ 21104 → VAZ-2110, Niva, Priora, Kalina, ZAZ Sens/Slavuta/Tavria, GAZ, UAZ, Geely MK, Mercedes
E-Class/ML/Sprinter, BMW "116 i" → 1 Series, trailing engine sizes stripped); rows keep the registry key, only the search uses the alias.
`pnpm ingest:wiki-images -- --aliased` ran 3 passes (447 + 752 + 919 models, 0 failures left). The coverage script had a whitespace
mismatch (registry `DAEWOO  LANOS`) and showed a false "33% not processed"; fixed. **Real coverage: 62.8% → 98.0% of cars** (13.10M;
266k cars / 2.0% still `not_found`, mostly tiny trim-code models like "307 xs 2.0 e"). No wider pre-warm is needed. Soviet/UA photo sites
(autoussr.ru, zaz.drive.place, sovietcarmodels.com, 24tv) were **not** used: copyrighted. Write-up: `docs/plan-done.md`.
**2026-10-10 follow-up (✅):** live fallback now uses `wikiSearchName`; ~40 new alias rules; `--aliased` stopped early (≈1,800/2,212 models); **coverage 98.0% → 99.0%** (126k cars still not_found). Details: `docs/plan-done.md`.
**2026-10-10 second session (✅):** `--aliased` finished, `--retry-failed` cleared, tail rules added (Doblo, Sorento, Mitsubishi, Peugeot trims, Geely LC/FC), diacritics fixed in title matching; **coverage 99.1%** (114.7k cars not_found), CSV re-exported. Details: `docs/plan-done.md`.

### Modal motion + MOT "My car's mileage" modal full height ✅ BUILT (2026-10-11)

`MotCarModal` panel is always full viewport height (`h-full`, content scrolls inside) so switching range chips no longer resizes it. Open / close animate: `animate-modal-backdrop` + `animate-modal-panel` (`global.css`, reduced-motion = none); closing sets `data-closing` and unmounts on the panel's `animationend` (400 ms timeout fallback; immediate under reduced motion). Content under the chips is keyed by band (`animate-fade-in`) and its group / reason rows stagger in with `animate-row-in`. `Model360Modal` does not use these yet. Conventions: `docs/features-reference.md` "UK MOT".

### Car generations (stage I) ✅ BUILT (2026-10-11)

Chip "XV40 · 2006–2011" (🧬) next to the VehiclesDB chips on the plate card and in VIN typical data; popover = previous / next generation, body styles, platform, credit. Shown only when the car's model year falls inside a known span (a boundary year shared by two generations picks the newer and says so).

- **Data:** `registry.model_generations` (0061; key = `makeKey`/`modelKey` of the registry spelling, shown names from the article title). `scripts/src/generations.ts` + pure `generations-parse.ts`: targets = top 300 pairs of `stats_model_grouped` folded through `wikiSearchName`; per target Wikipedia search → series article → generations from Wikidata P179, else "Series (code)" prefix titles, else article section headings (trusted only when ordinals are consecutive); years from the infobox (`model_years` + `production`, first range only, earlier start / later end), end filled from the next start, last end from the series infobox. Variants nested in another generation's span (X5 M) are dropped. Result: **152/300 models, 614 generations, 60.7 % of the pairs' cars**; seed `seed-data/model-generations.csv.gz` (in `ingest:ratings:csv`).
- **API/contract:** `apps/api/src/generations/`, `packages/shared/src/generations.ts` (own file; `pickGeneration`, `generationSpan`); matcher = `matchVdbModelAcrossMakes`. Web: `GenerationChip.tsx`, `generationQuery` (offline `rdw` group), About credit (Wikidata CC0 / Wikipedia CC BY-SA).
- **Known gaps:** VAZ/ZAZ/Daewoo and Audi A4/A6/Lanos have none; chains with a missing generation leave a hole (no chip rather than a guess); a few Wikidata spans are off by a year (Mercedes W212); discontinued models whose article lacks a production end show an open last span. Not in "Copy all info". No override CSV yet. Browser-checked on a Camry 2008 (mobile width, dark theme); light theme and desktop not checked.

### Generation specs from Wikipedia (stage K) ✅ BUILT (2026-10-11)

Section "Generation specs" (📖, share id `engines`, collapsed by default) under the plate card: one key/value card per engine of the car's generation (power kW + hp, displacement, fuel, cylinders, engine code, chassis code), a "Drive and gearbox" folder, and "Dimensions and mass" only where the Dutch register (RDW) has no row for the model. Every block names its Wikipedia edition and links to the article; copy says the figures are catalogue values for the generation, not for this car. A miss hides the section.

- **Parser:** `packages/shared/src/wikiSpecs.ts` — infobox + body-table parser (en / ru / uk / de / cs / ja / ko aliases, `convert`/`cvt` expansion, "one unambiguous value or null", sanity bounds); 17 real-article fixtures in `packages/shared/src/fixtures/wiki/`. Probe: `scripts/src/wiki-specs-probe.ts`.
- **Data:** `registry.model_spec_wiki` (0062), `ingest:wikispecs` (`scripts/src/wikispecs.ts` + `wikispecs-merge.ts`, cache `scripts/.data/wikispecs/`), seed `wikispecs.csv.gz` = 606 rows / 614 generations / 152 models. Each block (dimensions, engines, drive) comes from one edition (`src_*`, `engines_*`, `drive_*`). Fill: engines with power 66 %, layout 90 %, transmission 38 %, dimensions 5 % (only where RDW has no model).
- **API/web:** `apps/api/src/wikispecs/` (`GET /api/wikispecs`, matcher = `GenerationsService.locate()`, shared with the generation chip), contract `packages/shared/src/wikiSpecsApi.ts`, `WikiSpecs.tsx`, query key `['rdw','wikispecs',…]` (cached offline with the rdw group), ua/ru/en strings, About credit. Gap dimensions live in this section, not in `RdwSpecs.tsx` (they exist exactly when the Specs block is hidden).
- **Checks (step 5):** format, lint (0 errors), type-check, 1022 tests pass, shared built. Browser: СЕ9990СВ (Prado J250, 4 engines), СЕ9031СХ (Teana J32: engines + drive + RU dimensions), КА2209ТВ (Golf, 33 engine cards from DE, drive from EN, no dimensions) at 485 px, dark and light, via `?section=engines` (opens and scrolls); no horizontal overflow, no console errors.
- **Follow-up done (2026-10-11):** the matching engine is highlighted/first with deltas for the rest, year-in-generation line, kerb mass shows the car's registered mass, and drive/gearbox became translated key/values (`WikiDrive.helpers.ts`).
- **Known gaps / follow-ups:** a few engine titles lack a fuel (Golf "2.0 л · 135 кВт") or show a min–max range for hybrids; engine vs chassis code split (`splitWikiCodes`) is a shape heuristic; the card bundle (`CardService`) does not carry wikispecs yet, so the section makes its own request; VAZ/ZAZ/Daewoo/Chery have no rows until stage I covers them.

### Spec rankings + section skeletons ✅ BUILT (2026-10-11)

/stats gets a second ranking panel under Heaviest / Lightest: highest and lowest passenger-car models by power, engine displacement, height, length and fuel tank, with metric tabs (top 5, expandable to 10, each linking to advanced search). Every lazy result-card section that fetches on expand now shows a skeleton instead of a "Loading…" line.

- **Data:** `registry.stats_spec` (0063), `scripts/src/spec-stats.ts` (`db:refresh-spec-stats`, listed in `DERIVED_REFRESH_SCRIPTS`). Power / displacement = 5th / 95th percentile of the registry column (range-checked; 99th let an 835 kW Kyron win; pure-electric capacity is a placeholder and skipped). Height / length = matched RDW year-medians (well-sampled years), else the model's Wikipedia generations; fuel tank = Wikipedia only. Matcher = `matchRdwModel`; registry spellings of one reference model merge.
- **API/web:** `specBoards` in `/api/stats/top` (floor 500 vehicles, default `{}`), `SPEC_METRICS` in `packages/shared/src/specMetrics.ts`, `SpecModelsPanel` / `SpecModelList` (+ `.helpers.ts`), `stats.spec.*` strings in ua/ru/en.
- **Skeletons:** `components/ui/SectionSkeleton.tsx` (rows + `role="status"`) replaces the loading line in the ratings sections, recalls, MOT, EV, fuel economy, news, social, photos, videos, stock and the VIN / plate history blocks. Specs, Engines and Wiki specs are left alone: they hide on a miss.
- **Checks:** type-check, 1041 tests pass. Real DB: 662 length, 521 height, 5 fuel-tank, ~1800 power, ~2100 displacement model rows.
- **Known gaps / follow-ups:** fuel tank has only 5 ranked models (18 of 606 Wikipedia rows carry a tank) until `ingest:wikispecs` covers more; registry-filed vans (Crafter, Transit) rank as cars; spec boards are passenger-only (no group tabs, trucks / buses not ranked); not on the home page; no committed seed (rebuilt from existing tables).

### /stats, /fuel, /safety explanations + sources, collapse-all scoped ✅ BUILT (2026-10-11)

Every /stats section now has a ❓ explanation (what the data means, where it comes from, what is and is not listed) ending in a "Sources" line; the floating collapse-all button shows on plate / VIN result pages only.

- **Explanations:** `SectionInfo` (`section.about.<key>`) keys `statsSummary` (page header), `statsTopBrand|Model|Color|Region` (one per leaderboard card), `statsWeight` (group tab row), `statsSpec` (metric tab row), `statsTable` (next to the Table / Map toggle); titles `stats.weight.title`, `stats.spec.title`, `stats.table.title`. ua/ru/en. The VehiclesDB "Markets" panel already had `stats.vdb.info`.
- **Sources named:** data.gov.ua registrations dataset (MVS service centres), the plate-prefix → region table, RDW open data, Wikipedia generation specs. Thresholds are worded "a few hundred vehicles" (weight and spec floors are 200 in `weight-stats.ts` / `spec-stats.ts`).
- **Collapse-all:** `ScrollButtons` renders it only when the path is one segment outside `ROUTE_TITLE_KEYS` (the `/:query` plate / VIN route); "back to top" stays everywhere.
- **/fuel and /safety:** same treatment. Keys `fuelSummary|fuelPowertrain|fuelChart|fuelModels|fuelDistribution` and `safetySummary|safetyChart|safetyModels|safetyDistribution` (titles `fuel|safety.chart.title`, `fuel|safety.models.title`); the model lists take an `info` prop, so the ❓ also shows on the home page boards. Floors worded from the code (brands 2000, models 1500 matched cars; sources EEA/EPA and Euro NCAP / JNCAP / C-NCAP / KNCAP / IIHS).
- **Known gaps / follow-ups:** `STATIC_ROUTES` in `use-header-vehicle-label.ts` lacks `/fuel` and `/safety` (`ROUTE_TITLE_KEYS` is the complete list); the spec floor is 200 in `spec-stats.ts` (stored) and 500 in `stats.service.ts` (shown) — `docs/features-reference.md` now says both.

## Wikimedia photos for КРАЗ trucks (2026-10-11)

The pre-warm skipped trucks (`kind ILIKE '%легков%'`) and `63221` had no alias to the `KrAZ-6322` article, so КРАЗ plates (e.g. `04ВЕ9280`, КРАЗ 63221, 2012) showed no photo.

- **`ingest:wiki-images --all-kinds`** drops the passenger-car filter in `loadGroups`; default behaviour unchanged.
- **`wikiSearchName`**: brands `краз` / `kraz` → `KrAZ-<number>` (`6322xx` → `6322`); test in `wikiAliases.test.ts`. `krasz` deliberately excluded (trailer codes).
- **`leadLanguages`**: `краз` added to the `ru` list (en → ru → uk).
- **`--brand` filter** now also matches `"<brand> <model>"` brands — the first run missed `краз 63221` (stored `not_found` by an earlier live lookup) until this was fixed and `--retry-not-found` was run.
- **Run:** `pnpm ingest:wiki-images -- --all-kinds --min-cars 1 --brand краз --brand kraz --rps 2` (+ `--retry-not-found`): 64 of 118 groups with a photo, 0 failed; `краз 63221` 11/19 years. The API's in-memory image cache holds earlier `null` answers until restart.
- **Not done:** re-export of `wiki-images.csv.gz`; other truck brands (МАЗ, КамАЗ, ЗІЛ).

## Wiki photo origin label, on-demand refresh, RAF-2203 alias (2026-10-12)

`01АР8763` (РАФ 220301, 1992) showed no photo: `220301` is a trim of the RAF-2203 article and an earlier live lookup had stored `not_found`. A first attempt to switch live lookups off (`WIKI_IMAGE_LIVE`) was dropped in favour of showing where a photo comes from.

- **Origin:** `wikiImageResponseSchema` gains optional `from: 'db' | 'live'`; `WikiService` tracks it through `Resolved` (`peekImage` → `db`). Hero label "DB" / "Wiki live" top-left.
- **Refresh:** `?refresh=true` on `/api/wiki/image` and `/api/wiki`; "Update photo" button bottom-left (ua/ru/en `wiki.imageRefresh*`). A miss never overwrites an `ok` row.
- **`wikiSearchName`:** РАФ/RAF `2203`, `2203-xx`, `2203xxx` → `RAF-2203` ("РАФ-2203"); inputs are now lower-cased inside (upper-case registry brands never matched the lower-case rules, e.g. ГАЗ / УАЗ).
- **Stale rows:** models that now match an alias but were stored `not_found` stay so until "Update photo" or `ingest:wiki-images --retry-not-found`. No test yet for the RAF alias itself.

### Stages I / K coverage round ✅ BUILT (2026-10-11)

Measured on the real registry (top 1,500 model groups = 15.4M cars): generation rows covered 53 %, engines 50 %. After this round the top 600 targets give **376 models / 1,098 generation rows covering 86.5 % of their cars** (was 152 / 614 / 60.7 % for the top 300), and **1,093 spec rows, engines on 94 % of generations (was 66 %), with power 72 %**.

- **Heading parser** (`generations-parse.ts`): ordinal headings may carry a platform code (`First generation X76 (FC/KC; 1997)` → code X76); code headings are read as the longest run of consecutive codes of one shape (`C4 (Typ 4A, 1994)`, `Vectra A (1988–1995)`, `Zafira C/Zafira Tourer (2011)`), so `S6 (2012–2018)` / `A6L` variants and other brands' articles are ignored. Fixes Audi A4/A6, Kangoo, Vectra, Zafira.
- **Source choice** (`chainDefects`, `chainScore`, `fillGaps`): Wikidata, "Series (code)" titles and headings are all considered; score = generations − 2 × defects (holes, clamped mid-list spans, a stale tail for a model still produced); generations of the losing sources that start inside a hole or after the tail are merged in (Polo Mk6, Corolla E160). `Series Mk6` titles count as prefix articles. Generations starting after the current year are dropped (Rogue "T34; 2027").
- **Cross-make search:** `SERIES_BRAND_ALTS` (Renault→Dacia, Opel→Vauxhall, Chevrolet↔Daewoo); `resolve` tries each candidate article until one has a chain (Duster: "Renault Duster Oroch" has none, "Dacia Duster" has).
- **Single-generation models:** one row, `source = 'single'`, empty code/label, span = the widest production span of the article (`productionSpan`: Lanos 1997–2020 because ZAZ built it). Fallback only — a real chain from any candidate wins. `GenerationChip` hides when `total < 2`; the specs section uses model-level strings (`wikispec.footnoteModel`, `wikispec.info.leadModel`). The row exists so stage K can attach engines (VAZ-2109, Lanos, Sens).
- **Pinned titles:** `scripts/src/generations-titles.csv` (registry name → article; VAZ-2109 → Lada Samara, 2107 → Lada Riva, Sprinter, M-Class, Prado …), the stage I twin of `wikispecs-overrides.csv`.
- **Stage K parser** (`wikiSpecs.ts`): ru/uk `{{Двигатель}}` templates (`engineTemplates`: объём cc, мощность kW, мощность лс hp, fuel from name / АИ / ДТ); an article with one infobox per generation is read through `yearFrom` (`blockByYear`: closest production start, narrowest span wins over the model-wide block). Fixture `mazda6.ru.wikitext`. `wikispecs.ts` passes `yearFrom`.
- **Run:** `ingest:generations -- --limit 600` then `ingest:wikispecs` (both resumable; Wikipedia cache in `scripts/.data/`), seeds re-exported (`model-generations.csv.gz` 20 KB, `wikispecs.csv.gz` 204 KB).
- **Checks:** format, lint (0 errors), type-check, 1,055 tests, shared rebuilt. API-checked (A6 2008 → C6 + 20 engines; Logan 2010 → L90/U90/F90; Sens → 1 row, 9 engines, no chip; Polo 2019 → Mk6; Mazda 6 2010 → GH1/GH2). **Not browser-checked** (the chip hide and the model-level strings are untested in the UI).
- **Not done:** model-name leaks that the matcher already folds (Octavia a5/a7/Tour — verify on real plates before adding aliases), Passat B7 (no separate article), Opel Vivaro, Peugeot Partner / Expert, Ford Fusion (separate Europe/Americas articles), Chery/Geely, widening past 600 targets.

### Stage K follow-ups + alias-leftover audit ✅ BUILT (2026-10-12)

- **Card bundle:** `wikiSpecs` is a new part of `GET /api/card/:plate` (`CardService` calls `WikispecsService.wikispecs(brand, model, year)`, only with a year; `WikispecsModule` now exports the service; `cardBundleResponseSchema.wikiSpecs` is `.nullable().optional()`). `seedCardBundle` writes it under `wikiSpecsQuery`'s key, so the "Generation specs" section no longer fires its own request. Tests: `card.service.test.ts`, `queries.card.test.ts`.
- **Engine / chassis split** (`splitWikiCodes`, `WikiSpecs.helpers.ts`): checked against the 577 distinct codes stored in `wikispecs.csv.gz`. Found 80 bare numbers (displacements the table put in the code column — `1798`, `2995` …) and chassis-shaped engine families (`B38/B47/B48`, `TU1–5`, `XU7`, `XUD7/9`, `DV6`, `DW8/10`, `EP3/6`, `HR12`, `EA211/288/888`, `VR5/6`, `M274`). Numbers are now dropped, the families filed as engines (`ENGINE_FAMILY`). Toyota/Mazda/Mitsubishi codes such as `ALE20`, `GSE20` stayed ambiguous until the parser stored the two kinds separately (next bullet; the re-ingest from the cache takes seconds, not an hour).
- **Audit — already done, notes were stale:** `de` is in `BASE_WIKI_LANGS` (`en, ru, uk, de`); the "extra makes have no generation rows" carry-over is wrong for VAZ / Lada / ZAZ / Daewoo / Chery / Geely / BYD (`generations-titles.csv` pins them; the seed has 13 / 3 / 5 / 3 / 1 / 3 / 3 rows) — bikes and buses still have none; the stage M leftovers (Geely `jl7162`, Chrysler `gr.voyager`, Skoda `octavia a8`, Citroen `c1sx`, Smart `cabrio`, Renault `taliant`, Honda `m-nv`) all have rules in `wikiAliases.ts` (BYD `leopard 3` and a dated Honda photo are real Commons gaps).
- **Left as misses (data is not on Wikipedia yet):** Tucson NX5, Qashqai J12.
- **Engine vs chassis codes stored separately (2026-10-12):** `WikiEngine.engineCodes` (also `WikiEngineJson`, `wikiEngineSchema`, `engineJson` in `wikispecs-merge.ts`; jsonb, no migration). The table parser splits the old `code` column kind into `engineCode` / `chassisCode` / ambiguous `code` by header; engine columns also take "OM 607" and digit-less all-caps codes ("CJZA"). `engineKey` includes the engine codes, so variants that differ only in code are no longer merged (golf7.de fixture 33 → 38 engines). Web: `wikiRowCodes` uses the stored split when `engineCodes` is present, else `splitWikiCodes`. New fixtures: `bmw7e32.uk`, `citan.ru`, `civic3.de`, `golf4.ru`, `lodgy.en`. Re-ingest from the cache: 1,093 rows, 2,350 of 8,970 engines carry the marker, 288 rows with chassis-list codes stay ambiguous (guess). Spot-check (Camry, 3 Series, Lexus IS, Golf, 206): Lexus IS `GSE20` / `ALE20` are chassis, `4GR-FSE` / `2AD-FTV` engine; BMW `M20`, `M30`, `S14`, Golf `EA888` are engines (the shape guess had filed them as chassis). Cleaned up afterwards: gearbox words (`3-phase`, `N-speed`) are dropped by `chassisOf` (`GEARBOX_WORD`) and guarded in `splitWikiCodes` for old rows; a trailing hyphen is stripped from codes (Prado `E-VZJ95W-GKPGK` is cut at 9 characters, now `E-VZJ95W`; fixture `prado90.en`). Peugeot 206 has no code column at all. Browser-checked `?section=engines` on КА2209ТВ (Golf 2014: "Код двигателя EA888").
- **Checks:** format, lint (0 errors), type-check, 1,090 tests, shared rebuilt. **Not browser-checked** (card bundle seeding of the section).

### On-device "Translate" for all untranslated source text ✅ BUILT (2026-10-11)

Owner decision: the stage D2 full translation run is skipped; the real-time "Translate" button (already on recall fields) is the pattern for every untranslated key/value. Added: `WikiSpecRow sourceLang` (engine note / raw text, raw drive rows), `DriveRow.raw`, `untranslatedReasons` / `reasonText` (UK MOT reasons without a static label, one link per group and in the car modal), and a link under the generation chip's body styles. Convention written in `docs/features-reference.md`. Checks: web type-check, 274 web tests (+2). **Not browser-checked.**

### UK MOT follow-up B: trim keys folded at ingest ✅ DONE (2026-10-12)

DVSA's 2024+ files put the trim in the model, so exact matches only saw their own key (Kuga: 1.24M of 1.35M tests under "KUGA"; X5 419k of 447k) and trim keys under 200 tests per run were untracked. Built: `scripts/src/mot-fold.ts` (`MotFold`, `MOT_KEEP_SEPARATE`, `baseModelName`), `mot-real-models.json` (829 keys, from `mot-fold-build.ts`), `KeyCache` folds per row, `foldCensus` folds the cached censuses so the tracked set uses folded keys. Rule and the false folds it needed a keep list for are in `docs/features-reference.md` "Matching / Trim families". Tests: `mot-fold.test.ts`. **Full rebuild of 2021–25** from the ZIPs (backup `scripts/.data/mot/backup-before-fold.csv.gz`): tracked models 6,265 -> 4,437 (cars 2,438, vans 123, motorcycles 1,876), `mot_stats` 248,906 rows, seed 4.78 -> 3.57 MB. API after: Kuga 1,357,045 tests (exact), X5 448,491, Transit Connect 833,598 and Range Rover Sport 587,187 stay their own keys, EV6 (prefix) 7,611, Highlander 349, "IONIQ 5" its own key. Browser check: Land Cruiser Prado "Common faults" renders (111,545 tests). Known leftovers: Niro EV / Soul EV pool into Niro / Soul (trims of the same name); a new post-2021 model with an old-model prefix is folded until it is added to the keep list.

### UK MOT follow-up C: electric trims split from the base model ✅ DONE (2026-10-12)

An electric trim folded into its base model diluted both charts (a pure EV has no exhaust faults, other brake/tyre wear): Kia Niro mixed 55k hybrid tests with ~39k EV ones a year. Built: `MotFold.split` (`scripts/src/mot-fold.ts`) counts a trim whose words after the base contain a standalone `EV`/`BEV`/`ELECTRIC` word under `<base>ev` ("NIRO 4 + EV" -> `niroev`, name "NIRO EV"); not split: `MOT_EV_ONLY` (Zoe, Leaf) and kept-separate models. `ingest:mot` gates it on the pooled census (`evAllowed`: 17 of 30 `ev` keys reached `MOT_MIN_KEY_TESTS`, the rest fold back). API: optional `fuel=electric|other` on `GET /api/mot` (`MOT_FUEL_HINTS` in `packages/shared/src/mot.ts`, so offline-cached answers still parse); an electric car on an exact match uses `<base>ev` when it has >= `MOT_MIN_EV_KEY_TESTS` (1,000) tests (`evKeyOf`), else the base. Web sends the hint only when `registryFuelClass` is known (`motFuelHint`; hybrids = `other`). Tests: `mot-fold.test.ts`, `mot-family.test.ts`, `MotFaults.helpers.test.ts`. **Full rebuild of 2021–25** (backup `scripts/.data/mot/backup-before-ev-split.csv.gz`): tracked models 4,437 -> 4,454, seed 3.57 -> 3.58 MB. Checks: Niro 193,258 + Niro EV 79,901 = 273,159 (old total); Kuga 1,357,045, X5 448,491, Transit Connect 833,598, Range Rover Sport 587,187, Highlander 349, EV6 (prefix) 7,611 unchanged. Other new `ev` keys: ZS EV 40.9k, Cooper S 30.7k, 208 21.2k, 2008 19.3k, Mokka 9.0k, Kona 6.1k, Soul 5.9k, XC40 4.9k. Browser check: electric Niro (2020) shows "KIA NIRO EV" 79,901 tests, petrol Niro (2019) "KIA NIRO" 193,258. Known leftovers: pre-2024 files carry no EV marker, so the `ev` key holds 2024-25 tests only and earlier EV tests stay in the base; EV-only models split over trim keys (Polestar 2, MX-30) are not folded (prefix pooling covers them); bare `E` suffixes (Corsa-e) are not recognised.

### UK MOT follow-up D: keep-list audit and abbreviation aliases ✅ DONE (2026-10-12)

Audited every key `MotFold` folds (2024-25 censuses, groups >= 250 tests/yr, first word after the base) for post-2021 models or renames that extend an older model's name and were wrongly folded. Added to `MOT_KEEP_SEPARATE`: `car|suzuki|sx4scross`, `car|vauxhall|grandlandx`, `car|vauxhall|crosslandx`, `car|ds|ds3crossback`, `car|volkswagen|tiguanallspace`, `car|ford|tourneocourier` (no van-kind keys exist for them). New `MODEL_ABBREVIATIONS` in `scripts/src/mot-fold.ts` expands "DISCOVERY SPT", "RANGE ROVER SPT" and "TIGUAN ASPACE" before the prefix lookup (these used to fold into Discovery, Range Rover, Tiguan); `baseModelName` expands them too. Tests: `mot-fold.test.ts`. **Full rebuild of 2021–25** (backup `scripts/.data/mot/backup-before-keep-list.csv.gz`): tracked models 4,454 -> 4,459, seed 3.58 -> 3.59 MB. Checks (API, parent before -> parent + new): Grandland 261,946 -> 169,652 + Grandland X 92,294; Crossland 247,826 -> 195,698 + Crossland X 52,128; SX4 207,607 -> 199,330 + SX4 S-Cross 8,278; Tiguan 1,077,792 -> 1,063,833 + Allspace 13,959; Tourneo 66,557 -> 65,595 + Courier 962; Discovery 779,941 -> 768,946 (Discovery Sport 510,340 -> 521,335); Range Rover Sport 587,187 -> 587,536; DS3 162,540 -> 162,055 + DS 3 Crossback 4,054 (its electric tests moved out of `ds3ev`, which has no split any more). Kuga 1,357,045, X5 448,491, Transit Connect 833,598, EV6 (prefix) 7,611 and Niro 193,258 unchanged. Not split, on purpose: see the list in `docs/features-reference.md` "Matching / Trim families".

### Stage K leftover, Step 5 — empty rows, pins, browser check (2026-10-12)

`wikiSpecs.ts`: `Infobox UK Bus` added to `INFOBOX_NAME` (MAN Lion's Coach now stores 3 rows; fixtures `lionscoach.en` / `lionscity.en`), `parseEngine` reads decimal cc. `generations-titles.csv`: Bajaj Dominar → "Dominar 400". Still empty: Suzuki Intruder (empty infobox, prose only), SV650 (transposed model-year table — needs a new table parser), MAN Lion's City (RDW has it). Per-language pin proposal (Neoplan/Setra de, Jawa ru) and the reasons for each unmatched bike are in `DATASETS_PLAN.md` "Step 5 done". Bike + bus cards checked in the browser (dark desktop, light mobile).

### Stage K leftover, Step 6a — per-language title pins (2026-10-12)

`generations-titles.csv` is now `query,title,lang` (`lang` default `en`, two-column rows still parse; `parseTitlePins`). `fetchSeries` reads `https://<lang>.wikipedia.org`; the stored `wiki_title` becomes `de:Title` (no migration; `splitWikiTitle` / `wikiTitleUrl` in shared). A non-en series skips the en-only Wikidata and "Series (code)" sources (headings or a single row from the article's infobox years; `productionSpan` also reads `Produktionszeitraum` and the ru/uk years fields). `ingest:wikispecs`: `editionTargets` makes the prefixed edition primary and takes the others from its langlinks. No reader needed a change: the web never uses `wikiTitle`, the spec source link uses the page's own `lang`/`title`. Tests: pin parsing, title helpers, `editionTargets`, de production field. **Coverage: none.** de "Neoplan Cityliner" (N116) is prose only (no infobox/table) → no years, pin not kept; N316 not covered by it; de has no "Setra S 300" article and no S 215/315/215 HD/315 HD articles (only S 315 HDH, GT-HD, UL, NF, S 417 HDH, S 431 DT, which need de `Infobox Bus` in `INFOBOX_NAME`). First real use of the path: 6b Jawa 350.

### Stage K leftover, Step 6c — transposed model-year tables (2026-10-12)

`wikiSpecs.ts`: a third table layout in `tableSpecs` — `Model year | 1999–2002 | 2003 | 2017–present` as header, one row per attribute (`modelYearColumns` detects it, `modelYearSpecs` reads it). `yearFrom` (now passed to `tableSpecs`) picks the column whose range holds it; colspans were already expanded by `expandSpans`, so a merged cell covers every column and an empty / missing cell stays empty (never a neighbour's). Per cell only the first line counts (the base "naked" model before the S / A variants). Only engine / power / displacement-by-label / dimension rows are read; dry weight is skipped (wet weight = kerb), section-title rows (one repeated text) are skipped. Such a table is used even in a `series` article (headings name no generation — the year is the selector). Side fixes: `powerKwOf` reads decimals ("64.2 hp"), and "Fuel capacity" is the `tank` column, no longer `displacement` (matched `capacity` first). Result: Suzuki SV650 1999 / 2003 / 2017 store engines (645 cc 48 kW / 645 cc 55 kW / 56 kW — the 2017 column's engine cell has no cc, so none); dimensions NULL (RDW). A full `ingest:wikispecs --dry-run` (424 models) ran clean; the seed CSV differs from HEAD only by the three SV650 rows.

### Stage K leftover — motorcycles and buses (2026-10-12)

Scoped pass: 35 pinned Wikipedia titles (Honda, Yamaha, Suzuki, Kawasaki, BMW, Bajaj bikes; Iveco Daily, MAN, Mercedes T2/Citaro buses), `MODEL_ALIASES` for bare Sprinter / T2 / Citaro / LT / Daily codes, `wikiSpecs.ts` reads `wet_weight` and the bike `power` field. Coverage: 7.7 % of motorcycle and 56.9 % of bus registrations resolve to a generation row. Details and the unmatched list: `DATASETS_PLAN.md` "Step 4 done".

### Stage K-M4 — Kawasaki / BMW motorcycle pins ingested (2026-10-12)

The 17 pins of commit `bb9bd40` (`generations-titles.csv`) were ingested on the real DB with owner approval limited to `registry.model_generations` and `registry.model_spec_wiki` (`registrations` / `ingested_resources` untouched).

|                     | before | after                                          |
| ------------------- | ------ | ---------------------------------------------- |
| `model_generations` | 1,155  | 1,172 (+17: Kawasaki 10, BMW 7; all `single`)  |
| `model_spec_wiki`   | 1,147  | 1,165 (+18: Kawasaki 10, BMW 7, Bogdan A092 1) |

- **How:** the default `--limit 300` never reaches bikes (90–680 cars each vs ~7,970 at rank 300), so each pin ran as `ingest:generations --only "<query>"` (replaces only that make/model key). `ingest:wikispecs` then ran in full (cache in `scripts/.data/`, no `--refresh`).
- **Wikispecs side effect:** the full run rewrote 98 existing non-bike rows (mostly `engines`: parser changes since the last ingest plus live-article drift). Reverted: the seed is HEAD + the 18 new rows, loaded with `--from-csv` and re-exported; diff = 18 additions, 0 changed, 0 removed. Re-run the whole table later as its own reviewed step (Audi A5 regresses to a Russian summary line; Audi 80 and Chevrolet Aveo 2023 improve).
- **Checks:** Versys 650 = 649 cc / 50 kW (OK). **Versys 1000 is not 1,043 cc / 87 kW**: 9 engines from another table (the closest, "R4 1043 88 kW"). Browser: Kawasaki Versys 650 (`ВІ1923АВ`) and BMW F800GS (`АА4938АХ`) cards, `?section=engines`, light and dark, render correctly.
- **Pins that are poor data:** BMW K1600GT 2011–2011; F700GS and F800GS both 2008–2013 (shared "F series parallel-twin" article); card model name for F-series is the article title.
- **Registry spellings without a pin** (cars): Ninja 400R 236, Ninja 250R 123, Ninja 650 102, K1600GTL 198 + 116, R 1200RT 311 + 146, S 1000 R 235, S 1000XR 198, R 1300GS 156, F 750GS 132, F 850GS 125, R 1250 RT 122, R 1200R 105, R 18 97. `--only` does not report unmatched spellings, so this list comes from a registry query, not the ingest.

### Stage K-M5 — K-M4 follow-ups: Versys 1000, F-series years, 11 more pins (2026-10-12)

DB scope as in K-M4 (`model_generations`, `model_spec_wiki` only). Counts: `model_generations` 1,172 → 1,184 (+11 pins; S 1000 XR has 2 generations), `model_spec_wiki` 1,165 → 1,177 (+12). The wikispecs seed is HEAD + the changes below (diff: 12 added, 2 replaced, 0 other changed); the 98 drifted rows are still not taken.

- **Versys 1000 root cause** was not the English article (it has no body table). The row came from the **German** article: `Infobox Motorrad` was not in `INFOBOX_NAME`, so its `Hubraum` / `Leistung` were never read and the competitor comparison table (KTM, Ducati, Triumph … with `Hubraum`, `kW`) was taken for the model's engines. Fixes in `packages/shared/src/wikiSpecs.ts`: `Infobox Motorrad` recognised; `Hubraum` + `Leistung` (`88/120 bei 9000` = kW/PS) read into one engine when the engine field has none; a table that shares **no displacement (±3 %)** with the infobox no longer overrides it. Fixture `versys1000.de.wikitext` + 2 tests. The live en article now wins for Versys 1000 anyway (1,043 cc / 87 kW); Versys 650 unchanged (649 cc / 50 kW).
- **F700GS / F800GS years** (`scripts/src/generations-parse.ts` `productionSpan`): the shared article's field `F800GS (2008–19)<br/>F800GSA (2013–19)<br/>F700GS (2012–19)<br/>F650GS (2008–12)` was read with 4-digit years only (`2008–19` gave 2008), so max = 2013. Short ends are expanded, and a multi-model field is narrowed to the entries naming the target model. F700GS now 2012–2019, F800GS 2008–2019. Test added.
- **cc over litres** (`parseEngine`): a bike's vertical spec table folds the oil capacity into the engine text (`248 cc … SAE 10W40/1.9 L`) and the litres pattern won (Ninja 250R stored 1,900 cc). An explicit cc figure now wins.
- **11 pins added** (`generations-titles.csv`): Ninja 400R, Ninja 250R, Ninja 650 (→ "Kawasaki Ninja 650R"), R 1200 RT, R 1200 R, S 1000 R, S 1000 XR, R 1300 GS, F 750 GS, F 850 GS, R 18. All resolved. Not pinned: **R 1250 RT** (no en article) and **K1600GTL** (same "BMW K1600" article as K1600GT, whose infobox says only "March 2011").
- **Still open:** a lone production year with no end ("March 2011") becomes `2011–2011` in `productionSpan` (BMW K1600GT, Honda NC750XD 2012–2012, VW Beetle 2003, KrAZ 6510 1992); treating it as open-ended would be right for bikes but wrong for dead models, so it needs a decision. F700GS shows the article's 63 kW (the F800GS figure; the real F700GS is ~55 kW) because both share one article.

**K-M5 follow-up (lone production year).** `productionSpan` now returns an open end (`to = null`) for a lone start year with no range or "present" when the article uses `Infobox motorcycle` / `Infobox Motorrad` (rule chosen by the owner). Cars and trucks keep the one-year span (VW Beetle 2003, KrAZ 6510 1992). Re-ingested BMW K1600GT (2011–now), NC750XD (2012–now); new pin `Bmw k 1600 gtl` → "BMW K1600" (2011–now). `model_generations` 1,184 → 1,185. Still open: R 1250 RT (no en article), F700GS shows the F800GS 63 kW, 98 drifted wikispecs rows (not in the seed), pre-existing lint error in `use-car-hero-image-actions.ts`.

**K-M5 follow-up 2 (wikispecs drift, 98 → reviewed).** A full cached `ingest:wikispecs` against the HEAD seed changed 150 rows (engines 137). Cause of the car regressions: the K-M4 rule "a table naming no engine (no displacement, no engine code) loses to the infobox" also fired on cars, replacing per-variant power figures with an infobox line holding displacement only (Audi 80, Lexus IS, Toyota Corolla, Mercedes M-class, 25 more). `parseWikiSpecs` now lets such a table win when the infobox states no power at all (`infoboxHasPower`). Result vs HEAD: worse 38 → 13, better 27, neutral 14, displacement rounding only 58. The seed keeps the HEAD row for the 13 still-worse rows (audi|a8|2009, bmw|r1200gs|2004, honda|cb400sf|1992, mazda|cx7|2006, mercedesbenz|cclass|2007 and 2014, opel|corsa|1993, peugeot|206|1998, renault|zoe|2012, tesla|model3|2017, tesla|models|2012, toyota|camry|1991, zeekr|001|2021), so it no longer equals pure parser output for those; a re-ingest will regress them until the parser handles them. New rows: bmw|k1600gtl|2011, suzuki|intruder|1985. `model_spec_wiki` 1,177 → 1,179.

**K-M5 follow-up 3 (F700GS power).** `ParseOptions.model` (folded model key, passed by `scripts/src/wikispecs.ts`): a bike infobox whose `power` field lists several models (`75 hp @ 7,300 rpm (F700)<br/>…(F800)`) gives a lone engine the line whose paren tag starts the model key (`modelPowerKw`), else the first line as before. F700GS 63 → 56 kW; F800GS stays 63. A full cached re-ingest changed no other row vs the seed besides the 13 held at HEAD. Still open: R 1250 RT (German-only article, generations ingest reads en only), the 13 held wikispecs rows above.

**K-M5 follow-up 4 (13 held wikispecs rows).** Three parser rules in `wikiSpecs.ts`: (1) `infoboxVague` — an infobox whose engine lines are all ranges (`200–930 kW`, `1,0–1,6 л (33–78 кВт)`) or name no displacement/code loses to a longer body table (Zeekr 001, Tesla Model 3/S, Zoe, Opel Corsa); (2) `CC_RE` — one cc pattern (`cm³`, `cm3`, `см³`, `см3`), and a cc figure in the _power_ cell (`1595 cm³ 95 kW`, de/ru tables) beats a litre figure of the engine cell (fuel consumption `5,7 l` was stored as 5700 cc); thousands separators stripped first; (3) `powerKwOf` takes `135 + 10 кВт` (mild-hybrid boost) as 135. Of the 13 held rows: 4 fixed (Tesla ×2, Zoe, Zeekr), Corsa fixed, C-Class 2007/2014 now clean en data, and for A8, CB400SF, CX-7, 206, R1200GS, Camry the new output is equal or better than the HEAD seed (HEAD had 8000 cc W12, 3600 cc CB400, a list of unrelated R1200 engines, later-generation Camry engines). Full cached re-ingest vs HEAD seed: 16 changed rows (13 held + dacia|solenza|2003 45→46 kW, nissan|navara|2014 gains a cc-only line, porsche|panamera|2016 +2 rows with cc); the rest are cc precision gains (Hilux, Golf, Note, Actyon). Seed re-exported with all new rows except dacia|solenza|2003 and nissan|navara|2014, which stay at their HEAD values.

**K-M5 follow-up 5 (the two held wikispecs rows).** Cause: `mergeEditions` picked the engine edition by total entry count, so de's split fragments (`1,4 Liter` + `(55 kW)` = 2 entries for one engine) outscored uk's two whole engines (Solenza 2003). It now ranks editions by entries **with power** (`wikispecs-merge.ts`; test added). Full cached re-ingest vs the previous seed: 21 rows changed, power-bearing engine count never dropped; fragment lists became whole engines (Orlando, Cerato, Premacy, SX4, Hilux, Vectra, Lexus NX). Known trade-off: toyota|corolla|2012 now en, 5 engines with power but no displacement. Solenza 2003 → en 56/47 kW; navara 2014 keeps the new cc-only line (real data). Seed re-exported in full, so seed = parser output. Not done: de-only articles (R 1250 RT) — the generations ingest reads en only.

**K-M6 step 1 (measure, 2026-10-12; read-only, no code, no DB writes).** Registry 24,721,694 rows; generations 1,185; wikispecs 1,179 (unchanged). Brand/model folded with `makeKey`/`modelKey` (Cyrillic brands already fold, `БАЗ` → `baz`, `БОГДАН` → `bogdan`), kind `АВТОБУС` (434,468 rows, 3,443 keys) / `МОТОЦИКЛ` (713,435 rows, 6,624 keys).

_1a Bus coverage._ Only **8.2 %** of bus registrations sit on a key that has generations (32 keys); of the top 40 keys 29.6k / 212k. Gaps by registrations (gen = spec = 0 unless noted):

| Key                                                                                                              | Regs                                                                               | Note                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| baz 07914 / 07923 / 2215 / 07904 / 22154 / 07924 / 07919                                                         | 14.0k / 7.2k / 5.7k / 4.6k / 4.2k / 2.7k / 2.5k                                    | БАЗ А079 "Etalon" family (en/uk/ru article: Etalon)                                                              |
| bogdan 09202 / 091 / 09201 / 092 / 09212                                                                         | 12.7k / 7.2k / 7.2k / 3.2k / 2.6k                                                  | Bogdan A091/A092                                                                                                 |
| ruta 25 / 20 / 22 / 17                                                                                           | 9.8k / 9.2k / 3.5k / 2.4k                                                          | Ruta (Etalon-based, uk only)                                                                                     |
| mercedesbenz 312d / 313cdi / 311cdi / 412d / 310d / 308d / 609d / sprinter519cdi / 312d / 416cdi / 311cdi / 412d | 10.4k / 8.7k / 4.9k / 4.3k / 4.2k / 3.4k / 3.1k / 3.5k / 3.5k / 2.7k / 2.6k / 2.6k | Sprinter / T1 / T2 trims; `sprinter` already has 3 gens → a **model-key fold** (trim → `sprinter`), not new pins |
| volkswagen lt35d / lt35                                                                                          | 8.2k / 5.0k                                                                        | LT; article "Volkswagen LT"                                                                                      |
| paz 4234 / 32054 / 3205 (1 gen, 0 engines)                                                                       | 5.1k / 4.9k / 2.7k                                                                 | ПАЗ                                                                                                              |
| gaz 32213                                                                                                        | 4.6k                                                                               | GAZelle (article exists)                                                                                         |
| ataman a092h6                                                                                                    | 2.7k                                                                               | Ataman                                                                                                           |

Already covered: Sprinter (3 gens), Crafter (2), Transit (4). Largest single lever: the Mercedes trim fold (~50k regs) and Etalon/Bogdan/Ruta (~80k).

_1b Pin queries without an en article._ Default `ingest:generations --dry-run` (limit 300, cached): 236/300 models have generations (90.3 % of the targets' cars), 64 give `none`. Mostly name-shape, not de-only: car trims/variants (`skoda octavia a5/a7/tour`, `volkswagen golf variant`, `opel astra sports tourer`, `land range rover*`, `mercedes-benz sprinter 311 cdi`), Chinese/odd brands (chery, lifan, geely), trailers/trucks (schmitz, krone, kogel, daf xf, man tgx) and generics with no per-generation article (`peugeot partner/expert/boxer`, `fiat scudo`, `opel vivaro/movano`). Motorcycles: only **6.8 %** of 713k registrations are covered (generations: bmw 67, honda 45, suzuki 23, kawasaki 14, yamaha 8). Top uncovered bike keys are Chinese/Ukrainian-market brands with no Wikipedia article (musstang mt125-8 12.5k, lifan lf175-2e 10.7k, lifan lf150-2e 10.0k, bajaj boxer bm150x 8.6k, jawa 350 6.1k …) — not pinnable. R 1250 RT / K1600GTL are outside the top-300 target list, so a pin only works through `--only`; the de-article parse is step 2.

_1c Power quality (1,115 spec rows with engines, 9,158 engines)._

| Check                                     | Count                                       | Main offenders                                                                |
| ----------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------- |
| engines without `powerKw`                 | 1,349 (14.7 %)                              | —                                                                             |
| rows with >50 % engines w/o power         | 255                                         | toyota 54, nissan 32, ford 21, renault 17, lexus 15, mitsubishi 10, subaru 10 |
| `powerKwMax` outside 0.8–1.25 × `powerKw` | 165                                         | bmw 49, tesla 20, mercedes 13, vw 11, hyundai 9, renault 9                    |
| kW/cc outside 0.015–0.12                  | 149 (101 high, 39 low, rest bikes/boundary) | bmw 35, yamaha 14, kawasaki 13, honda 12, porsche 11, suzuki 11               |

Pattern: BMW PHEV rows take the electric-motor line (`kw=8/14/40/50` with `max=110–250`, e.g. 3series 2018 / 1series 2024 / 5series 2023) — the "kW" is the motor or a mis-split `(8 kW)` fragment while max is the combined output; Audi/BMW M/Tesla high ratios are real turbo/EV combined figures vs one engine's cc (kW/cc>0.12 is partly legitimate for performance trims). The Lada 2101 `44 kW`/`max 48` lead from the plan is in the same farMax class.

**K-M6 step 2 (de-only articles).** Cause was not the generation table parser but the year source: a de `Infobox Motorrad` keeps the span in `Produktion von` / `Produktion bis` (no `production` field), so `productionSpan` found no years and the `single` generation was dropped. `productionSpan` now falls back to that pair (missing `bis` = open; lone start on a Motorrad = still produced); 2 tests. Pinned `Bmw r 1250 rt` → `BMW R 1250 RT` (`lang=de`): generation 2018–2024, wikispecs 100 kW / 1254 cc, drive Kardanantrieb. Counts: generations 1,186, wikispecs 1,180; seeds re-exported. No other de-only bike with registrations outside the top-300 target list was found to be worth a pin (the uncovered bike tail is Chinese/Ukrainian-market brands with no article).

**K-M6 step 3 (bus & bike tail) — and a correction to step 1.** Step 1 counted coverage by exact folded key, which understated it: the lookup goes through `matchVdbModelAcrossMakes` (curated `MODEL_ALIASES`, prefix rules), and the БАЗ А079 / Bogdan / ПАЗ 3205 / VW LT / Mercedes Sprinter folds already exist. Measured through the matcher: **buses 57.8 %** of 434k registrations match a generation row (41.4 % with engines), **bikes 10.2 %** of 713k. Remaining bus misses are mostly articleless (Ruta 31.6k, Neoplan, Setra, MAN, Van Hool, ЛАЗ, МАЗ). Real gaps fixed: pins `Ataman a092` / `Ataman d093` (→ Ataman A092; catches `A-092H6`, `D-093S2` by prefix), `Baz 2215` (→ BAZ-2215; catches 22154), and bikes `KTM 390 Duke`, `KTM 200 Duke`, `Yamaha MT-03`, `YZF-R3`, `TMAX`, `Honda Forza 250` (→ NSS250), `CBF600` (2 gens), `CMX500 Rebel`, `BMW G310R`. Not pinned: `KTM 390 Adventure` (redirects to the 390 series, would claim 2013), `BMW F 900 R` (no article found), Ruta, ПАЗ 4234. Mercedes aliases widened: `308D CDI` style suffix (`d?cdi`) and the T2 range now includes `711 D`. Counts: generations 1,199, wikispecs 1,193.

**K-M6 step 4 (power quality).** `cellPower` (exported, tested): a power-cell line under a quarter of the strongest line is the hybrid's electric motor / 48 V booster ("195 kW … 8 kW (11 PS)") and is dropped, so BMW mild-hybrid rows no longer give `powerKw 8/14` with `powerKwMax 195`. Full cached `ingest:wikispecs` vs the previous seed: 20 rows changed (BMW 1/3/5-series, X1, X5, Lexus NX/RX, Peugeot 3008/5008, Suzuki Swift/SX4/Vitara, Kia Forte, Toyota C-HR, VW Jetta, Honda HR-V, Mercedes S-Class, Tesla Model S), the power-bearing engine count never dropped; every changed value moved from an auxiliary figure (8–15 kW motor, German-tax `DE: 66 kW`) to the engine/system figure. Tesla Model S still has some odd front-motor values (165 kW). Not changed: the Lada 2101 `44` vs `max 48` case (the article's own net/gross figures), kW/cc above 0.12 (real turbo/EV figures), the 255 mostly-null rows (source gaps).

**K-M7 step 1 (more pins, 2026-10-12).** Re-measured through `matchVdbModelAcrossMakes` (kinds `['any']`): buses 61.1 % → 61.7 %, bikes 10.0 % → 10.1 % of registrations with a brand and model (`current_registration`). Six pins added (`generations-titles.csv`): `bmw f 900r` → de `BMW F 900 R` (2020–now, 77 kW / 895 cc; the 35 kW line is the article's reduced version), `mercedes-benz 0303` → `Mercedes-Benz O303` (1974–1992, 213 kW V8 from the ru edition), `volvo b7 r` → `Volvo B7R` (1997–2019; catches B7RLE by prefix), `volvo b12` → `Volvo B12` (1991–2011), `volvo b12 b` → `Volvo B12B` (2001–2009), `yamaha yzf 600r` → `Yamaha Thundercat` (the redirect target IS the YZF600R, 1994–2007, 75 kW / 599 cc). The old `Bmw f 900 r` pin had no en article; it now carries `,de`. Wikispecs: B12 has no data (0 rows stored), B7R/B12B only length/width. Caveat: B7R `kerbKg 18000` was the infobox "weight" (a gross figure) — fixed by `GROSS_WEIGHT_KEYS` in `wikispecs-merge.ts` (deny-list of `make|model|yearFrom`, tested; B7R kerb is now null); `lengthMm 11500` is the midpoint of the article's 10.5–12.5 m range (kept). The other bus/truck rows with kerb ≥ 4.5 t (Ural-375, PAZ-3205, ZIL-130/131, Ataman A092, BAZ A079) are plausible kerb weights.
Not pinned (reason): Honda Steed / XR 150 / Yamaha Majesty 250 (no en/de article, it Majesty stub has no generations), Suzuki Address 125 (de article gives none), Honda PC 36 (redirects to CB600F 1998–2013, the whole Hornet run), Harley XL883N (Sportster 1957–now), KTM 390 Adventure (redirects to the 390 series), Mercedes Tourismo / O350 (the de article parses only its first generation, 1994–2006), MAN A21 (redirects to MAN Truck & Bus), ПАЗ 4234 (redirects to PAZ-3205, 1989–now). Counts: generations 1,205, wikispecs 1,198; both seeds re-exported.

**K-M7 step 2 (wikispecs quality leftovers, 2026-10-12).** Parser fixes in `packages/shared/src/wikiSpecs.ts` (tests in `wikiSpecs.tables.test.ts`), full `ingest:wikispecs` from the cache (1,198 rows, no row lost). (1) **Tesla Model S 165 kW:** a footnote row ("Elektromotor vorne leistet 165 kW") spans the whole table and `expandSpans` repeated it into every engine column; a first body cell with `colspan ≥ 5` that states a power is now dropped (group titles without a figure stay, they carry the fuel). The same row removal cleans the stray "ab 02/2020 mit 48 V … 8 kW" lines out of BMW 3/4/5/7/X1 `raw`. (2) **`cellPower` system total:** a line naming the total (`zusammen`, `Gesamt`, `combined`, `system power`, `суммарн…`, `сумарн…`, `разом`; the label may stand alone on the line before the figure) is the figure and the per-axle / engine-only lines are ignored — Model S Performance 205/585 → 585, plug-in hybrids (BMW 4/5 Series, Santa Fe, Sonata, Renegade, Superb, Passat, Tiguan, Duster, Accord, HR-V, A7, SX4) went from a min–max (`80/210`) to the system output. (3) **`Dauerleistung laut Zulassung`** (registration-limited rating, "DE: 66 kW") is no longer a power row; the Model S old-model table now reads 175 / 225 / 235 … from "Max. Leistung" (22 → 19 engines: identical columns merge). Model 3 (de) drops 4 rows whose only figure was that registration rating (100 / 110 / 120 / 153 kW; 7 → 3 engines) — fewer but no wrong figures. (4) **Toyota Corolla E160:** header `Displacement, engine code` held "1329 cc I4 (1NR-FE)" and was read as a bare code column; a header naming both displacement and engine code is now an `engine` column (5/5 engines got displacement; the engine code is not stored for such tables). (5) **K1600GT `2011–2011`** was already fixed (motorcycle infobox lone start = open end, `loneStart` in `productionSpan`; DB `year_to` empty) — stale entry. (6) **Lada 2101 DIN rule:** a column-per-engine table with several rated-power rows by standard (GOST 46/51, DIN 44/48, SAE 48/–) now keeps only the row labelled `DIN` (`dinOnly` in the column-per-engine branch of `wikiSpecs.ts`, test in `wikiSpecs.tables.test.ts`) — 2101 reads 44 kW (1.2 L) and 48 kW (1.3 L), no `powerKwMax`; Lada 2106 keeps its powers (only the extra raw text dropped). **Seeds re-exported** (`wikispecs.csv.gz` 1,198 rows, `model-generations.csv.gz` unchanged at 1,205): the diff vs the previous seed touched 23 rows, all from the step 2 fixes plus the Lada rule (Tesla Model S 22 → 19 engines, Model 3 7 → 3, plug-in hybrids now system output). **Null-power rows (308 of 1,198 with no engine power, 66 of them with no engines at all):** no rule added; sampled Toyota Avalon / HiAce, Honda Accord, Nissan Sentra, Ford Kuga — the figure is either prose only ("making {{convert|192|hp}}"), absent (en bullet list "1.6 L HR16DE I4"), or in a table of another generation (HiAce H300, Accord 10th gen). A prose rule would pick wrong ratings (Avalon quotes 280 hp and 268 hp for the same engine).

**K-M7 step 3, option B (more ru/uk/en pins, 2026-10-12).** Checked candidates in the en/ru/uk editions before pinning. Pinned (ru): `Maz 5551` → МАЗ-5551 (1985–2019), `Izh 2717` → Иж-2717 (1997–2005; also catches 27175), `Izh 2715` → Иж-2715 (1972–2001); all three reach the registry rows through `matchVdbModelAcrossMakes` (МАЗ 5551, ИЖ 27175 / 2717 / 2715; ≈ 6.4k cars). Rejected: Bajaj Boxer (redirects to CT 100, the BM 150 X is not the CT 100), Jawa 350 (en article has no infobox / years), МАЗ-5337 (`{{Годы автомобиля|1987|}}` open-ended template gives no generation row — a parser gap, ~1.5k cars), МАЗ-5334, Moskvich 412 (no result), Ruta (no article in any edition; `Рута (автобус)` redirects to the Chasiv Yar repair plant), Lifan (no en article), ЛАЗ (the registry volume is below the top lists; articles exist: en LAZ-695 / LAZ-699, uk ЛАЗ-695). Result: generations 1,208, wikispecs 1,201; remaining articleless tail needs option E (hand-curated seed) — separate decision. Izh 2717 engine rows are messy (the ru table puts "(74 л.с., 120 Нм)" in its own row).

**K-M7 step 4 (verify in the app, 2026-10-12).** Checked the API and DB for the newly covered buses, bikes and Izh cars (Ataman A092G9, БАЗ 2215, МАЗ 5551А2, KTM 390 Duke, Yamaha MT 03, BMW R 1250 RT, ИЖ 2717 / 2715): a model-year outside the pinned range correctly gets no generation chip (Ataman 2018 > 2015, БАЗ 2215 2011 > 2010, ИЖ 2717 2008 > 2005), in-range cars get the right chip and years. Bug found and fixed: BAZ-2215's wiki "weight" (3,980 kg) is the gross figure — added `baz|2215|2003` to `GROSS_WEIGHT_KEYS` (with a test), re-ingested that one model (`--only "baz 2215"`), wikispecs seed re-exported; counts unchanged (generations 1,208, wikispecs 1,201). The bikes have no wiki spec rows (generation chip only). Not changed: Ataman A092 kerb 5,000 kg vs ~5,840 kg in the registry (likely unladen vs registry own weight); messy Izh-2717 / Ataman engine rows. `pnpm test` (1166), `lint` (0 errors), `type-check` green.

**K-M7 open decision 1, МАЗ-5337 parser fix (2026-10-12).** Two gaps in `generations-parse.ts`: (1) `cleanWikitext` turned the ru card template `{{Годы автомобиля|1987|}}` into a bare `1987` (a one-year span); it now reads it as `1987–present` (open end) and `|1985|2019` as a range. (2) `infoboxField` ended a field only at a Latin `| name =` line, so a ru field ran on through the whole infobox and `productionSpan`'s model narrowing picked a later "MAZ-5337" mention (no years) → no row; the boundary now accepts any letter (`\p{L}`). Tests added to `generations-parse.test.ts`. Pinned `Maz 5337,МАЗ-5337,ru` (≈ 1.5k cars, also 53371 / 533702 by prefix); МАЗ-5551, Иж-2717, Иж-2715 re-ingested unchanged. Generations 1,209 (МАЗ-5337 1987–), wikispecs 1,202; both seeds re-exported.

**K-M7 step 5, phase 1 (curated seed plumbing, 2026-10-12).** Policy (agreed): sources = manufacturer pages (facts only, nothing copied) + our own registry data, no scraped third-party catalogues; one citation per row (URL + access date) shown as "source", never as Wikipedia; a row with fewer than 3 sourced figures is dropped; an unsourced figure stays empty. Built: migration `0065_model_spec_curated.sql` (`source_label` / `source_url` / `source_accessed` on `model_spec_wiki`; the language/title columns cannot hold URL + date); `scripts/src/wikispecs-curated.csv` + `wikispecs-curated-parse.ts` (validation, PS→kW, drop rules, tests); `pnpm ingest:wikispecs:curated` (`--dry-run` supported) upserts one `model_generations` row (`source='curated'`, `year_from` 1900, open end) + one spec row per model; `ingest:wikispecs` skips curated models so a refresh cannot wipe them; both seed exporters/importers carry the new columns. Contract: `wikiSourceSchema` gains `url` / `accessed` (`.nullable().optional()`), `CURATED_LANG` / `CURATED_YEAR_FROM` / `isCuratedSource` in `wikiSpecsApi.ts`. UI: `WikiSourceLine` shows "Source: Bajaj Auto · accessed 2026-10-12" linking the manufacturer page; `WikiSpecs` uses curated footnote / info strings (ua/ru/en, "not Wikipedia"), hides the span and "year N of M". Rows: Bajaj Boxer BM 150, BM 150 X, BM 125X (bajajauto.com regional pages; registry-name ↔ Bajaj-name mapping is an assumption). Counts: generations 1,212, wikispecs 1,205; old seed rows unchanged. Sourcing finding: Ruta, Musstang, Lifan, Loncin, Spark have no official spec pages (only ads / third-party databases, excluded by policy), so many of the ~30 targets will be dropped; Geon, Viper, Forte, Shineray still to try.

**K-M7 step 5, phase 2 (2026-10-12, closes step 5).** Sourcing sweep of the top registry bikes: Geon (Dakar GNS 300, Scrambler 250, X-Road 250), Viper (V150A, ZS150-J, V250L), Forte (FT125-K9A), Shineray (XY250GY-6C, XY200-4 Intruder; shineraymoto.com lists category pages only, no spec figures and no XY250GY-6C) have no official spec pages reachable (only dealer / marketplace / third-party databases, excluded by policy), so no rows; buses (Ruta, Neoplan, Setra, MAN, Van Hool, ЛАЗ) not pursued for the same reason. Added one row: Bajaj Boxer BM 100 ES (bajajauto.com/en-ng/bikes/boxer-100es-spoke; registry "BOXER BM 100ES" ↔ Bajaj "Boxer 100ES" is an assumption; fuel left empty because the page does not state it). Other Bajaj registry models skipped: Avenger / Dominar / Pulsar already have Wikipedia rows. Counts: generations 1,213, wikispecs 1,206 (+1 each); seed diff shows one added line per file, none removed. Browser check (СВ1206АВ Boxer BM 100ES, АЕ5032АС Boxer BM 150 X): "Source: Bajaj Auto · accessed 2026-10-12" linking the manufacturer page, footnote "manufacturer catalogue values … not Wikipedia data", no year-span / year-of-N line, generation chip hidden. Remaining articleless tail stays empty by policy.

## Own ALPR real-photo pass — findings and fixes (moved from PLAN.md, 2026-10-12)

**Real-photo pass (2026-09-30 / 10-01) — 88 own Ukrainian photos** (kept in a
gitignored `services/alpr/eval/images/`; `services/alpr/scripts/eval.mjs` runs them
through the container and writes `eval/results.json`, scoring recall once an
`eval/labels.csv` (`file,plate|plate`) exists — **no labels yet, so no recall
figure**). Findings and fixes:

- **EXIF orientation was ignored** (the biggest miss): phone portrait shots are
  stored sideways with an EXIF flag, so plates reached the detector rotated 90°.
  `app.py` now applies `ImageOps.exif_transpose`. Every previously-empty phone
  photo then read correctly. (The web flow hid this: the canvas downscale drops
  EXIF; a direct upload did not.)
- **Truncated reads.** The detector box is tight/cut on angled plates
  ("BC15"): `app.py` now OCRs a padded crop and retries with wider padding when
  the read isn't 8 chars. A box touching an _inner tile edge_ is a plate cut by
  a seam ("388CX" beat "BE8388CX" in the merge) — such boxes are skipped and
  full-length reads win the duplicate merge.
- **Candidate filter.** `isUaPlate` (`packages/shared/src/plate.ts`) keeps only
  complete plates in shapes verified against the registry (16.7M rows):
  `LLDDDDLL` ~91% — besides the 12 Cyrillic look-alike letters it uses Latin
  Y/Z/J/F/D/G/… (~6% of rows; all electric-car series, e.g. `ВС1554ZА`) — and
  the legacy `DDLLDDDD` ~8% (region digits first; registry dates from 2013, so
  re-registered old plates). Signs ("HOTEL"), foreign plates and partial reads
  no longer appear as boxes or in "Also found". `repairOcrPlate` is now
  shape-aware, repairing by slot (0/O, 1/I, 8/B, 2/Z, 5/S).
  Known cost: the legacy shape lets an occasional junk read through (`98II1166`
  on a small object) — require a higher score for it if it gets annoying.
  Not matched on purpose: 6 digits, 4 letters + 4 digits, diplomatic, …
- **Photo EXIF in the UI.** `lib/photo-meta.ts` reads capture date + GPS from
  the original file (`exifr`, before the downscale); `PhotoMetaInfo` shows them
  (GPS links to OpenStreetMap), warns when the photo is ≥1 year old (plate may
  now be on another car) and when it predates 2013 (registry data starts
  2013-01-02 — e.g. `АТ9998АХ` is read right but legitimately absent). None of
  the 88 photos carries GPS (stripped/disabled), so that line is untested on
  real data. Zoom dialog: 🏷 button / `B` hides the plate labels.
- **Two-row / stacked car plates — fixed 2026-10-01.** The registry has ~119k
  4-letter + 4-digit plates (`KA EO` over `3881`, stored `KAEO3881`); the
  whole-plate OCR reads them in an unstable order. `app.py` `_read_stacked`: a box
  with width/height < 2.4 is split into two overlapping rows, each OCR'd (each must
  read exactly 4 chars), joined top+bottom; otherwise the normal read.
  `LLLLDDDD` added to `PLATE_SHAPES`/`isUaPlate`/`repairOcrPlate`. Verified on
  `ua_kaeo3881.jpg`, `images.jpg`, the EV and Passat stacked plates.
  **Tried and rejected:** reordering LLDDDDLL→LLLLDDDD from box aspect alone —
  angled single-row plates also have aspect 1.3-2.4 and it scrambled ~25 correct reads.
- **Motorcycle (3-row) plates — partly fixed 2026-10-01.** Row-by-row OCR does not
  work (this OCR model returns nothing for a lone short row like `AI`), so
  they go through the whole-plate read, which keeps their order but misreads
  small soft plates (`ua_ai1920ja.jpg`: `AL1930JA`, truth `AI1920JA`). Fix in
  `_read_plate`: when no plain read reaches 0.97 (0.9 was too low: the web's q0.85 JPEG re-encode turned the plain read into `AL1930JA` at 0.94 and the retry never ran), retry on a tight crop upscaled 2x
  and sharpened → `AI1920JA` 0.98. Padding hurt that plate (wider crops read
  `AI1930JA`/`AU1533JA`). Cost: ~+13% latency (414→469 ms/photo avg). The
  sharpened retry also changed 8 other reads among the 88 photos; on the one checked
  by eye (`20241103_135726.jpg`) it was better (`BC3847EI`), but with no
  `labels.csv` there is still no recall number.
- **Legacy-shape junk — fixed 2026-10-01.** `recognize.mapper.ts` drops a
  digits-first (`DDLLDDDD`) read scoring < 0.7 (`LEGACY_MIN_SCORE`).

## Own ALPR: moped plates, constrained decoding, alternative reads (2026-10-26)

Three user photos failed: a three-row moped plate (`AB 1918 AB`, steeply tilted, read as junk), `AH 4018 AC` (read `AH4078AC`), and a car plate `BX 5213 BO` (read `BX5215BU`). Fixes, all in `services/alpr/app.py` unless noted:

- **Row-wise reader (`_read_rows`).** For near-square / tall boxes (width/height < 1.6) the general text OCR (RapidOCR, the VIN route's reader) reads each row on its own: crop scaled to a 400 px long side, the `UA` flag line dropped, rows sorted top to bottom, accepted only as `LLDDDDLL`. A box taller than wide also tries steep rotations (±30…85°). It runs **once per merged plate**, after the tiles are deduplicated. It replaces the plate OCR's read only when that read is weak (not 8 characters, or below 0.9) or the row read is more confident; the same text keeps the plate OCR's score.
- **Constrained decoding (`_plate_ocr`).** The OCR's per-slot probabilities are re-picked within the slot's class once the shape (`LLDDDDLL`, `LLLLDDDD`, `DDLLDDDD`) is known: letters from `ABCEHIKMOPTXYJFDGZ`, digits from digits. The letter set is measured, not assumed: a 2% sample of `registry.registrations` has Y 7.7k, J 6k, F 4.9k, D 2.3k, G 1.6k, Z 1.2k and L/U/N/R/Q/V/S under 100 each. A first version with only the 12 Cyrillic look-alikes turned `AA2762YA` into `AA2762XA`. Fixes `BX5215BU` -> `BX5215BO` (the model had `U` 0.88 vs `O` 0.12).
- **Alternative reads (`_alternatives`).** When variants disagree on one character (3/5 on a blurry plate), up to 2 other full-length reads that differ by exactly one character and score >= 0.55 are returned on the same box. They are clamped just below the primary's score, because the API sorts by score and opens the top one. The web groups equal boxes (`components/plate-groups.ts`): chips joined by a chain icon, numbered and colored per plate, matching the outline in the photo.
- **Latency regression found on the way.** The first row reader ran per tile and enlarged crops 3x with 9 rotations: one 800 px false detection cost ~8.5 s x 7 tiles, the worst eval photo took 98 s and the API's 10 s upstream timeout showed "photo search failed". After the fix: median 0.64 s, max 2.6 s, 60 s for all 88 photos (baseline ~50 s). **Always time the eval (`results.json` has `ms`) after touching the pipeline**, and never run an eval while using the app: the service handles one image at a time.

Eval (88 photos, no labels): top read unchanged on 87; the one change is a junk read the API repairs to the same plate. `BX5213BO` is not the primary for its photo (the OCR genuinely sees 3/5 as ambiguous at ~235 px); it is offered as the alternative.

## Own ALPR: web upload resize (2026-10-26)

`eval.mjs --shrink` re-encodes each photo like `shrinkImage` (sharp: orient, fit in `SHRINK_MAX` px, JPEG `SHRINK_Q` stepping down by 15 to <= 2.5 MB), writes `results.shrink.json` and lists reads that differ from `results.json` plus the count of confident (>= 0.9) original reads lost. Measured on 90 photos:

| max side, quality          | confident reads lost |
| -------------------------- | -------------------- |
| 3200, 85 (old web default) | 5                    |
| 3200, 95                   | 4                    |
| 4608, 85                   | 1                    |
| none, 85                   | 1                    |

The pixel cap, not the JPEG quality, costs the reads: 4000-4128 px phone photos lose `BC9779IX` (parking) and others. The single remaining loss is the wrong alternative `AI1930JA`. `MAX_DIMENSION` in `apps/web/src/lib/image.ts` is now 4608 (the 2.5 MB byte target and the API's 4 MB multipart limit are unchanged). sharp's encoder is not Chrome's, so confirm in the browser. Eval ground truth so far: `labels.csv` with `AB1918AB`, `AH4018AC`, `AI1920JA` = recall 3/3, 4 extra reads (`AH4078AC`, `3UK6`, `AI1930JA`, `AL1920JA`); total time 59 s, slowest photo 2.6 s.

## Own ALPR: alternatives noise (2026-10-26)

`_alternatives` in `services/alpr/app.py` took every one-character variant scoring >= 0.55, so a correct 0.987 read (`AH4018AC`) came with `AH4078AC` (0.943), and `AI1920JA` with `AI1930JA` / `AL1920JA`. Now, when the primary scores >= `ALT_CONFIDENT_SCORE` (0.97), an alternative more than `ALT_CONFIDENT_GAP` (0.03) behind it is dropped. A first version that dropped all alternatives behind a confident primary also removed `BT1372BK` (0.985 beside `BT1572BK` 0.986 on `20230221_105943.jpg`), a real near-tie, hence the gap. Eval (90 photos): 6 alternatives dropped, 0 added, no top read changed, recall 3/3 with extra reads 4 -> 1; total 59.4 s (was 59.2 s), slowest photo 2.9 s. Only 3 plates are labelled, so the 0.97/0.03 values are untuned; which of `BT1572BK` / `BT1372BK` is right is unknown.

## Own ALPR: registry check of alternatives (2026-10-26)

OCR cannot settle an ambiguous glyph (`BX5213BO` vs `BX5215BO`), the registry can. `LocalRecognizeService` now passes the mapped candidates through `RegistryRankService.rank` (`apps/api/src/recognize/registry-rank.service.ts`, pure logic in `registry-rank.ts`): only reads that share a box with another read are looked up (`selectDistinct plate … where plate in (…)` on `registry.registrations`); if a plate's best read is not registered and an alternative is, they swap scores inside the group, so the top candidate (the one the web opens) is the registered one. Both or neither registered: OCR order stays. A failing lookup logs a warning and keeps the OCR order. No schema change (a visible flag would need `schemas.ts`). Tests: `registry-rank.test.ts`; existing recognize tests pass a pass-through rank service. Not run against the real registry yet.

## Own ALPR: concurrency (2026-10-26)

`/recognize` and `/recognize/vin` were `async def` around CPU-bound inference, so one upload held the event loop and the rest queued: 3 simultaneous uploads of `20151209_132029.jpg` took 3.0 / 6.1 / 9.4 s (the API times out at 10 s). They are now plain `def` (FastAPI's threadpool; `_read_capped` reads `image.file` synchronously). Same test after: 6.5 / 5.7 / 6.5 s wall, identical reads, `/healthz` stays at ~10-30 ms. Sequential eval over 90 photos: every read and score identical, total 53.2 s (was 59.4 s), slowest 2.4 s. The gain is limited because the requests share one CPU and ONNX's own threads; multiple uvicorn workers were not tried (each would load the models again). Thread safety of the shared models is only evidenced by the identical reads under three parallel uploads.

## First VPS deploy (2026-10-27)

Contabo Cloud VPS 6 (EU, Ubuntu 24.04, no Contabo backup add-on), DNS on Cloudflare (Full strict, origin certificate, HTTP/3, DNSSEC turned off at
Squarespace before the nameserver change; Cloudflare was active within minutes), Resend domain verified through its Cloudflare auto-configure. Order that worked:
`bootstrap.sh` as root, GitHub Environment `production` (secrets + variables), `deploy-api` with `sync_only`, `deploy-alpr`, DB copy, `deploy-api`, `deploy-web`.
Verified from outside: `/healthz` `{"status":"ok","db":"up"}` in ~0.2 s, `/`, `/sitemap.xml`, `/robots.txt`, `/api/plate/*` all 200, `alt-svc: h3`.

**Problems found, all fixed in `docs/deploy.md`:**

- `deploy-alpr` before `deploy-api` fails: its deploy step needs `docker-compose.prod.yml`, which only `deploy-api` delivers. Order is `deploy-api` (`sync_only`) first. Both `carsua-*` packages must be Public before the VPS can pull.
- Merging to `main` starts the path-filtered deploys at once, and `deploy-api` without `sync_only` would migrate the empty DB before the restore. Merge with `[skip ci]` until the data is in.
- The `ci` job gates `deploy-api`: `prettier --check` failed on `docs/plan-done.md` and `pnpm audit --prod --audit-level=high` on `undici` 7.29.1 (via `scripts > cheerio`). Fixed with an `overrides` floor (`undici@>=7.18.0 <7.30.1: ^7.30.1`) in `pnpm-workspace.yaml`.
- Windows dump: `pg_dump … > file` in PowerShell re-encodes the binary. Dump inside the container (`-f`), then `docker cp`. In Git Bash the container path needs `//tmp/…` (else rewritten to a Windows path); `docker cp` produced `carsua.dumpcarsua.dump`.
- The documented `pg_restore -j 4 … < dump` cannot work (parallel restore does not read stdin) and the backups folder is not mounted in the container: copy the dump in with `docker compose cp`, run detached with `nohup`. `ALTER ROLE` is not needed (`pg_dump` carries no roles).
- A "finished" check built on `docker compose exec … || echo finished` printed "finished" while `COMPOSE_FILE` was unset in a new SSH session and the restore was still building indexes. Done = no `pg_restore` process **and** no active `REFRESH MATERIALIZED VIEW`.
- `deploy-api.sh` ran as `bash -s` from stdin; `docker compose run -T … migrate.js` consumed the rest of the script, so the step passed with no api container (Caddy: `lookup api-blue … server misbehaving`, public health check timed out). Fixed with `</dev/null` on the migrate run and the caddy reload.
- Link-preview cards rendered **without text** (`og.controller.ts` looked up the Noto Sans files once at boot; the api first started before `deploy-web` had put `fonts/` in `/web/current`, so the list stayed empty for the process lifetime, while logos are read per render and still showed). Cloudflare then cached the text-less PNG for 24 h (`cf-cache-status: HIT`). Fixed: fonts are resolved on the first render, a card without fonts is neither kept in the LRU nor given the 24 h `Cache-Control`, and `deploy-api` now purges the `/og/` prefix at Cloudflare after the health check (best-effort; prefix purge may need a paid plan, fallback `{"purge_everything":true}`). Verified: card 134,533 B -> 166,761 B, `cf-cache-status: MISS` after the purge. Telegram/X keep their own preview cache (`@WebpageBot`, X card validator).

**Measured:** dump 1.28 GB for 24.7M rows (tables 14.3 GB incl. indexes + 8.9 GB matview on disk; indexes and matviews are rebuilt on restore), upload 43 s, restore with `-j 4` about an hour, the last step (`REFRESH MATERIALIZED VIEW registry.current_registration`) alone over 42 min. VPS DB 21 GB vs 23 GB local. `registrations` 24721694, `current_registration` 16723888, `app.users` 2 on both sides; restore log had 0 errors; the migrator reported "up to date" on the restored DB.

**Follow-up the same day (R2 backups, SSH, Turnstile):**

- R2 backups: bucket `carsua-backups` + object-scoped Account API token. The first upload failed with 403 AccessDenied: rclone checks/creates the bucket before uploading and a bucket-scoped token may not. Fix `RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true`, written to `backup.env` by `deploy-api`. A `501 NotImplemented` on attempt 1 then success on attempt 2 is normal. Verified: nightly dump (8.6 MB) restored into a scratch `postgres:18.6` (create schemas `app` + `registry` first; 9 + 6 tables), full dump (1.28 GB, ~10 min to create) passes `pg_restore --list` (68 `TABLE DATA`). Restore runbook added to `docs/deploy.md` "Restore from R2" (path A tested on a populated DB 2026-10-28, see below; the nightly-over-full path B was not rehearsed).
- SSH: password login was still on. sshd keeps the first value it reads and the provider's `50-cloud-init.conf` loaded before `99-carsua.conf`. Renamed to `00-carsua.conf` (`bootstrap.sh` writes that name), reloaded; `ssh -o PubkeyAuthentication=no -o PreferredAuthentications=password` is now refused. `deploy` has no sudo, so the root edit went through the `docker` group (privileged container + `nsenter`).
- Turnstile widget created and `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` set.
- Nightly cron confirmed 2026-10-28: `/etc/cron.d/carsua-backup` (not the user crontab; installed by `bootstrap.sh`) ran at 03:30 server time (02:30 UTC), `nightly-20261028T023002Z.dump` is in R2 and the healthchecks.io `backup` check logged Started + OK. `backup.sh archive` runs clean but was a no-op until the first VPS ingest filled `/opt/carsua/archive`. Restore path A tested on a populated scratch container (restore, delete `app.users` + `app.sessions`, `--clean --if-exists` restore: no errors, 2 users / 5 sessions back). On the VPS, rclone has no config file: load `/opt/carsua/env/backup.env` (`set -a; . …; set +a`) before any manual `rclone` call. Opening the ping URL in a browser counts as a ping, so don't.

Cloudflare settings confirmed 2026-10-28 (Always Use HTTPS, Min TLS 1.2, HTTP/3, Browser Cache TTL, Bot Fight Mode, WAF rate-limit rule `api-lookup-limit` 30 req / 10 s per IP on `/api/plate*` + `/api/vin*`, tested: ~30 × 200 then 429); HSTS comes from Caddy, not Cloudflare.

Browser smoke test done 2026-10-28 (Google, Telegram, VIN, camera, Maps, Disqus). Secrets rotation and the per-job ingest healthchecks.io checks were skipped by choice. Contabo snapshot taken 2026-10-28 20:03 (auto-deletes 2026-11-27; a rollback also reverts the DB, so re-apply the newest nightly dump afterwards; not a backup). Telegram `@WebpageBot` refresh of `https://carsua.app` done: the card shows title, description and the OG image (X needs nothing, nothing was shared there). Gotcha: a typo in the URL sent to the bot (`carsua.ap`) refreshes the wrong domain and shows no card.

**Open (ordered list with the concrete steps: `docs/deploy.md` "Still open"):** account-deletion test with a throwaway account, enforce CSP (Report-Only, after ~1 week of clean reports), re-run `trivy image` after base-image bumps, Dependabot PRs, Lighthouse on the VPS (PLAN.md Phase 4), Redis throttler store; check on ~2026-11-10 that `nightly/` in R2 holds about 14 dumps (prune works).

## Own ALPR: letter set re-measured (2026-10-26)

`PLATE_LETTERS` in `services/alpr/app.py` was measured on a 2% sample. Re-measured over all 24.2M 8-character plates in `registry.registrations` (24.7M rows, read-only): the 12 Cyrillic look-alikes dominate (А 20.9M … Р 3.6M); Latin Y 389k, J 303k, F 240k, D 133k, G 80k, Z 62k; L 10.5k, U 5.6k, N 3.8k, S 2.1k, R 1.6k, V 1.5k, Q 0.5k (L is 0.04% of plates). Same 18-letter set, unchanged. Not done: sharing the set with TypeScript. `isUaPlate` accepts any Latin letter and `repairOcrPlate` maps `5`->`S`; the own ALPR constrains letter slots itself, so it never sends that case, and the ALPR build context (`services/alpr`) cannot import `packages/shared` without a copied file.

## infocar video crawl and YouTube fallback — run log and no-video model list (moved from PLAN.md, 2026-10-12)

**Step 2a — infocar video crawl: done 2026-10-04; models with no video → YouTube fallback (ingest built 2026-10-05; daily runs + lookup/UI open).** Full crawl:
153 brands, 3,739 videos (`registry.car_videos`, committed as `scripts/seed-data/infocar-videos.csv.gz`, loaded by
`ingest:ratings:csv`). `youtube_id` is the real YouTube id scraped from infocar's `/video/` pages (infocar embeds
YouTube), not an infocar-internal id; thumbnails are infocar-hosted. 83% have a model slug + generation id, but only 42%
of all videos have a generation present in the version catalog (the year filter needs it; 41% fall back to the title
year, 15% have neither). Measured `videoLookup` over the 400 most-registered (brand, model) pairs: 245 have ≥1 video
(74.1% of those registrations); on the top 60, 52 have one, only 41 once the car's year is applied. **No-video models,
by registrations (the to-do list for alternative sources):**

- Ukrainian/Soviet-built, largely outside infocar's coverage: Daewoo Lanos (~230k incl. ЗАЗ/ZAZ-Daewoo spellings), Sens,
  Nexia; ВАЗ 2101/2103/2105-2109/21043/21063/21093/21099/2121/21101/21104/211540/217030/21150/21213; ЗАЗ 110307/1102/
  110557; ГАЗ 3110/3302; Chevrolet Niva.
- Western passenger cars: VW Touran (63k), Ford Fusion (59k), Mitsubishi Lancer (86k), Fiat Doblo (77k), Renault Laguna
  (28k), Opel Omega (38k), Volvo V50, Chery Amulet (34k), Dodge Journey, Hyundai Getz (30k) / ix35, Nissan Note /
  Primera / Tiida, Ford C-Max, Opel Meriva / Movano, Peugeot 307 / 207 / Expert, Fiat Scudo / Ducato, Mercedes Vito,
  Chevrolet Nubira, VW Bora / LT 35, Audi 100 / 80, Mazda CX-7 / 626 / 5, Mitsubishi Colt.
- Commercial/odd registry entries (MAN TGX, DAF XF, Krone SD, ПГ/ПА trailers, Honda Dio, Geely MR-7151A, Musstang):
  skip — not worth video matching.
- Also: old-year gaps (model has videos but none for a 2007–2008 car): Toyota Camry, Hyundai Tucson / Santa Fe /
  Accent, Mazda 3, Nissan Qashqai, Mitsubishi Outlander, VW Caddy, Opel Zafira. Intended (no wrong-generation videos).
- Re-derive/extend the list with the registry query + `videoLookup` (top N pairs, 0 results) — the 400-pair run is
  what the numbers above come from; the registry spells many models twice ("LANOS LANOS"), collapse them first.

**YouTube fallback — trial done 2026-10-04; full build + crawl is the next session's job.** Search YouTube for gap
models only, as an **offline batch** that stores results next to `car_videos` (new `source` column or a sibling table;
links + facts only, same lookup path) — never live per request. Per (brand, model, generation), not per year.

**Build status (2026-10-05): ingest built (steps 3, 4, 6-tooling, 7); real run: ≥5,000 tier done, ≥1,000 tier done (day 7, see below); lookup integration done 2026-10-07 (`ReviewsService.lookup` falls back to `youtube_videos` through `videoLookup` when infocar has no video for the model; the Videos section needed no UI change, only the source footnote); the response video now carries `source` (infocar|youtube) + `lang`, the Videos section shows a "found by a YouTube search" note for fallback videos and lists the UI language first (`preferLanguage`, client-side — the API still caps at 6 newest, language-blind).**
**Run log:** `pnpm ingest:youtube-videos -- --min-cars 5000`, once per Pacific day (after ~10:00 Kyiv). Day 1 (2026-10-05): 67
models, 443 videos, 9,090 units, 0 errors; obscure ВАЗ trim codes fell through to 3 queries (303 units each), so fewer than the
~89 models/day estimate. Afterwards ВАЗ trim codes were folded into the base model (`baseModel`: 21063 → 2106, 210994 → 21099,
217030 → 2170; day-1 rows re-keyed, their run rows dropped), so the ≥5,000 tier is now 131 models with ~85 left (≈ 1 more
day). Day 2 (2026-10-06): 65 models with videos, 4 none (ЗАЗ 1102xx/1103xx), 0 errors, 459 videos, 8,988 units; daily budget
reached with 16 models left in the tier. Day 3 (2026-10-07): **≥5,000 tier finished** — 16 models with videos, 0 none, 0 errors, 112 videos,
2,222 units; the remaining budget went to `--min-cars 1000`: 44 models with videos, 5 none (ЗАЗ TF698K, Mercedes 200, Fiat NUOVO DOBLO,
Daewoo T13110, ЗАЗ 110307-40), 0 errors, 308 videos, 6,764 units (8,986 total); 194 of 243 models left in that tier (≈ 2 more days;
next in line: Mercedes-Benz ML 320 down to 3,033 cars). Day 4 (2026-10-08): `--min-cars 1000`: 50 models with videos, 5 none (Daewoo FSO LANOS TF69Y, ЗАЗ TF69YO, ЗАЗ 110377-40, …), 0 errors, 302 videos, 8,984 units; daily budget reached, 151 of 206 models left in that tier (≈ 1.5 more days; next in line: ≤ 2,254 cars). CSV re-exported (1,574 videos). Day 5 (2026-10-09, run after the 10:00 Kyiv reset; a first attempt at 09:10 found the quota still spent and did nothing): `--min-cars 1000`: 39 models with videos, 8 none (АЗЛК 2141201, заз-Daewoo T13010, Chrysler GR.VOYAGER, …), 0 errors, 221 videos, 9,080 units; daily budget reached, 104 of 151 models left in that tier (≈ 2–3 more days; next in line: ≤ 1,662 cars). CSV re-exported (1,792 videos). Day 6 (2026-10-10, run at 11:06 Kyiv): `--min-cars 1000`: 54 models searched (48 with videos, 6 none — БОГДАН 211120, Audi 80 1.8 S, ЗАЗ 110270, Mercedes-Benz 208 D, …), 0 errors, 279 videos, 8,986 units; daily budget reached, 50 of 104 models left in that tier (≈ 1 more day at ~54 models/day; next in line: ≤ 1,267 cars). CSV re-exported (2,063 videos). Day 7 (2026-10-11, run at 10:44 Kyiv): `--min-cars 1000`: 49 models searched (43 with videos, 6 none — Geely FE-2, Geely JL7152, ЗАЗ 110377, ЗАЗ 110216, Mitsubishi GALANT 2.0 I, ЗАЗ 110380-40), 1 error (Dacia SUPER NOVA: a `videos.list` item had no `contentDetails.duration`, probably a live/upcoming video; fixed by making it optional, a missing duration now counts as 0 and the item is filtered as "short"), 258 videos, 8,379 units. Re-run the same day: Dacia SUPER NOVA 3 videos, 303 units (8,682 total). **≥1,000 tier finished**; CSV re-exported (2,320 videos). **First partial CSV seed committed 2026-10-06** (`a0b278a`: 881 rows over 110 models in the DB and the CSV; the per-day
sums above are 902 — the difference was not investigated). **Next:** nothing required — the YouTube fallback is complete and committed; generation/year matching is parked (Remaining item 2) and `--min-cars 500` stays deferred (newer models have fewer videos, 101-303 units per model, ≈ 9+ days). Commit `scripts/seed-data/youtube-videos.csv.gz`.
Migration `0031_youtube_videos.sql` (`registry.youtube_videos` + `youtube_model_runs` resume/quota ledger),
`scripts/src/youtube-videos.ts` (+ `youtube-videos-filter.ts`, tested), CSV export/import wired into `ingest:ratings:csv`.
The target list is derived (`--list`): 5,142 passenger-car gap models; tiers by registered cars at ~101 units/model, ~89
models/day: ≥10,000 cars = 99 models ≈ 1.1 d · ≥5,000 = 164 ≈ 1.8 d · ≥2,000 = 299 ≈ 3.4 d · ≥1,000 = 435 ≈ 4.9 d ·
≥100 = 1,334 ≈ 15 d. So "1.5-2 days" buys the ≥5,000 tier (3.17M of the 4.15M gap cars); run `--min-cars 5000` first.
Known gaps: the same model under two brand spellings is searched twice (Daewoo/ЗАЗ LANOS); Cyrillic aliases exist only for
the curated table in `youtube-videos-filter.ts` (others need the Latin model name in the title); no generation matching yet.
Dry-run on 2 models (Lanos, Lancer): 8 kept each, 101 units each.

## Stage K-M leftovers log (moved from PLAN.md, 2026-10-12)

- ✅ Stage K leftover: generation chip + specs for ~35 motorcycle / bus models (2026-10-12; bikes 7.7 %, buses 56.9 % of registrations; `docs/plan-done.md` "Stage K leftover — motorcycles and buses").
- ✅ Stage K Step 5 (2026-10-12, partly): `Infobox UK Bus` parsed (MAN Lion's Coach), Dominar pinned, bike + bus cards browser-checked. Open: SV650 transposed table, per-language title pins (Neoplan/Setra de, Jawa ru) — `DATASETS_PLAN.md` "Step 5 done".
- ✅ Stage K Step 6c (2026-10-12): transposed model-year spec tables parsed (Suzuki SV650 1999/2003/2017 now store engines); `docs/plan-done.md` "Step 6c".
- ✅ Stage K Step 6a (2026-10-12): per-language title pins — optional `lang` column in `generations-titles.csv`, `de:` prefix in `wiki_title`, `editionTargets` (primary edition); no Neoplan/Setra row gained data (de articles are prose-only or missing). Open: 6b Jawa 350 (ru `Ява-350`), 6c SV650 table (`docs/plan-done.md` "Stage K leftover, Step 6a").
- ✅ Stage K-M4 (2026-10-12): 17 Kawasaki / BMW bike pins ingested (generations 1,155 → 1,172, wikispecs 1,147 → 1,165; seeds re-exported, additions only). Open: Versys 1000 stores the wrong engines, K1600GT 2011–2011, 13 unpinned registry spellings, 98 drifted wikispecs rows not taken — `docs/plan-done.md` "Stage K-M4".
- ✅ **Stage K-M6 — motorcycle & bus tail (done 2026-10-12; write-ups in `docs/plan-done.md` "K-M6 step 1–4"; step 1 coverage figures were exact-key only, re-measured through the matcher in step 3).** Original plan kept below for reference. DB scope: only `registry.model_generations` + `registry.model_spec_wiki` (re-ingestable; `SELECT count(*)` guard first; never `registrations` / `ingested_resources`). Counts before: generations 1,185, wikispecs 1,179. Each step ends with `pnpm format`, a write-up in `docs/plan-done.md`, a one-line ✅ here, a `DATASETS_PLAN.md` line and a suggested commit message.
  1. **Measure (read-only, no code).** (a) Bus coverage: top ~40 bus brand/models by count in `registry.registrations` (vehicle kind = bus) vs rows in `model_generations` / `model_spec_wiki`; list gaps by registrations. (b) Models whose pin query finds no `en` article (candidates for step 2). (c) Power-quality scan: wikispecs rows whose engines have `powerKwMax` far from `powerKw`, kW/cc outside plausible bounds, or `powerKw` null for >50 % of entries. Output: three short tables in `docs/plan-done.md`; the bus gaps and de-only list decide the scope of steps 2–3.
  2. **de-only articles (R 1250 RT).** `generations.ts` already carries `Series.lang` (Stage K Step 6a), so the `lang=de` pin returning 0 generations is most likely the generation parser finding no rows in a de article (de `Infobox Motorrad` / table layout), not an en-only ingest. Debug with the cached page: parse it in a scratch script, find why no generation is emitted, fix in `generations-parse.ts` (+ test), then pin R 1250 RT and every other de-only model from step 1b. Ask before widening beyond bikes/buses.
  3. **Bus gaps.** Pin the biggest uncovered bus models from step 1a in `scripts/src/generations-titles.csv` (per-language `lang` where needed); `ingest:generations --only "<query>"` then `ingest:wikispecs --only "<makekey modelkey>"`; review drift against the seed (diff by `make_key|model_key|year_from`), re-export both seeds. Buses without a Wikipedia article stay unpinned (note them, no invented data).
  4. **Quality sweep.** From step 1c: fix the parser rules that explain most implausible rows (e.g. Lada 2101 `44 kW` with `powerKwMax 48` from a "46 kW at 5600" line; Corolla 2012 now without displacement), or add bounds in `parseEngine`; full cached `ingest:wikispecs`, row-by-row diff vs the seed, ask before overwriting rows whose output got worse.
  5. **Close-out.** Docs, `features-reference.md` if a convention changed, counts, commit message.
- ✅ **Stage K-M7 — K-M6 tail (done 2026-10-12; steps 1–5 below, step 3 resolved as option B + step 5 curated rows).** Start a session with "Stage K-M7 step N". Same DB scope as K-M6 (only `registry.model_generations` + `registry.model_spec_wiki`; `SELECT count(*)` guard first; never `registrations` / `ingested_resources`). Counts before: generations 1,199, wikispecs 1,193. Measure coverage **through the matcher** (`matchVdbModelAcrossMakes` over `model_generations` keys), never by exact key. Each step ends with `pnpm format`, a write-up in `docs/plan-done.md`, a one-line ✅ here, a `DATASETS_PLAN.md` line and a suggested commit message.
  1. **More pins (cheap).** Registry bikes/buses still unmatched but with a likely en/de article: Honda XR 150 / Steed / PC 36 / CBF 600 SA, Yamaha Majesty 250 / RJ 07 / YZF 600R, Suzuki Address 125, Harley-Davidson XL 883N, BMW F 900 R (no article found in K-M6 — try de/it), KTM 390 Adventure (own generation row: article is the 390 series, would claim 2013), Mercedes O303 / O350 / Tourismo, Volvo B7 / B12, MAN A21, ПАЗ 4234. Check each article's production field and redirect target before pinning (a redirect to a wider series = wrong years); `ingest:generations --only` then `ingest:wikispecs --only "<makekey modelkey>"`, review drift, re-export both seeds.
  2. **Quality leftovers.** Tesla Model S front-motor values (165 kW); toyota|corolla|2012 engines with power but no displacement; K1600GT `2011–2011` (lone year); Lada 2101 `44` vs `powerKwMax 48` (article's net/gross — decide keep or take the first); the 255 rows mostly null on power (source gaps: Toyota 54, Nissan 32, Ford 21, Renault 17, Lexus 15 — try another edition or a body-table rule where the article has the figure).
  3. **Articleless tail (decision, no code unless approved).** Ruta (31.6k buses), Chinese/Ukrainian-market bikes (Musstang, Lifan, Bajaj, Jawa, Spark, Viper, Geon, Forte, Shineray, Loncin …; ~90 % of the bikes still unmatched), Neoplan / Setra / MAN / Van Hool / ЛАЗ / МАЗ. Wikipedia has nothing; a different source (RDW/NHTSA bike data, manufacturer pages) needs its own licence/ToS review. Write the options and ask before building.
  4. **Verify in the app.** `pnpm dev`, open a plate/VIN page of a newly covered bus (Ataman A092, BAZ 2215) and bike (KTM 390 Duke, Yamaha MT-03, R 1250 RT): chip and Generation specs render, no wrong year; run full `pnpm test`.
  5. **Close-out.** Docs, counts, commit message.
- ✅ Stage K-M7 step 1 (2026-10-12): 6 pins (F 900 R de, O303, Volvo B7R / B12 / B12B, YZF600R); buses 61.7 %, bikes 10.1 %; generations 1,205 / wikispecs 1,198; B7R gross weight dropped via `GROSS_WEIGHT_KEYS` (`docs/plan-done.md` "K-M7 step 1").
- ✅ Stage K-M7 step 2 (2026-10-12): wikispecs parser fixes — full-width footnote rows dropped (Tesla 165 kW), system-total power for multi-motor / plug-in cells, `Dauerleistung laut Zulassung` ignored, `Displacement, engine code` column; Lada 2101 takes the DIN net rating (44/48 kW, no max); both seeds re-exported (`docs/plan-done.md` "K-M7 step 2").
- ✅ Stage K-M7 step 3 (2026-10-12): option B only — 3 ru pins (МАЗ-5551, Иж-2717, Иж-2715; ≈ 6.4k cars), the rest of the articleless tail has no usable Wikipedia article; generations 1,208 / wikispecs 1,201 (`docs/plan-done.md` "K-M7 step 3"). Next: step 4.
- ✅ Stage K-M7 step 4 (2026-10-12): verified in the app/API; BAZ-2215 gross weight (3,980 kg) no longer shown as kerb weight (`GROSS_WEIGHT_KEYS`), seed re-exported; tests/lint/type-check green (`docs/plan-done.md` "K-M7 step 4"). Next: step 5 (close-out).
- ✅ K-M7 open decision 1 (2026-10-12): МАЗ-5337 parser fix — `{{Годы автомобиля|1987|}}` reads as open-ended, ru field boundary accepts Cyrillic names, pin `Maz 5337`; generations 1,209 / wikispecs 1,202 (`docs/plan-done.md` "K-M7 open decision 1").
- ✅ **K-M7 step 5 (done; planned, option E — ~3–5 h; start only after the policy is agreed):** hand-curated seed for the articleless tail (~30 rows: Ruta 20/25/22, Musstang MT125, Spark SP125, Lifan LF150/LF175, Viper, Geon …; est. +5–8 pts bikes, ~+7 pts buses). A new manually sourced data source, so: (a) **policy (agreed 2026-10-12):** sources = manufacturer pages (facts only, nothing copied verbatim) + our own registry data, no scraped third-party catalogues; one citation per row (URL + access date) shown as "source" in the UI, never as Wikipedia data; a row with fewer than 3 sourced figures is dropped; (b) **plumbing** (~1–1.5 h): committed curated CSV, a `source` marker so the rows are not shown as Wikipedia data, loader + exporter, migration only if existing columns do not fit; (c) **UI attribution** (~45–60 min): citation + "not Wikipedia" label, tests; (d) **sourcing** (~1.5–2.5 h): ~30 rows, can be split — plumbing + 3–5 well-sourced rows first (~2 h), the rest in batches; (e) docs, `pnpm format`, full test/lint/type-check, seed re-export (~30 min). Then close-out. Options C (RDW/NHTSA bike data: no Chinese brands, new ingest, licence review) and D (manufacturer pages / scraped catalogues: licence/ToS risk) were not recommended.
- ✅ K-M7 step 5, phase 1 (2026-10-12): curated-seed plumbing (migration 0065, `wikispecs-curated.csv`, `ingest:wikispecs:curated`, "source" attribution in the UI) + 3 Bajaj Boxer rows; generations 1,212 / wikispecs 1,205 (`docs/plan-done.md` "K-M7 step 5, phase 1"). ✅ Phase 2 (2026-10-12): sweep found official pages only for Bajaj Boxer BM 100 ES (+1 row; Geon/Viper/Forte/Shineray/Ruta/Musstang/Lifan/Loncin/Spark/buses have none); browser-verified; generations 1,213 / wikispecs 1,206. **Step 5 closed** (`docs/plan-done.md` "K-M7 step 5, phase 2").
- ✅ Stage K-M6 steps 3–4 (2026-10-12): coverage re-measured through the matcher (buses 57.8 %, bikes 10.2 %); 13 bus/bike pins, Mercedes alias widened, hybrid motor line dropped in `cellPower`; generations 1,199 / wikispecs 1,193 (`docs/plan-done.md` "K-M6 step 3" / "step 4").
- ✅ Stage K-M6 step 2 (2026-10-12): `productionSpan` reads de `Produktion von/bis`; R 1250 RT pinned (de), generations 1,186 / wikispecs 1,180 (`docs/plan-done.md` "K-M6 step 2").
- ✅ Stage K-M6 step 1 (2026-10-12, measure only): bus coverage 8.2 %, bike coverage 6.8 %, 64/300 default targets without generations, 165 power-max outliers (mostly BMW PHEV) (`docs/plan-done.md` "K-M6 step 1").
- ✅ Stage K-M5 follow-up 5 (2026-10-12): engine edition ranked by entries with power; the two held rows resolved, seed = parser output (`docs/plan-done.md`).
- ✅ Stage K-M5 (2026-10-12): Versys 1000 engines fixed (German `Infobox Motorrad` + competitor-table guard), F700GS/F800GS years, cc beats litres, 11 more bike pins (generations 1,184, wikispecs 1,177). Follow-up: a lone start year in an `Infobox motorcycle` is open-ended (K1600GT/GTL, NC750XD 2012–now; cars keep one-year spans), generations 1,185. Open: R 1250 RT unpinned. Follow-up 4: the 13 held wikispecs rows are fixed in the parser (seed re-exported; solenza 2003 and navara 2014 kept at HEAD) — `docs/plan-done.md` "Stage K-M5".

## Sitemap, bot protection and legal notes ✅ BUILT (2026-10-12)

- **Sitemap/robots:** `SeoController` serves `/sitemap.xml` (all `STATIC_PAGES` except `/history`, `/favorites`) and a generated
  `/robots.txt` (`Disallow: /api/`, `/og/`, `Sitemap:` line) from `PUBLIC_SITE_URL`. `/fuel`, `/safety`, `/features` gained
  `STATIC_PAGES` entries (they were `noindex` before). The static `apps/web/public/robots.txt` is now shadowed in production and can be deleted.
- **Rate limiting:** global per-IP throttler on `/api/*` only (30/1 s, 150/60 s, 1500/1 h — looser than the PLAN's 10/1 s because a page
  load fires a burst of lazy-section queries and mobile carriers share IPs); `/api/plate/*` 100/60 s, `/api/vin/*` 30/60 s;
  `/api/auth/me` skipped. Static assets, `/og`, `/healthz` and the SPA catch-all are not counted (`skipIf`). Tests: `throttle.test.ts`.
- **Hardening:** `TRUST_PROXY` env → Fastify `trustProxy`; `requestTimeout` 60 s; `nosniff` / `referrer-policy` / `x-frame-options`
  `onSend` hook. CSP and HSTS deliberately left to the proxy (embed allowlist) — see PLAN.md "Deploy-time security checklist".
- **Not done:** per-user tracker, Redis throttler store, Turnstile, Cloudflare — deploy-time items.
- **Legal research** (cookies/consent, "All rights reserved" vs MIT, ads/paid-content risks per data source) saved in
  `docs/legal-and-monetization.md`. Key finding: PostHog defaults to cookie + localStorage persistence — decide before enabling telemetry in prod.

## Wiki photo aliases for trucks + legacy VIN chip ✅ BUILT (2026-10-13)

- **Trigger:** ВХ0449ІС (ГАЗ 5203, 1969) and ВС8907ТР (MAN TGS 28.320) had no hero photo although Wikipedia has the articles
  (ГАЗ-52, MAN TGS). Cause: the registry stores factory indexes / weight codes that Commons and Wikipedia do not know, and the
  default pre-warm skips non-passenger kinds.
- **Aliases** (`packages/shared/src/wikiAliases.ts`, tests in `wikiAliases.test.ts`): ГАЗ 51/52/53/66/69/21/24/3307/3110, the 3302
  family (33021, 330202, 3302-14 …) → Gazelle; ЗИЛ 130/131/157/4331/4334 (4333xx → 4331); ПАЗ 3203–3206 → 3205, 672; УАЗ 3741/3303/452д
  → 452; MAN TGX/TGS/TGA/TGL/TGM → family article, `l 2000` / 6–10 t codes → L2000, `f 2000` / 19–35 t codes → F2000; Mercedes
  `4xx/6xx/8xx d|cdi` → Vario, `310` / `312d-п18` → T1. Lead query is Cyrillic for Soviet models (the uk edition holds the article; the
  en edition often returns the plant instead and is rejected by the title guard). Not aliased: ЗИЛ-164 / 5301 (no article), KrAZ 250 /
  65101 (search returns the generic KrAZ article, rejected by the guard — needs a different query). MAN numeric codes 8.xxx → L2000 and
  19/26/… → F2000 are an inference from weight classes, not verified; 14.xxx / 18.xxx left unmapped.
- **Re-scrape** (`pnpm ingest:wiki-images --aliased --all-kinds --min-cars 1 --brand X --rps 1`, one brand at a time; stale
  `not_found` rows were deleted first, unnecessary — `--aliased` retries non-`ok` rows itself): ГАЗ 198 photos / 201 none, ЗИЛ 208 / 159,
  ПАЗ 53 / 5, УАЗ 48 / 48, Mercedes-Benz 226 / 533 (whole brand is scanned), MAN 927 / 326. `--retry-failed` needs `--all-kinds` for trucks.
  Seed CSV re-exported: 124,316 rows after the first batch, 131,243 after MAN (2,567 KB).
- **Legacy VIN chip:** a registry `vin` that is not a 17-char ISO 3779 VIN (pre-1981 / Soviet chassis numbers like `382590`) is shown
  as plain text with an "old-style number" chip and tooltip (`result.vinLegacy*`, ua/ru/en) in `ResultCard.tsx`; it is not a link, and
  the VIN decode section, NHTSA request and VIN registry history query are skipped for it. Not checked: Copy-all-info / report export
  still pass the short value as `vin`; whether `/api/vin/…` rejects non-17-char input.
- **Workflow rule:** after any change to `registry.wiki_image`, re-run `pnpm export:wiki-images:csv` (added to `CLAUDE.md`).

## Email sign-in, /profile, sudo mode ✅ BUILT (2026-10-13)

Decisions: passwordless (6-digit code + magic link in one mail, 15 min, single use) instead of passwords; Resend as the default provider
behind a provider-agnostic `MailService` (`log` / `smtp` / `resend`; Mailpit in `infra/docker-compose.yml` for local mail); React Email templates
in code (ua/ru/en); no backup email — Google, Telegram and email are each other's recovery paths.

- **DB** (migration 0067): `app.email_challenges`, `app.known_devices`; `app.sessions` gains `id`, `auth_at`, `last_seen_at`, `method`, `device_hash`;
  `app.users` gains `lang`, `deletion_scheduled_at`.
- **API**: `OriginGuard` (CSRF), `EmailChallengeService`, `TurnstileService`, `MailModule` (+ dev preview controller), `AccountSecurityService/Controller`
  (methods, sessions list/revoke, re-auth by email/Google/Telegram, set email, link/unlink, sudo-protected delete), `AccountPurgeService`.
  Production env assertions (`AUTH_SECRET`, real `PUBLIC_SITE_URL`, a real mail transport).
- **Web**: `EmailSignInForm` in the login popover, `/auth/email` link page, `/profile` (identity, sign-in methods, devices, danger zone) with
  `ReauthGate`; account deletion moved out of the dropdown.
- **Verified**: unit tests (crypto, device parsing, origin guard, every template × language, safeNextPath); live API run of sign-in, wrong/replayed
  code, cross-site 403, set-email, `REAUTH_REQUIRED`, re-auth, new-device mail, revoke-others, delete → restore by sign-in, purge after the grace
  period; browser run of sign-in, re-auth dialog + automatic retry, email change.
- **Deferred**: `notifyNewSignIn` opt-out setting, bounce/complaint webhook handling, passkeys/TOTP, a Redis-backed throttle (DB counts suffice for now).

## Stock news, mobile sidebar, info popups, tunnel, /install ✅ BUILT (2026-10-13)

Smaller items shipped the same day as email sign-in and the truck aliases (above).

- **Yahoo Finance news widget** (`55a1fcb`): `GET /api/stocks/news?brand=` (`apps/api/src/stocks/`) merges Yahoo's search endpoint (images,
  publishers) with the per-ticker RSS feed, matched by ticker (share-class aware, so `GOOG`/`GOOGL` do not mix), deduped, cached 15 min;
  `stockNewsResponseSchema` (optional `publisher` / `imageUrl`) and `yahooFinanceNewsUrl` in `@carplates/shared`. Web: `StockNewsWidget` under
  the mechanics Q&A in the right column (3 → 10 headlines, "Show more ↓/↑", "More ↗" to Yahoo) with a shared `StockNewsCard`; a
  "💹 <Company> news" group in the Social section, counted in its total. Same unofficial-Yahoo caveat as the share-price widget (PLAN.md).
  The new-cars widget "in stock" link now uses ↗ (external).
- **Pixabay photos removed from saved/copied reports** (`export-report.ts`, `export.photoN` key dropped); the on-page "What it might look like" section stays.
- **Mobile sidebar** (`ffceeff`, `e9f9f09`, `b51c3c6`): below `md` the Layers and Profile buttons move from the header into the drawer (`inSidebar`
  prop; popovers span the drawer width); drawer is `w-72` capped at 85vw; sign-in form inputs are `w-64 max-w-full`; `LoginButton` takes `onNavigate`
  so the drawer closes after a profile-menu item. "Full report" removed from "Under consideration" features.
- **`FieldInfoButton` popup** (`d6a3216`): the panel is portalled to `body` with fixed, viewport-clamped coordinates (it used to overflow the left
  edge on phones), width/height capped to the viewport, opens upward when there is more room, closes on outside scroll/resize but not on scroll inside it.
  `RdwRecalls`, `MotFaults` and `OpenEv` always render the header "?" (even before data or without a match) with the "what is this" text (`fb659d9`).
- **Test-drive racer** (`565fff6`): responsive controls and fullscreen layout on phones.
- **Account nav** (`a55630f`): `AccountNav` (profile / settings / features / admin) on the four account routes; admin "Dashboards" tab linking to Resend and Cloudflare/Turnstile.
- **`/install` page** (`61b6bc5`): PWA guide + install button, sidebar link, footer quick link, `STATIC_PAGES` entry (conventions in `docs/features-reference.md`).
- **`pnpm tunnel`** (`de87fde`, `scripts/src/tunnel.ts`): db up/migrate → build → `cloudflared` quick (or named) tunnel → API with `PUBLIC_SITE_URL` = tunnel URL →
  smoke checks → prints the manual steps (Google origin, Telegram `/setdomain`, Turnstile). Needed because Telegram login requires https. README "Testing through a Cloudflare tunnel".
- **Telegram login** (`e2d6a2b`) and **sign-in guide** (`58efa3f`, `docs/logins.md`); **security audit + pre-deploy checklist** (`2c9efea`, `docs/security-checklist.md`).
- **Seed CSVs** (`94f71f8`): news items, social posts and recall translations are exported/loaded like the other scraped tables (`export:news:csv`, `export:social:csv`).
- **AUTO.RIA link fix** (`c92a721`): Cee'd no longer 404s; "In stock" also links RST/OLX searches. **Catalog pages** `/cars/:make/:model/:year` planned in `docs/catalog-plan.md`.

2026-10-14: the 8 auction link-out sites (Bidfax, Bid.cars, Poctra, Copart, IAA, Stat.vin, OPENLANE, Encar) added to About sources as logo-less tiles. Their terms pages were mostly unreachable (403/404); the reachable ones (Stat.vin, Encar) say nothing about logo reuse, so no logos until permission or brand guidelines are found. Stat.vin states it is not affiliated with Copart/IAAI. Telegram Login got its logo (`icons/sources/telegram.webp`, 64 px circular WebP) in place of the placeholder tile.

## Size & parking section ✅ BUILT (2026-10-14)

Files: `apps/web/src/components/size/` — `VehicleSize.helpers.ts` (merge, shape, class, forecast), `fit.ts` (norms, verdicts, tips), `silhouettes.ts` (+ `SideSilhouette.tsx`, `SizeCarTop.tsx`), `use-vehicle-size.ts`, `VehicleSizeSection.tsx` + four lazy tab chunks (`SizeSchemaTab`, `SizeParkingTab`, `SizeGarageTab`, `SizeNormsTab`), `SizeClassChip.tsx`. No API or migration change; every source is an existing query.

- **Merge:** per field RDW median (cm → mm) → Wikipedia generation dimensions → VIN `Wheel Base (inches)`; `completeSize` forecasts the gaps from the best known figure with per-shape typical proportions (`SHAPE_TYPICAL`; growth exponents length / wheelbase 1, width 0.5, height 0.3) and tags them `estimate` (dashed, ≈). A model with no figures but a known body shows the typical shape (`typicalOnly`); buses and trucks are never forecast.
- **Verified norms only:** ДБН В.2.3-15:2007 п. 5.2 (2.5 × 5.3 m; 2.3 × 5.0 m on temporary lots; safety gap 0.5–0.7 m) and п. 4.6 (design car 6 × 2.1 m); ПДР п. 22.5(а) (width 2.6, height 4.0, single vehicle 12, tractor + semi-trailer 18.75, road train 22 m); German Garagenverordnung (Saxony § 4); one US city code (Lindon, UT, 9 × 18 ft). Garage sizes (3 × 6 m box, 6 × 6 m double) are labelled _typical_. Mirrors are an assumed +20 cm. The ДБН Додаток Є class table could not be read from any text version, so the A–F cuts are the rule-of-thumb segments, labelled approximate. The US and German links answer browsers but not bots (403 for curl).
- **UI:** `LazySection sections={['size']}`; tabs are separate chunks and the VIN is decoded only once the section is open; the header chip `📏 C-class · 4.28 m` opens the section (`openSignal`); every figure, verdict, tip and norm has a ❓; sources are ↗ links. UA / DE flags added to `MarketFlag`. Helpers are grouped in `vite.config.ts` as `helpers-size`.

## Realistic vehicle drawings (2026-10-29)

Side view (`SideSilhouette`): per-shape outline with real-axle wheel arches (SVG mask), pillared glass, door seams, lamps, mirror, tyres/rims in fixed colours; top view (`SizeCarTop`) tapered body + glass-house + tyres + lamps, shared by the schema, garage and parking tabs. Guides' silhouettes and the towing mass drawing (SUV + caravan, tractor + semi-trailer, now correctly with the trailer behind the towing vehicle) reuse it. New kind icons: moped, quad, tricycle, van, box truck, semi-trailer. Everything is hand-drawn original artwork (no internet silhouettes), stated on About. Not redone: VIN schematics, `sedan`/`bus`/`motorcycle`/`trailer` kind icons, the `special` kind.

## Size & parking polish, section links, export (2026-10)

- `ChipChevronButton` is the shared round ↓ of header chips (size class, "Imported" / "Was imported").
- Drawing tab: pointing at / tapping a figure row or a dimension arrow lights that dimension and fades the others, with its ❓ text under the drawing; every source pill (RDW, Wikipedia, VIN) has a ❓. The size-class ❓ lists all classes incl. van and pickup.
- UA parking place: ДБН В.2.3-15:2007 blurb + official e-construction.gov.ua link; ПДР sign 5.38 drawn as SVG in `SizeRoadSign.tsx` (swap in an official scan later).
- Specs groups link (`SpecGroupJump`, `GROUP_JUMP`) to Generation specs / Size & parking / Estimated value / Emissions: each section takes an `openSignal` bumped from `ResultCard`.
- "Save as" report now has Generation specs and Size & parking (`lib/export-size.ts`; `computeVehicleSize` is the pure core of `useVehicleSize`).

## Chip explainers, weight tab URLs, mobile polish, VIN-since-2021 note (2026-10-14)

- **Header chips:** `VdbChips`, `GenerationChip`, `TopStatBadges`, `Model3dButton`, `Model360Button` and `SizeClassChip` share one pattern — chip + "?" `InfoPopover` explainer (and `ChipChevronButton` where the chip opens a section). Size is shown in metres only (no mm/ft toggle).
- **Weight tab URLs:** the `/stats` heaviest / lightest panel keeps its group in `?weight=<group>` (`WeightModelsPanel`); arriving on a `?weight=` deep link (result-card ranking chip) scrolls the panel into view once the boards load.
- **Mobile polish:** `PhotoZoomDialog` pinch-zooms (two pointers: zoom around the midpoint + pan, `touch-none`); `VehiclePhotos` swipes between photos (`SWIPE_MIN_PX` 40, a swipe ending on the photo link does not follow it); external links carry a ↗ marker; header layout tightened.
- **"VIN data starts in 2021" note** (`vin/VinSince2021Note.tsx`, `vin.since2021.*`): the open registry only publishes VINs from 2021, so older plates/owners are not linked by VIN. Shown under the registry history on the VIN page (`VinRegistryHistory`) and on the plate card — full text under the VIN history, short `noVin` variant when the plate itself has no VIN.
- Ukrainian wording: «застосунок» (not «додаток») for the app.

## Wanted / stolen vehicle check (2026-10-15)

- **Source:** National Police open dataset "Інформація про транспортні засоби, що перебувають у розшуку у зв'язку з їх незаконним заволодінням (включаючи ідентифікаційні номери…)" on data.gov.ua (`2cd12755-834b-4c43-9026-fe356ce93af5`, CC BY, refreshed several times a day, ~79 k records, ~36 MB JSON, plate + body/chassis numbers). It is also what stolen.in.ua shows (that site has no public API). The older MVS dataset (`9b0e87e0-…`) is frozen by a Cabinet resolution — do not use it.
- **Built:** migrations 0068/0069 (`registry.wanted_vehicles`), `pnpm ingest:wanted` (`scripts/src/wanted.ts` + `wanted-parse.ts`), `GET /api/wanted?plate=&vin=` (`apps/api/src/wanted/`), contract `packages/shared/src/wanted.ts`, section `WantedCheck` (plate card under Verification, VIN page above Auctions, `?section=wanted`).
- Conventions: `docs/features-reference.md` "Wanted vehicles".

## Releases page (2026-10-15)

- `/releases` ("What's new"): day-by-day change log back to the first commit (2026-09-09) with group filter; sidebar link, `STATIC_PAGES` SEO entry, link from the PWA update bar. Conventions: `docs/features-reference.md` "Releases page".

## Cross-links, update-bar button, About features (2026-10-15)

- **Cross-links** (`6df9280`, `5bed8de`): `JumpTarget` (`RdwSpecs.helpers.ts`) covers a section, `history`, `vin` or `specs-<group>`; `ResultCard.jumpToSection` handles them and is shared as `CardJumpContext` (`card-jump.ts`). Basic-section rows get a chip-style `RowJump` arrow (only when the target section exists), `SpecsJumpLink` / `SpecGroupJump` link Specs groups to the sections that expand on them. `ResultCard.tsx` was split up along the way. Conventions: `docs/features-reference.md` top section.
- **"Update & see what's new"** (`58c92a3`): the PWA update bar sets the URL to `/releases` before the normal update, so the reload lands the new shell on the change log (`use-pwa-actions.ts`).
- **About page** (`c1951da`): a features list (ua/ru/en) plus two new source tiles (МТСБУ `mtsbu.webp`, stolen.in.ua `stolenin.svg`); the new entries were also added to `releases.ts`.
- **Static routes read as plates** (`51f4cde`): `use-header-vehicle-label.ts` now ignores `ROUTE_TITLE_KEYS` paths (`/releases`, `/install`, …).

## Wanted vehicles ingest — original design (planned 2026-10-01, built 2026-10-15; moved from PLAN.md)

Source: data.gov.ua dataset `ac1a3a9d-512b-446b-9b0c-1383d38ce474` (National
Police, CC-BY, "more than once daily"). Resource `CarsWanted.json`
(`2d69d196-02f1-49b9-97fa-0fb69077e05f`), ~36 MB, one JSON array replaced in
place. Fields (all required): `id`, `brand`, `model`, `cartype`, `color`,
`vehiclenumber`, `bodynumber`, `chassisnumber`, `enginenumber`,
`illegalseizuredate`, `organunit`, `insertdate`. No status / found-date field.
Record count unverified (~80-100k estimated) — check on first download.

**Key finding:** the file is a full snapshot of the _current_ list, so a found
car most likely just disappears from the next file. CKAN revision history is
patchy (see registry data). We must keep our own history → tombstones, never
hard-delete.

Design:

- Table `registry.wanted_vehicles`: `source_id` PK, normalized `plate`, `vin`
  (from `bodynumber`/`chassisnumber`, validated), brand/model/color/cartype/
  organunit, `seized_at`, `inserted_at`, `raw jsonb`, `first_seen_at`,
  `last_seen_at` (or a `sync_run_id` to avoid rewriting every row daily),
  `resolved_at` (null while listed). Indexes: plate, vin, resolved_at.
  Separate table joined at query time — not a column on the registry.
- `scripts/src/wanted.ts` (same style as `ingest.ts`): `package_show` → compare
  resource `last_modified` with the stored value, exit if unchanged → stream
  download + stream-parse (`stream-json`, not whole-file `JSON.parse`) with Zod
  per row → staging table → one set-based upsert → mark rows missing from the
  run `resolved_at = now()`.
- **Safety guard:** abort without resolving anything if the file fails to parse
  or has < ~80% of the previous row count (truncated download must not mass-
  "recover" cars).
- Match by plate, and by VIN for plateless cars (2026 plate removal). Police
  free-text fields are likely messy — normalize with `normalizePlate`, validate
  VIN, measure the match rate on real data first.
- Schedule: daily is enough; the `last_modified` check makes a 2-6 h cadence
  nearly free. Add to `ingest:all`.
- UI: label as "listed as wanted as of <date>", not a flat claim (stale for
  hours, found cars may linger).

Load estimate (unmeasured): ~36 MB download (~5-8 MB gzipped) per changed run,
tens of MB RAM when streamed, seconds to low tens of seconds of DB work for
~100k narrow rows, sub-ms indexed lookups. No meaningful VPS impact.

First steps when picked up: download the real file locally, confirm count and
plate/VIN quality, then migration + Zod schema in `packages/shared` + `wanted.ts`
with a fixture test.

## Deploy tooling (2026-10-15)

Written the repo side of PLAN.md Phase 4 (not yet run on a VPS — see [deploy.md](deploy.md) "Status"). `apps/api/Dockerfile` (pnpm deploy, non-root,
HEALTHCHECK; migrator ships as `node_modules/@carplates/db/dist/migrate.js` — its entrypoint check now compares realpaths, it silently did nothing under
pnpm's symlinks), ALPR hardened (non-root, `read_only` + tmpfs, `cap_drop`, 6 MB upload cap, HEALTHCHECK), `infra/docker-compose.prod.yml` (caddy,
api-blue/green, alpr, postgres 18.6 tuned), `infra/Caddyfile` (Cloudflare origin cert + trusted proxies, `X-Forwarded-For` forced to the verified client IP,
zstd/gzip, HSTS, CSP Report-Only, maintenance flag + `handle_errors` page/JSON), `infra/vps/{bootstrap,deploy-api,deploy-web,backup}.sh`, three
workflows + CI + Dependabot, `MaintenanceError`/`MaintenanceBanner`. `spa.controller.ts` re-reads `index.html` by mtime so a web deploy needs no api restart.
Found while testing: stock Caddy has no `br` (docs said it did); `pg_dump --schema` is ignored with `-t` (the first backup script would have omitted all `app`
tables); `RelaxRoute.tsx` was unformatted and would have failed the CI `format:check` gate.

### Pre-public secrets audit, production DB-credential guard, first Dependabot round ✅ DONE (2026-10-15)

**Secrets audit (repo about to go public).** Checked tracked files and file names across history; no real secrets found. Only `apps/{api,web}/.env.example`
are tracked (`.gitignore`: `.env`, `.env.*`, `!.env.example`); no `.env`/`.pem`/`.key` ever appeared in history. Token-pattern grep (Telegram bot token, AWS,
GitHub, OpenAI-style, Google API key, Slack, private-key blocks) found nothing. Every secret is read from env and declared optional in `apps/api/src/env.ts`
(`TELEGRAM_BOT_TOKEN`, `AUTH_SECRET`, `RESEND_API_KEY`, `TURNSTILE_SECRET_KEY`, `PLATE_RECOGNIZER_CLOUD_TOKEN`, `PIXABAY_API_KEY`,
`POSTHOG_PERSONAL_API_KEY`); `deploy-api.yml` takes them from GitHub Actions secrets and fails if one is missing. The Telegram bot **username**, Google client
id, Turnstile site key and domain are public by design and live in Actions _variables_. Left in the repo knowingly: the local-only dev DB credentials
(`carplates:carplates@localhost`, docker port bound to `127.0.0.1`), the maintainer's email in `package.json` and the ingest User-Agent strings
(`wikispecs.ts`, `wiki-specs-probe.ts`, `generations.ts`), and Cloudflare's published IP ranges in `infra/Caddyfile`.
**Not verified:** the contents of the two `.env.example` files (read denied in that session) and every past commit's contents — run
`gitleaks detect --log-opts="--all"` before flipping the repo public. `scripts/seed-data/*.csv.gz` is open-data scrapes (check for personal data, not secrets).

**Production DB-credential guard.** `DATABASE_URL` had a dev default, so a production deploy missing the variable would silently use `carplates:carplates@`.
`assertProductionEnv` (`env.ts`) now rejects a missing or default-credential URL (`DEV_DB_CREDENTIALS` constant, also used for the dev default). Production
gets the real password from the `POSTGRES_PASSWORD` secret via `deploy-api.yml`. Not covered: `packages/db` `LOCAL_DATABASE_URL` (ingest scripts/migrator
fallback). Running the API locally with `NODE_ENV=production` now needs a non-default DB password.

**First Dependabot round (12 PRs, applied by hand as one commit).** Applied: vitest 4 → 5 (5.0.5), `@sentry/nestjs` 10 → 11.7 (`instrument.ts` uses only
`dsn`/`environment`/`release`/`tracesSampleRate`/`beforeSend`; runtime event delivery untested), domhandler 5 → 6, the 27-update minor/patch group
(drizzle-orm 0.45.4, react-router 8.4, vite 8.3, eslint 10.12, typescript-eslint 8.71, zod 4.6.6, tsx 4.23, …) and five Actions majors (checkout 7,
setup-node 7, docker login 4 / setup-buildx 4 / build-push 7; the Docker ones only run in `deploy-*.yml`, so first proof is the next deploy). Verified:
`pnpm build`, `pnpm lint` (0 errors), `pnpm test` (162 files, 1261 tests).
Not applied, with reasons: **node 24 → 25** (engines `>=24 <25`, 25 is not LTS), **python 3.12 → 3.14** (ALPR wheels unverified), **`@tanstack/react-table`
8 → 9** (rewrite; only consumer is `routes/stats/StatsTable.tsx`, CI failed). `dependabot.yml` now ignores node major and python major/minor.
**jsdom is held at `~30.0.1`:** with vitest 5.0.5, jsdom 30.1.x makes `expect(Promise.reject(new Error('404'))).rejects.toThrow('404')` fail in the web
project (`expected [Function] to throw error including '404' but got ''`); found via `queries.card.test.ts`, bisected by pinning jsdom. See the pin table in PLAN.md.
Gotcha: a worktree under the deep scratchpad path fails `pnpm` (task-state path too long) and `git worktree remove` can't delete its `node_modules` — use a
short path (`C:\tmp\…`) and `fs.rmSync` with a `\\?\` prefix for cleanup.

## Specs: Performance and "What can I do with it" panels (2026-10-15)

`RdwPerformance.tsx` (Engine group) and `RdwTowing.tsx` (Mass group) sit under the Specs rows, derived only from the RDW figures + the registry's own masses (`RdwInsights.helpers.ts`, tested): hp/tonne, estimated 0-100 (`0.78·(kg/kW)^0.95`, labelled estimate), top speed on a track of speed anchors + Ukrainian limits (20/50/90/110/130) with Kyiv-Lviv trip times, power in horses/people/kettles; payload = gross - kerb (registry mass + 75 kg driver preferred) with people/luggage sliders, trailer preset chips vs braked/unbraked limits, licence category (`licenceFor`: B ≤3.5 t, trailer ≤750 kg or train ≤3.5 t; BE; C1/C1E/C/CE) and the 85 % caravan tip. i18n `rdw.perf.*` / `rdw.tow.*`. Done in the follow-up (same day): registry percentile bars, interactive GVM/TBM/GTM/ATM/GCM schema with a truck variant, import-excise estimate. Not done: OSAGO-by-cc hook (sources contradict each other and there is no single official tariff since 2025 — do not ship numbers without the MTSBU/NBU source).

The "Ukrainian rules and limits" `<details>` box in `RdwTowing` carries only figures checked against the ПДР text (zakon.rada.gov.ua 1306-2001-п) on 2026-10-15: 50 km/h in settlements (12.4), 80 km/h car with trailer outside them (12.6а), 20 km/h residential zone (12.5), 50 km/h towing a vehicle (12.7), 22.5 height 4 m / length 12 m truck, 22 m road train, 18.75 m tractor + semi-trailer, 40 t / 24 t gross (state / local roads), axle 11.5 t / 7 t; resolution 879 = per-km fee for exceeding. Vehicle width (2.55 m) was NOT confirmed in the text and is left out. Licence B/BE wording follows the MVS explanations (trailer ≤750 kg, or train ≤3,500 kg).

Follow-up details: `GET /api/stats/distribution` (`stats_distribution`, buckets 5 kW / 10 hp·t⁻¹ / 100 cc over sane-range passenger cars, rebuilt by `db:refresh-spec-stats`) → `percentileOf` (shared `distribution.ts`) → `RdwFleetRank`. `RdwImportExcise`: Tax Code 215.3.5-1 base rates (petrol 50/100 € up to/over 3,000 cc, diesel 75/150 € up to/over 3,500 cc) × litres × age factor 1–15; the statute text was confirmed from law 2611-VIII, but the current wording and how the current year is counted were NOT (the Tax Code text is not fetchable), hence the age slider and the "ask customs" note; electric/hybrid/gas-only rules are not modelled. `RdwMassSchema` = original artwork (do not copy third-party diagrams).

### Small polish, 2026-10-16/17

- **Brand logo (`83a4927`):** new `public/logo.png` + `brand-icon.png` replace `favicon.svg`; used for the favicon, PWA icons (`vite.config.ts`), the header (`Layout.tsx`) and the link-preview card (`og-card.ts`, `og.controller.ts`).
- **News cards without an image** get a placeholder tile (`NewsCard.tsx`); **favorites rows** are compact on mobile (`LocalRecordRow.tsx`).
- **Copy all info** also exports news, social threads, finance news and the data-source list (`lib/export-news.ts`).
- **About** lists the wanted statistics and the stolen.in.ua history; the sidebar links to `/wanted` (`7a372fd`).

## Read guides (`/read`, 2026-10-16)

**Third article `/read/fleet` (2026-10-16):** colours, fuel and registration years on the existing field rollups — `year` added to `STATS_FIELD_DIMENSIONS` (+ `StatsService.field`), no migration. Route, `ROUTE_TITLE_KEYS`, `STATIC_PAGES`, `ARTICLES` entry (the matching "coming next" item removed), `nav.readFleet` / `read.fleet.*` keys in ua/ru/en.

A hub of explainers built on the registry: **`/read`** (cards + a "coming next" list), **`/read/body-types`** and **`/read/sizes`**. Split by question, not by data source: _what shape is it_ vs _how big is it_; a third page on fleet statistics (colours, fuel, age) is next and only reuses `/api/stats*`.

- **Body types:** one card per shape (sedan, hatch, wagon, coupe, SUV, MPV, van, pickup) with the Size section's silhouettes, a definition, "how to spot", and 2–3 real models with size, fleet count and an on-demand "Show real plates". "SUV or crossover?" compares ladder-frame and unibody (a stated explanation — frame type is not in our data), and the body-field share bars link to `/stats?dim=body`.
- **Sizes:** the A–F / J / M table built from `CLASS_CUTS` / `SUB_CUTS`, fleet split by class, a "will it fit?" table (`fitInBay` against the four `PARKING_REFS`), and an explorer (shape select, class chips, name text) whose state is in the URL.
- **Plate card ↔ guide:** the body row gets a 📖 link to the matching shape card; the size chip's ❓ links to the explorer preset to the car's shape/class with "your car" first.
- **Data:** `registry.stats_size_models` (migration 0071), 3.7k models of which about 2.5k have a length (RDW year-medians, thin RDW samples as a fallback, Wikipedia after). Building it showed that **a model-level body is unreliable**: the registry files SUVs as "УНІВЕРСАЛ", RDW's tally calls Tucson-size crossovers MPVs and Passat a stationwagen, and a model sells in several bodies. `profileModel` therefore takes a _majority_ shape with named SUV/van overrides; the article says so (`QUIRK`).
- **Not done / deliberate:** no `LazySection`s (the pages are light and the heavy part, plates, is click-loaded); no offline cache (`stats` stays online-only); no seed CSV (derived table). The plate card links label the card's own shape, so a RAV4 filed as "УНІВЕРСАЛ" reads "wagon" there — the card's existing registry-first rule, left alone.

**Fourth article `/read/plates` (2026-10-16):** number plates — anatomy (current `КА1234ВС` and legacy `11АА1234` split by the plate card's `PlateSegments`), a "type a plate" prefix lookup and the full region table (27 regions: letter pairs + legacy digit codes, each linking to the advanced search), and the region-less `DІ`/`ЕD` series. Route, `ROUTE_TITLE_KEYS`, `STATIC_PAGES` (ua/ru/en), sitemap test, `nav.readPlates` / `read.sec.*` / `read.plates.*` keys, `ARTICLES` entry (moved out of `UPCOMING`). No data fetch, no migration. Conventions: `docs/features-reference.md` "Read guides".

**Fifth article `/read/generations` (2026-10-16):** how a model grew across generations — eight curated models (Octavia, Golf, Passat, Camry, Civic, Focus, Tucson, A4), each a table of length (with a bar), width and wheelbase per generation, a "longer by N cm (+P %) from X to Y" headline, wheelbase gain and a length-class move (e.g. C → D), real plates on demand and links to the size explorer / advanced search. Per-generation sizes did not exist as rows (`model_spec_wiki` dimensions are empty for models RDW covers), but `rdw_specs` holds per-model-year medians, so `GET /api/generations/growth` derives them on request from the generation spans — **no migration, no rollup**. Route, `ROUTE_TITLE_KEYS`, `STATIC_PAGES` (ua/ru/en), sitemap test, `nav.readGenerations` / `read.sec.*` / `read.gen.*` keys, `ARTICLES` entry; `UPCOMING` is now empty and the hub hides its "Coming next" card. Conventions: `docs/features-reference.md` "Read guides".

**Sixth article `/read/electric` (2026-10-16):** electric cars in Ukraine — what the registry calls electric (`ЕЛЕКТРО` alone = `bev`, next to a fuel = `hybrid`; PHEV and self-charging hybrids are not separable), model-year columns with the share of that year's passenger cars, top regions, top pure-electric models and a static plug guide (Type 2, Type 1/CCS1, CCS2, CHAdeMO, GB/T). New rollup `registry.stats_ev` (migration 0072, `scripts/src/ev-stats.ts`, in `db:refresh-derived`; derived, no seed CSV) and `GET /api/stats/ev`. Figures are current registrations by model year, not import year. Local run: ~331k BEV + ~207k hybrid of ~12.8M passenger cars.

**Seventh article `/read/imports` (2026-10-16):** cars from abroad — used imports vs cars sold through a trade organization per year of the operation, the most imported models, the VIN build country (1/4/5 = USA, 2 = Canada; US + Canada called out) and a what-to-check list linking the plate-card checks (auction history, recalls, wanted). New rollup `registry.stats_imports` (migration 0073, `scripts/src/imports-stats.ts`, `db:refresh-imports-stats`, part of `db:refresh-derived`, no seed CSV). The import flag is read from the whole `registrations` history (a resold import is not the latest operation, so `current_registration` alone would miss it); brand/model/VIN/still-registered come from `current_registration`. Rule = `isImportOperation` (codes + ПРИВЕЗЕН/ВВЕЗЕН minus new-car / de-registration) with `торг` = dealer. Real data: 3.17M imports, 1.38M dealer-sold, 278k US/CA-built, 39% with no VIN country. `GET /api/stats/imports`, route, `ROUTE_TITLE_KEYS`, `STATIC_PAGES`, `nav.readImports` / `read.sec.imp*` / `read.imports.*` keys, `ARTICLES` entry.

**Eighth article `/read/safety` (2026-10-16):** crash tests — the five programmes (Euro NCAP, IIHS, JNCAP, C-NCAP, KNCAP) with their scales and how many registered cars each rates, the fleet's coverage / average / score distribution by colour band, the average score by model year, the best and weakest common models (linking to the advanced search) and what a rating does not tell (generation, trim and market, condition). **No new backend, rollup or migration:** it reads the existing `GET /api/safety/stats` (`safetyStatsQuery`, the `registry.stats_safety` rollup of `/safety`). Route, `ROUTE_TITLE_KEYS`, `STATIC_PAGES` (ua/ru/en), `nav.readSafety` / `read.sec.saf*` / `read.safety.*` keys, `ARTICLES` entry, release note.

**Ninth article `/read/fuel` (2026-10-16):** fuel and CO₂ — what the passenger-car fleet runs on (share and count per fuel class, linking to `/read/electric`), the fleet's estimate coverage / average g/km / distribution by colour band, the average CO₂ by model year, the cleanest and most CO₂-heavy common models (linking to the advanced search) and how the figures are estimated (EPA + EEA sources, matching, tailpipe only, test cycles). **No new backend, rollup or migration:** it reads the existing `GET /api/fuel/stats` (`fuelStatsQuery`, the `registry.stats_fuel` rollup of `/fuel`). Route, `ROUTE_TITLE_KEYS`, `STATIC_PAGES` (ua/ru/en), `nav.readFuel` / `read.sec.fuel*` / `read.fuel.*` keys, `ARTICLES` entry, release note.
**Tenth article `/read/vin` (2026-10-16):** VIN explained — a "type a VIN" breakdown (six colour-coded parts via `SegmentExplainer`, maker + country from the WMI table, model year from position 10, check-digit verdict worded for non-North-American VINs), the 30-year year-code table, and where to find the VIN plus registry notes (VINs since 2021, local body numbers, plate-less registrations). Linked from the plates article. **Static: no API, rollup or migration.** Route, `ROUTE_TITLE_KEYS`, `STATIC_PAGES` (ua/ru/en), sitemap test, `nav.readVin` / `read.sec.vin*` / `read.vin.*` keys, `ARTICLES` entry, release note.
**Eleventh article `/read/extremes` (2026-10-16):** record holders — heaviest/lightest models by vehicle group (`WeightModelsPanel`, `?weight=`) and highest/lowest passenger cars by power, engine size, height, length and fuel tank (`SpecModelsPanel`), plus a "how to read" section. No new API, rollup or migration: both panels read `statsTopQuery()`.

**Twelfth article `/read/recalls` (2026-10-16):** recalls vs common faults — a static "recall is not a worn part" explainer, a model picker (five curated models, `recalls/content.ts` `EXAMPLES`) driving two live blocks over the existing per-model endpoints: campaign counts per market (`rdwRecallsQuery`, `nhtsaRecallsQuery`, `caRecallsQuery`) and UK MOT fail rate by mileage vs the UK average plus the top fault groups (`motQuery`, folded in `recalls/helpers.ts`). No new API, rollup or migration. Wording stays model-level and market-labelled, never "your car has a recall".

### VIN guide: history, places, old numbers, errors, in-app search (2026-10-29)

`/read/vin` grew from three sections to seven: a timeline of how the VIN format came about, a photo gallery of where a VIN sits on a car by kind of label (windscreen, door pillar, maker's plate, stamped, stickers and plastic parts, documents), old and Soviet-era number patterns, why a VIN fails to decode (characters, check digit, unknown prefix, machinery and trailers, registry quirks) and how to search by VIN in the app. The breakdown box got example chips for the common errors and a specific message for letters I/O/Q and for too-long input. Conventions: `docs/features-reference.md` "Read guides".

### Card → guide cross-links (2026-10-16)

Each plate-card / VIN-page section now ends with a `ReadGuideLink` (pill, guide emoji, right arrow) to the /read guide on the same topic: no content is duplicated, only linked. Placement table and rules: `docs/features-reference.md` "Read guides". Guide icon / title key / hue moved into `GUIDE_META` so card chunks do not pull the long `articles.ts` leads.

### Guides as blog posts, mass schema relations (2026-10-16)

`/read` articles now read like blog posts: `ArticleBanner` (oklch cover from the guide's `hue`), a `published` ISO date per `ARTICLES` entry and a copy-link button (`read.share`) in `ArticleHeader`; the hub cards reuse the banner. `RdwMassSchema` relates the chosen car to GVM / TBM / GTM / ATM / GCM (`rdw.schema.your.*`: empty + payload, ~7 % tow-ball, ATM = GTM + TBM, GCM = GVM + GTM) for the trailer picked above or the heaviest braked trailer; excise and mass sections open by default. Dev hygiene: `scripts` declares `pg` so pnpm resolves one `drizzle-orm` copy (two copies broke `scripts` type-check). About lists the guides in its feature card.

### Wanted vehicles: history, stats, `/wanted` (2026-10-17)

The feed only shows who is wanted now, so found cars were backfilled from stolen.in.ua (Aug 2020 onward, `pnpm ingest:wanted-history`, resumable, seed CSVs via `ingest:wanted-history:csv` / `export:wanted-history:csv`). Migration 0074 adds `source`, `resolved_exact` and `region` (derived from the police unit); the card shows scraped records and "history since Aug 2020". `GET /api/wanted/stats` feeds the `/wanted` page (summary cards, by year / region / make / model / type / colour tables, region map, recently stolen / found lists) and a home teaser (`HomeWantedSection`: 5 newest stolen, link to the page). Links to `/wanted` from `WantedCheck`, `/stats` and `QuickLinks`. Conventions: `docs/features-reference.md` "Wanted vehicles"; step log: `WANTED_PLAN.md`.

### Vehicle origin chip + "Where it comes from" section (2026-10-26)

Shows where a car comes from, only when known: flags chip (brand country, owner when different, assembly plant) on the VIN and plate cards, and a `?section=origin` timeline (brand origin, ownership with years, assembly, Ukraine) with a brand-vs-VIN-prefix warning, a collapsed explainer, per-fact sources and an "as of" date. Built in steps 0-8 and 10-11 of `ORIGIN_PLAN.md`: migration 0075, Wikidata + NHTSA WMI ingests with overrides and seed CSVs (163 brands, 97.8 % of registry vehicles matched; 1152 WMIs), `GET /api/origin`, SVG flags incl. former states (USSR, Czechoslovakia, GDR, FRG, Yugoslavia, Serbia and Montenegro) chosen by model year, shared `Timeline`. Conventions: `docs/features-reference.md` "Vehicle origin". Release 2 added curated model plants (Step 3, 2026-10-26: `model-plants.csv`, `ingest:model-plants`, "also built in" filtered by year); the stats breakdown (Step 9) is still deferred. Open: legacy flags and light theme not eyeballed, no WMI-only brand fallback.

**Stats breakdown (Step 9, 2026-10-26):** `/stats` panel "Where cars come from" - passenger cars by brand home country and by VIN assembly country, former states by model year. Rollup `registry.stats_origin` (migration 0076, `scripts/src/origin-stats.ts`, `db:refresh-origin-stats`, in `db:refresh-derived`), `GET /api/stats/origin`, `OriginStatsPanel`. Real DB: 13.37 M cars, brand country known for 99.7 %, plant country for 48 %; total and Skoda-from-1993 verified equal to direct SQL. `pickByYear` moved to `@carplates/shared`.

### Racer, flags, verification and RIA polish (2026-10-25 / 26)

Racer: smoke at 5 / 10 / 15 bumps and a wreck at 20, a 10 km test-drive end ("contact a real seller"), a photo backdrop for every region (`scripts/racer-render/region-backdrops.mjs`, credits in `docs/racer-backdrop-credits.md`), a backdrop chip that also sets the billboard region, and `RaceRegionSelect` with flags. Large region flag preview ("?" beside the region chip). Verification: OTK protocol and driving-licence links (opendata.hsc.gov.ua) and a "?" glossary on every row; ranking-chip tooltips lead with the vehicle count. AUTO.RIA link-out copies the plate / VIN first (shared auction modal). Carscoops reviews feed repointed. About: new features card entries (origin, OTK / licence, 10 km test drive), new sources (MVS HSC open data, flag-icons) and widened NHTSA / Wikidata / Wikimedia texts. Conventions: `docs/features-reference.md` "Test-drive racer", "Verification links and chip tooltips", "AUTO.RIA link-out".

## Header "What's new" bell and lazy panels (2026-10-27)

Header bell (`NewsBell.tsx`, next to the layers button, hidden offline): a dot while the newest release day is newer than what this browser has seen, a dropdown with the 5 latest `RELEASES` items (`NewsBellPanel.tsx`, lazy, loaded on click only - it drags the 70 KB log along), and an "All updates" link to `/releases`. Seen state is a per-browser localStorage date (`carplates.releasesSeen`, `lib/releases-seen.ts`) - no table, no API, since the site is public and accounts are optional; a first visit starts caught up, opening the bell or `/releases` marks seen. The dot reads `LATEST_RELEASE_DATE` from the tiny `releases/latest.ts` (a test fails when it lags `RELEASES`). Same-day additions to an already-seen day do not re-trigger the dot - add a new dated entry for that. Skeleton fallbacks (`NewsBellSkeleton.tsx`, `LayersPanelSkeleton.tsx`, same footprint as the real panels) show while a lazy chunk loads; the layers button keeps its hover prefetch. The sidebar chunk is still warmed 1.5 s after load (the mobile main nav). About: new "What's new" features-card entry. No new data sources.

"Copy all info" now also exports "Where it comes from" and the wanted-vehicle verdict with its records (`lib/export-verify.ts`), with their sources in the closing list; the last export update had been 2026-10-16. Conventions: `docs/features-reference.md` "Copy all info - Origin and Wanted".

## Export polish: prettier PDF / Word (2026-10-27)

Four steps of the plan, in order: (1) verdict banner (`tone` on `ExportKeyValueSection`; wanted = alert, was = neutral, clear = ok); (2) origin as a numbered timeline (`layout: 'timeline'`, alternatives / hints / source are `note` rows under their step); (3) table polish in PDF and Word (shaded header, zebra, fixed kv label column of 30%, whole rows, header repeated after a page break; no new dependency); (4) cover strip (`summary`: verdict, region, year, fuel). Text formats get `[!]`/`[OK]`/`[i]` markers and a one-line strip. Checked with a rendered ua sample (wanted history, origin, a 70-row table) as PDF / docx / md / csv: Cyrillic, banner, timeline and page breaks fine in the PDF; the docx XML has `cantSplit`, `tblHeader`, shading, fixed layout and the banner edge (not opened in Word itself). Tests: `export-report.test.ts`, `record-formats.test.ts`. Still skipped: country flags (SVG rasterising), more chart types, a PDF layout library.

## About page refresh and photo-search timeout (2026-10-27)

About: Cloudflare added to `SOURCES` (`about.source.cloudflare`, CDN and cache, plain tile - no logo licence) and two features to `FEATURES` (`discuss`, `share`), ua/ru/en. Photo search: slow recognition no longer errors out and can be skipped (`ArSearchButton.tsx`, `local-recognize.service.ts`); the alpr container got 3 CPUs on the 6-core VPS. Releases entries added for both.

## Monthly "what's new" digest (2026-10-28)

Opt-in mail, sent on the 1st for the previous month. Consent is explicit (`app.users.marketing_opt_in`, default false, switch on `/profile` → Notifications; nothing is turned on at sign-in, because a feature digest is marketing mail and the sender reputation is shared with the sign-in codes). Migration 0078 adds the two `marketing_opt_in*` columns and `app.digest_sends` (period, user_id).

Content comes from the release log, which therefore moved from `apps/web/src/routes/releases/releases.ts` to `packages/shared/src/releases.ts` (subpath export `@carplates/shared/releases`, not the barrel, so the 70 KB log stays out of the main chunk). `apps/api/src/digest/digest-content.ts`: `previousPeriod` (Kyiv calendar month before now), `isSendWindow` (1st from 09:00 Kyiv, plus 2 days of catch-up), `buildDigest` (every `new` item of that month in full, the other groups as counts; `null` = no new feature = nothing is sent). `DigestService` ticks every 30 min while `DIGEST_ENABLED=true`, claims each (month, user) in `app.digest_sends` before sending (second instance / restart safe; a failed send releases its claim and is retried on the next tick), 600 ms between sends (Resend 2 req/s). Mail: `DigestEmail` template + `DIGEST_TEXT` (ua/ru/en), `List-Unsubscribe` + `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers, optional separate sender `MAIL_FROM_NEWS`.

Unsubscribe: signed token `<userId>.<HMAC(AUTH_SECRET)>` (no expiry; it can only switch the digest off). Mail link → `/unsubscribe#t=…` (POST only after a click, like the magic link); mailbox button → `POST /api/digest/unsubscribe/one-click?t=…` (Nest's Fastify adapter already parses the form body, the endpoint only reads `?t=`; `OriginGuard` lets header-less server requests through). Admin: Users tab card (`GET /api/admin/digest`: period, new-feature count, subscribers, already sent; `POST /api/admin/digest/test` mails the admin their own copy). Dev preview: `/api/dev/emails/digest?lang=ua`.

## Week digest 2026-10-25 → 2026-10-28 (docs sync)

Docs, release log and About page re-checked against the week's commits. Release log (`packages/shared/src/releases.ts`, 2026-10-28) gained RHD chip, race tilt steering + offline cache and OPUS in-place translate; the About race and VIN feature lines mention them (ua/ru/en). All week's data sources were already on About (Disqus, OPUS-MT, Yahoo Finance, Cloudflare/Turnstile, NHTSA MSRP). `CLAUDE.md` + `CLAUDE_RULES.md` are ~7.7 KB combined, so nothing was trimmed; details stay in `docs/features-reference.md`.

**Status (2026-10-28):** deployed; migration 0078 verified on the VPS, admin test send, opt-in and one-click-style unsubscribe verified on production. `DIGEST_ENABLED=true` is set, so the first real send is **2026-11-01 09:00 Kyiv** (October). To verify then: one mail arrives, the admin card shows `1 already sent`, a redeploy that day sends nothing more. Gotcha found: a Resend 403 `domain is not verified` means `MAIL_FROM_NEWS` points at a domain not verified in Resend (verify it, or unset the variable to fall back to `MAIL_FROM`).

### Addendum (2026-10-28, later)

About page: the feature list (between the description card and the Sources card) gained `about.feature.translate` and the value/race lines now mention the US base price and the road mini-map; `about.source.nhtsa` mentions MSRP (ua/ru/en). Release log 2026-10-28 got a matching `data` item. Not in the release log on purpose: the admin Server tab (admin-only) and the host-cron ingest jobs (infra). `CLAUDE_RULES.md` still said "no toggle" for the theme; the sidebar Appearance setting (auto/light/dark) replaced that, line fixed.

## Driver assists from the VIN decode (2026-10-28)

Step 1 of "Driver assist + CarPlay / Android Auto". The VIN page already had `VinAssists`; it was extended with Crash Imminent Braking, Rear AEB, Lane Centering, Blind Spot Intervention, Adaptive Driving Beam, Parking Assist and the SAE automation level (`saeLevelRange`), plus a "US-market spec" footnote, and the same block now appears on the plate card as its own collapsed, shareable 🛟 section (`DriverAssistSection`, `?section=assists`, after Size & parking) with a ❓ popover and a "what is this / why empty" explainer. Sample decodes: US 2018+ (Tesla, Honda, Ford) fill the fields, EU/older VINs return none, SAE level was empty in all samples. Steps 2-4 (EU GSR2 baseline, Tesla, CarPlay link-out) remain in PLAN.md.

## EU legal baseline (GSR2) in the driver-aids section (2026-10-28)

Step 2 of "Driver assist + CarPlay / Android Auto". Dates checked against Regulation (EU) 2019/2144 (original text, Annex II notes B and Art. 16): for passenger cars (M1) AEB for light vehicles, emergency lane keeping, intelligent speed assistance and driver drowsiness/attention warning are refused type-approval for new TYPES from 2022-07-06 and may not be registered in any NEW car from 2024-07-07. (Advanced driver distraction warning and pedestrian/cyclist AEB are one stage later, 2024-07-07 / 2026-07-07; added 2026-10-28 as a second stage in `gsr2.ts`, dates cross-checked against several secondary sources, EUR-Lex itself could not be fetched.) `vin/gsr2.ts` (`gsr2Status`, `gsr2Baseline`) compares the whole model year with the two dates: <2022 none (hidden), 2022-2023 `newTypes`, 2024 `transition` (depends on the month), 2025+ `all`. Only a year is known (the model year stands in for the first-registration date), so the text says so. `VinEuBaseline` renders it inside `DriverAssistSection` (new prop `euYear`, set only when the RDW register knows the model, i.e. an EU-market car); the section now shows if either the NHTSA assists or the baseline exist. Wording: legal baseline, not the car's equipment, only valid if first registered in the EU. Keys `vin.eu.*` (ua/ru/en). The Annex II table text extracted flat, so the M1 column was inferred from the row order; recheck against EUR-Lex when adding more rows. Steps 3-4 stay optional in PLAN.md. Verified in the UI on a 2023 Porsche Taycan (НС0500YС): the dashed "new models only" chips render under the US-spec NHTSA chips; the two blocks can read as contradictory (see the open polish note in PLAN.md).

## Ingest cron (2026-10-28)

✅ **Built and run on the VPS.** Host cron (the `deploy` user's crontab, `infra/vps/ingest.cron`) starts `infra/vps/run-ingest.sh <job>`, which runs
`docker compose run --rm ingest tsx src/run-job.ts <job>` (image `scripts/Dockerfile` = pnpm install + shared/db build + `tsx`; compose service `ingest`,
profile `jobs`, binds `/opt/carsua/archive` and `/opt/carsua/ingest-data` (= `scripts/.data`)). `run-job.ts` takes a per-job advisory lock (skips if held),
logs a `registry.job_runs` row (migration 0077; `abandoned` for rows a killed run left `running`), enforces the timeout on the whole process group and pings
`HC_PING_<JOB>` (`/start`, ok, `/fail`; unset = no ping). What runs and its timeout: `scripts/src/jobs.ts` (`news`, `social`, `wanted` daily; `plates` = `ingest-full.ts --archive /archive`
Tue + Fri, 12 h limit). Deployed by `deploy-ingest.yml` (builds the image, writes `ingest.env`, syncs the scripts, installs the crontab). Schedule, operating notes: SCHEDULE.md.

**Found on the first run (all fixed or documented):**

- A restored DB had `ingested_resources` rows only for 2025/2026, so the first `plates` run re-read 2013-2024 (mostly 0 inserted, ~11k missing rows filled), then
  reloaded 2026 (910k plateless duplicates by design), the snapshot, the backfill (931k plates, 931k duplicates removed) and the refreshes: ~8 h with one restart.
- **No-op runs were not no-ops.** `ingest.ts` refreshed `current_registration` + all stats after every invocation, even when every resource was skipped, and
  `ingest-full` re-ran the snapshot and the backfill (indexes dropped, exclusive lock, ~25 min) every time; three stats refreshes cost ~1.5 h. Now: refresh only
  when rows were inserted, `--skip-refresh` for the intermediate steps (one refresh, after the backfill), and a `scripts/.data/backfill-pending` marker
  (`ingest-state.ts`) written by any load that inserts rows and cleared by `--backfill-plates`; `ingest-full` skips snapshot/backfill/refreshes without it.
  A file, not a row: `ingested_resources.ingested_at` feeds the public data-version marker.
- Stopping the container mid-`REFRESH MATERIALIZED VIEW` leaves the refresh running in Postgres; the backfill's `DROP INDEX` would queue behind it and block
  every plate lookup. Terminate it with `pg_terminate_backend` first.
- Cron times are the VPS's local time (CET), not UTC.
- ~404k rows have no plate after the run (2026 registrations since the removal with no earlier plated record, ~1% of 2021-2025 published without one); all have a VIN.
- `backup.sh archive` printed a first-attempt `501 NotImplemented` from R2 and succeeded on the retry (16 objects, 1.1 GiB); `full` ~10 min for 1.3 GB.

**Automation added the same day:** after a `plates` run that loaded a resource, `run-ingest.sh` runs `backup.sh archive` + `full`; `infra/vps/ingest-status.sh`
(copied to the VPS by the deploy) shows the running container, last log lines, `job_runs`, pending marker and what Postgres is doing.

**Still open:** healthchecks.io checks + `HC_PING_NEWS|SOCIAL|WANTED|PLATES` secrets (then re-run `deploy-ingest`); confirm the first Tue/Fri no-op run; the other
SCHEDULE.md sources (ratings, VehiclesDB, RDW, recalls, ...) stay manual.

## Tesla hardware, EU baseline on the VIN page, CarPlay link-out (2026-10-28)

Steps 3-4 of "Driver assist + CarPlay / Android Auto", plus the second GSR2 stage. `teslaHardware()` (`vin/helpers.ts`) estimates the Autopilot hardware generation from the model year, Tesla only, no FSD claim; it counts as an assist so the section shows. `gsr2.ts` has one status line per stage (new types 2024-07-07 ADDW and pedestrian/cyclist AEB, all new cars 2026-07-07), past tense once passed. `VinTypicalEuBaseline` shows the EU baseline in "Typical model data" when RDW knows the model. `VinSmartphoneLinks` is a link-out to Apple's and Google's own pages (their lists are not scraped: terms forbid it); shown under the assists block on the plate card and the VIN Overview tab. About page: sources `carplay` and `eurlex`, longer `about.feature.vin`.

## Day digest 2026-10-28 → 2026-10-29 (docs sync)

Release log gained 2026-10-29 (`releases.ts`, `latest.ts` bumped): all-language news, month-grouped releases, load-speed work (ResultCard lazy + idle prefetch, language/hero preload, 5-min rollup cache, PostHog delayed), CLS and contrast fixes. About page checked against both days: the feature card (between the description and the sources) already covers every user-facing feature, and the sources list already has CarPlay / EUR-Lex, OPUS-MT, Yahoo Finance, NHTSA MSRP, Cloudflare. The new admin Dashboards links (R2, Squarespace, Contabo, Healthchecks, UptimeRobot, GitHub, Search Console, Google Cloud) are admin-only operator tools, not data sources, so they are not listed on About.

**Admin links moved server-side (2026-10-29).** The operator dashboard URLs (R2, Squarespace, Contabo, Healthchecks, UptimeRobot, GitHub, ...) were in the public JS/i18n bundle. They now live in `apps/api/src/features/admin-links.ts` and are served by the admin-only `GET /api/admin/links` (`adminLinksResponseSchema` in `account.ts`); only `admin.links.intro` stays in i18n. The privacy policy (`legal.privacy.thirdParty.p`, ua/ru/en) now names Contabo (VPS), Cloudflare (CDN, R2 backups with account data) and Resend (email) as processors.

## Day digest 2026-10-29 (second sync, /read guides)

Commits of the day after the first sync: `/read` guides grew (plates: old plates, types, custom-plate ordering, colours, services, history, in-app search; VIN: history, photo gallery, old numbers, errors, in-app search; fleet: colour rules and fuel facts with law links via `FactList`; imports: history, reasons, 2023 customs picture, sources list), interactive guides (example picker with to-scale drawings, own parking place, odometer on recalls), customs-check link, ZAKON font option, ALPR retry on upscaled small frames, `llms.txt` + ARD manifest + curated OpenAPI, Fooocus banners, Turnstile fit, VIN hint.

Release log 2026-10-29 gained the previously missing items (agent discovery, banners, ALPR retry, Turnstile/VIN hint). About page: the guides feature line now lists the new guide content, and the sources list gained `radaLaws` (zakon.rada.gov.ua, the laws the guides cite), `diia`, `avtonomera`, `tsn`, `aec` (all link-only, ua/ru/en). Sources already present and reused: `hsc`, `eurlex`, `eauto`, `youtube`.

## Map brand logos, steps 1-2 of "Visual stats, map logos, cards and quizzes" (2026-10-29)

Plan and remaining steps: `PLAN.md` "Visual stats, map logos, cards and quizzes". Convention: `docs/features-reference.md` "Map brand logos".

- **Data (step 1):** migration `0079_stats_region_brand.sql` + `statsRegionBrand` (Drizzle) hold the top 5 passenger-car brands per plate region and the region fleet (empty `brand` row). `scripts/src/region-brand-stats.ts` builds it from `current_registration` joined to `plate_regions` (brand tidied the same way as `ev-stats.ts`: whitespace collapsed, trailing model text stripped), `region-brand-fold.ts` folds spellings by `brandSlug` (test beside it). Registered in `derived-refresh.ts`, `scripts/package.json` and root `db:refresh-region-brand-stats`. Local run: 162 rows, 27 regions.
- **API:** `GET /api/stats/region-brands` (`StatsService.regionBrands`, `ROLLUP_CACHE`), contract `packages/shared/src/regionBrandStats.ts`; web `getRegionBrandStats` + `regionBrandStatsQuery`. Not in the public OpenAPI allowlist; the Cloudflare rule already covers `/api/stats/*`. Not in `offline-cache.ts` (online-only map).
- **UI (step 2):** `StatsMap` `logos` prop draws a white chip + `<image>` per region at the `geoPath` centroid (size `LOGO_MIN + LOGO_GROW * sqrt(fleet / maxFleet)`), tooltip adds "Top brands". `StatsRoute` has the `?logos=1` checkbox in map view (`stats.map.logos`, `stats.map.topBrands`, ua/ru/en). `/wanted` does not pass `logos`.
- **Not done / not verified:** no browser pass yet (small regions overlap, dark theme, phone width); no `releases.ts` / About entry (add once deployed). Code committed in `bb4f87e`.

### Overlap fix for step 2

`spreadLogos` (`StatsMap.helpers.ts`) relaxes overlapping chips (the bigger one moves less, chips stay inside the map box); a chip that moved more than 6 map units gets a leader line and a dot at its true centroid. Київ no longer hides under Київська область. Checked in a browser in dark and light theme and at phone width (chips ~10px there, still readable).

## Map modes, step 3 of "Visual stats, map logos, cards and quizzes" (2026-10-29)

Plan: `PLAN.md` "Visual stats, map logos, cards and quizzes". Convention: `docs/features-reference.md` "Map brand logos".

- **Data:** migration `0080_stats_region_facet.sql` + `statsRegionFacet` (`facet`, `region`, `value`, `n`): `model` (top 5, folded by brand slug + model), `origin` (top 5 brand home countries by the `brand_origin_period` row in force in the model year, `countryAtYear`), `fuel` (every `registryFuelClass`, `unknown` left out), `fleet` (empty value). `scripts/src/region-facet-stats.ts` (`db:refresh-region-facet-stats`, in `derived-refresh.ts`), pure fold in `region-facet-fold.ts` (test beside it). Local run: 434 rows, 27 regions.
- **API:** `GET /api/stats/region-facets` (`StatsService.regionFacets`, `ROLLUP_CACHE`), contract `packages/shared/src/regionFacetStats.ts`, web `getRegionFacetStats` + `regionFacetStatsQuery`. Not in the OpenAPI allowlist; covered by the `/api/stats/*` cache rule; not offline.
- **UI:** `StatsMap` takes `mode` (with `logos`); `regionMarker` in `StatsMap.helpers.ts` builds the chip per mode: logo (brand; model = logo of the leading words of the model name), flag from `/country-flags` (origin, code text for former states), coloured text chip (fuel: `--label-N` HDR tokens, EV share). The tooltip line shows the top 3 with their share. `StatsRoute` has the mode select (`?mode=`, default `brand` omitted). The checkbox label is now "Markers on the map" (`stats.map.logos`). `StatsMap.helpers.ts` is in `HELPER_GROUPS` (`helpers-stats-map`). `/wanted` is unchanged.
- **Not done:** no `releases.ts` / About entry (add once deployed); model mode shows the logo only (the name is in the tooltip).

## Plate card PNG, step 4 of "Visual stats, map logos, cards and quizzes" (2026-10-29)

- **What:** a "Save as picture" chip next to "Share this page" on the result card (plates only) draws a 1200x630 card (plate in the UA plate style, brand logo on a white chip, region flag + name, year, one fact, `carsua.app`) and shares it as a PNG file through the native share sheet, else downloads `<plate>.png`.
- **Files:** `lib/plate-card.ts` (`renderPlateCardPng`, canvas only, logo/flag loaded best-effort like `fetchImageAsPng`), `components/use-plate-card-actions.ts` (badge fact from `statsTopQuery` + `rankingBadges()[0]`, `navigator.canShare` then `downloadBlob`), `components/PlateCardButton.tsx`, `share.card` / `share.cardFailed` (ua/ru/en).
- **Colours:** the accent reads the `--label-1` token via `getComputedStyle` (oklch when `CSS.supports`), sRGB `#f97316` fallback; the canvas is requested in `display-p3`.
- **Not done:** no test; link previews unchanged (`/og/<PLATE>.png` is still the API-rendered image, not this card) (API-side `apps/api/src/spa/`); no `releases.ts` / About entry (add once deployed).

## OG card: region flag and carsua.app (2026-10-29)

- `/og/<PLATE>.png` (`apps/api/src/spa/og-card.ts`, now `spa/og/`) draws the plate's region flag top-right (150x100, white frame; plates only, when the region has one) and `carsua.app` bottom-right on a dark backing (plate, VIN and generic cards). Everything else is unchanged. This is separate from the browser-drawn "Save as picture" card.
- `REGION_IDS` moved to `packages/shared/src/regionIds.ts` (web `lib/region-ids.ts` re-exports it); `Preview.regionId` carries it; `OgController` reads `public/og-flags/<id>.png`.
- resvg cannot decode WebP, so the flags are 180 px PNGs built from `assets/flags-lg` by `pnpm --filter scripts build:og-flags` (re-run after adding a region flag; 27 files, ~280 KB). Tests in `og-card.test.ts`; checked by rendering a sample card.
- Cached cards (LRU, edge 1 day, crawlers) show the old image until they expire.

## Games hub `/play` + quizzes, step 5 of "Visual stats, map logos, cards and quizzes" (2026-10-29)

- **Route:** `/play` (hub) and `/play?game=region|logo|higher` (a quiz in place). `routes/play/`: `PlayRoute` (cards for the quizzes plus `/race` and `/relax`, best score per quiz), `RegionQuiz`, `LogoQuiz`, `HigherLowerQuiz`, `QuizHeader`, `QuizEnd`, pure rounds in `helpers.ts` (+ test), `quiz-storage.ts` (best score per quiz, `carplates.quizBest`, zod + try/catch), `games.ts`. Online-only (offline shows a note). A new run remounts the quiz through a `key`, no effect.
- **Region quiz:** `buildRegionRounds` takes 10 distinct regions of `REGION_NAMES` and builds a plate from that region's `REGIONS` prefixes (test: `regionName(plate)` maps back). `StatsMap` got a `quiz` prop (`MapQuiz`: `marks`, `onPick`, `disabled`): no tooltip, no legend, polygons are buttons painted `--label-4` (right) / `--label-0` (picked wrong).
- **Logo quiz / higher-lower:** both read `statsTopQuery` (top 10 brands with a logo; higher-lower mixes brands, top models and regions, equal counts skipped, ends on the first miss or the end of the chain).
- **End screen:** score, best, play again, share as a picture (`renderPlateCardPng` with plate "CARS UA", the quiz title as model and the score as fact), links to `/stats?view=map`, `/read/plates`, `/race`, plate lookup `/`.
- **Cross links:** sidebar "Games", `/stats` map view, `/read/plates`, a 🎲 beside the region flag on the result card, and "More games" under the xl racer banner.
- **Route checklist done:** `ROUTE_TITLE_KEYS`, `STATIC_PAGES` ua/ru/en (+ sitemap test), About `about.feature.play`, `releases.ts` item (today's day, no `latest.ts` bump), i18n `play.*` ua/ru/en.
- **Not done:** streak is per run only (no stored best streak); no accounts/leaderboard; browser-checked region and higher-lower only (not the logo quiz, end screen, phone width or the share sheet).

### /play follow-up: question count and a bigger brand pool (2026-10-29)

- **Question count** (10/20/30/50, `ROUND_CHOICES`) is chosen once on the `/play` hub, kept in localStorage (`carplates.quizRounds`) and passed to every quiz as `rounds`. Higher-lower is endless and ignores it. Best scores are kept per length (`region:20`).
- **Longer games:** `cycle()` plays shuffled passes, so a region or brand repeats only after all were used (27 regions, up to 80 brands).
- **Brand pool:** new `GET /api/stats/brands` (top 100 raw brands from `stats_by_brand`, contract `packages/shared/src/brandStats.ts`, `brandStatsQuery`, covered by the `/api/stats/*` edge rule, not in the OpenAPI allowlist). `foldBrands` sums spellings of one logo, keeps logo brands, top 80. The logo quiz and higher-lower brand rows use it; the full `statsQuery` (~14 MB) is not used.

## Search result cache (2026-10-29)

- **Why:** advanced search already had every index it needs (0012–0015, 0042, 0059); the cost was the query shape. Each page or sort click re-ran the filter, pulled up to `SEARCH_COUNT_CAP` (10k) wide rows and sorted them in Node with `localeCompare`. Estimated from the code, not measured.
- **What:** `search.service.ts` keeps an in-process LRU of match sets (16 entries, 5 min) keyed by the filters without `sort`/`dir`/`page`/`pageSize`. Page 2, a re-sort and a shared link reuse the rows; each sort order is built once per entry (`sorted` map, pointer arrays over shared rows). Sorting uses one `Intl.Collator` (same order as `localeCompare`, much cheaper). A failed query is dropped from the cache, and concurrent identical requests share one in-flight query (the entry holds the promise).
- **Not cached at the edge:** results list plates and VINs (per vehicle), so no `Cache-Control` / Cloudflare rule. The cache is per API instance (blue/green: the other colour warms its own).
- **Tests:** `search.service.test.ts` (one query for pages and sorts, nulls last when descending, different filters re-query, failure not cached).
- **Next in the round:** smaller default upload (crops were tried and removed, see below); `EXPLAIN` on typical filters; see `PLAN.md` "Speed round".

## Photo search: on-device plate crops (2026-10-29) - REMOVED the same day

> **Outcome:** built, measured (see "Measured" at the end) and **removed**: it lost plates (15 confident reads in 10 of 90 eval photos) and "no plate may be lost" outranks speed. `lib/photo-crops.ts`, `photo-crops-helpers.ts` (+ test) and the button preloads are deleted; `readPlate` uploads the whole photo again (`shrinkImage`). Replaced by a status line in `PhotoThumbnail.tsx` (`photo.recognizing`, then `photo.slowHint` after 8 s, ua/ru/en) so a slow upload looks like work, not a hang. The text below describes what was built, for a future retry (e.g. with a better detector).

- **Why:** AR was faster than photo search because it uploads a ~160 px crop found by the in-browser detector, while photo search sent the whole frame (up to 4608 px, 2.5 MB) and the server then tiled it (up to 24 tiles). On 4G the upload alone is seconds.
- **What:** `readPlate` (`use-plate-recognition.ts`) first calls `detectPlateCrops` (`lib/photo-crops.ts`). The shared detector worker (`plate-detector.worker.ts`, same as AR) scans the photo: the whole frame, plus overlapping tiles on photos over 1400 px (`planTiles`). Boxes are de-duplicated, then up to 6 plates (biggest first) are cropped from the full-resolution bitmap with 35% padding, longest side at most 1280 px, JPEG 0.9. Each crop goes to `/api/recognize/plate/local` (2 at a time, `settlePool`). `ownReads` keeps the reads of the crop's own plate (a neighbour's plate has its own crop), `toPhotoBoxes` maps boxes back to fractions of the photo so outlines and plate groups (see "Photo search: plate groups") work unchanged, and `mergeReads` drops a plate that two crops both saw.
- **Fallback = the old path** (`shrinkImage` + one upload): no Worker / `createImageBitmap`, detector not ready within 4 s (a slow link still downloading the 7 MB model; it keeps loading for the next photo), undecodable file, nothing detected, or no crop read. A 429 / 503 from the crop requests is rethrown instead (the full photo would hit it too). VIN photos are untouched.
- **Only on a slow link** (`shouldUploadCrops` / `isFastConnection`, `navigator.connection`): wifi / ethernet, or a 4g link with `downlink` of 10+ Mbps, keeps the old whole-photo upload. Anything slower, Data Saver, or a browser without the API (Safari, Firefox) uses the crops. Limits: Chromium caps `downlink` at 10 and `effectiveType` never says "5g", so "fast" can only mean "10+"; the values are the browser's estimate, not a measurement of this upload. A real speed probe was not built.
- **Preload:** `preloadPlateDetector` runs on hover/focus of the photo and camera buttons (skipped on a fast link, where the model is not used), so the model is not fetched for visitors who never use photos. The worker is terminated after 60 s idle.
- **Server:** unchanged. A crop under 768 px is not tiled by `services/alpr/app.py` (`MIN_TILED_SIDE`) and is upscaled once if nothing reads.
- **Tests:** `photo-crops-helpers.test.ts` (tiles, de-dupe, padding, own-plate pick, box mapping, merge, pool). The worker/canvas part has no unit test (jsdom has no `createImageBitmap`).
- **Not verified (at build time):** no timing on a phone or throttled 4G, and `services/alpr/eval` was not re-run with crops. Recall risk: a small plate the on-device detector misses is no longer found by the server's finer tiling when another plate was found. Check both before relying on it, comparing accuracy with `services/alpr/eval/run5.txt`.

### Measured (2026-10-29, desktop Chrome via devtools, real API + ALPR container)

- **Method:** the detector only runs in a browser, so the 90 `services/alpr/eval/images` photos were run in a page (served by Vite `/@fs/`): `detectPlateCrops` + the real `/api/recognize/plate/local` per crop (`ownReads`/`mergeReads` as in the hook) vs `shrinkImage` + one upload, same API, 2.1 s apart (30/min limit). Only 3 photos are in `labels.csv`, so the comparison is crops vs whole photo, not vs ground truth. No fallback to the whole photo was triggered by the detector (0/90 unavailable).
- **Upload size:** whole photo 1048 KB on average, crops 40 KB (median 15 KB, max 482 KB). Detection 0.77 s on average on a desktop (0.12-0.15 s for small images, ~0.9-1.5 s for 12 MP phone photos; a phone will be slower).
- **Time, emulated 4G (3 phone photos, detect + upload both counted):** Fast 4G (1.5 Mbps up) crops 1.2-1.9 s vs whole 10.6-15.2 s; Slow 4G (750 kbps up) crops 1.7-5.6 s vs whole 20-29 s. The saving is the upload; break-even is only where the uplink is fast (the `isFastConnection` cut-off keeps those on the old path). First detect after a model reload under throttling was slower (3.5 s).
- **Recall vs the whole-photo path:** confident reads (score >= 0.9) present in the whole-photo result but missing from crops: **15 in 10 photos** (e.g. `20250619_180242.jpg` 3 of 4 plates, `20150819_185238.jpg` 2, `20241103_135726.jpg` 1, `20200614_143446.jpg` 1). Crops found 2 reads the whole-photo path did not. Four photos (`IMG_20140814_192808`, `IMG_20170122_122658`, `IMG_20171229_174853`, `imz-ural_m-67-36…webp` - a labelled one) gave no crop read at all; those fall back to the whole photo in the app, so they cost time, not the plate. The misses are small or distant plates the on-device detector does not box (it also boxed false positives: 5 of 6 crops of `20250619_180242.jpg` returned 404).
- **UI (multi-plate photo, `20250619_180242.jpg`, default Chrome link):** crops path used, outline drawn on the right plate, navigated to it; only 1 plate was found where the whole-photo path finds 4. `IMG_5763.jpg` with `navigator.connection` faked as wifi/10 Mbps: one 2.3 MB whole-photo upload, no detector fetch. A 429 on the crops was not exercised.
- **Advanced search cache: was not working, fixed.** First timings showed no cache effect (same query 2.2-3.4 s every time, page 2 / re-sort the same). Not a stale process: after a clean restart the cache _hit_ (key found) but `await entry.rows` still took ~1.9 s. `fetchMatches` returns a Drizzle query builder, a lazy thenable that **re-executes on every `await`**, so the cache stored a query, not its result. Fix: `rows: Promise.resolve(this.fetchMatches(where))` runs it once. The unit test mock returned a plain `Promise`, which is why it passed; it now returns a lazy thenable and asserts the query _ran_ once (`runs`), not just was built.
- **Re-timed after the fix** (`/api/search?brand=AUDI&model=A6`, localhost, 10k rows): first call 2.3 s, then page 2 / `page=3&pageSize=20` / `sort=plate` / `sort=makeYear&dir=desc` / the same query again 0.21-0.22 s each (of which ~0.2 s is localhost connect on this machine, the rest is ~10 ms). Sort keys are `SEARCH_SORT_KEYS` (`makeYear`, not `year`).
- **Dev gotcha:** `tsx watch` restarts on a file edit can fail with `EADDRINUSE` and leave the _old_ process serving, so timings after an edit may be from stale code; kill the listener on :3000 and start again.

## Photo search: upload shrink size (2026-10-29) - kept at 4608

- **Method:** `SHRINK_MAX=<n> node services/alpr/scripts/eval.mjs --shrink` over the 90 eval photos (q85), confident (score >= 0.9) original reads missing after the shrink, vs `eval/results.json`.
- **Result:** max 2560 loses **7** confident reads, max 4608 (the web `MAX_DIMENSION` in `apps/web/src/lib/image.ts`) loses **1** (`18 Апр 2015 г_ 11_35_09.jpeg`, `BC6531AH`; the other differences are low-score noise). A smaller upload costs plates, so `MAX_DIMENSION` stays 4608. Do not lower it without a recall check; 3200 (the eval default) was not run.
- **Off the main thread (done):** `shrinkImage` runs in `lib/image.worker.ts` (one-shot worker, `OffscreenCanvas.convertToBlob`; the shared decode/scale/encode lives in `lib/image-encode.ts`). Falls back to the main thread without Worker/OffscreenCanvas, then to the original file if undecodable. Same size and quality as before, so recall is unchanged. Checked in Chrome on a 4.5 MB photo: 288 ms, main-thread stall 1 ms, valid 3000x4000 JPEG of 1.6 MB.
- **Navigate on the plate string:** nothing to gain, the server answers with one JSON and `onSuccess` navigates immediately.

## Advanced search: brand + model via the rollups (2026-10-29)

- **Measured** (`EXPLAIN (ANALYZE, BUFFERS)`, 16.7M rows, `brand=AUDI&model=A6`): `brand ILIKE '%AUDI%' AND model ILIKE '%A6%'` took ~1.8 s. A 2-character model has almost no trigram selectivity: `ix_current_reg_model_trgm` returned **1.55M** candidates (1.2 s, 36k page reads), the BitmapAnd with the brand trigram (467k) left 552k rechecked rows and a lossy heap scan of 25k blocks. The 10k `LIMIT` does not help a bitmap plan.
- **Why not exact / a new index:** `brand = 'AUDI' AND model = 'A6'` is 4 ms but returns 90 143 rows instead of 124 406: 34k real A6s are stored under spelling variants (`AUDI  A6`, `A6 ALLROAD`, `A6 AVANT 2.5 TDI`...). Dropping them is a lost-vehicle regression. A `upper()` expression index only helps the exact case.
- **What:** when both brand and model are given, `search.service.ts` (`nameConditions`) resolves every matching spelling from `stats_by_brand` / `stats_by_model` (`ILIKE`, 14 + 25 ms, 195 brand and 126 model spellings here) and filters `brand IN (...) AND model IN (...)`, served by the existing `ix_current_reg_brand_model` btree. Identical match set (the rollups hold every distinct value of `current_registration`: 0 missing, checked), no migration. Over 1000 spellings on either side, or either filter alone, it keeps the substring `ILIKE`. An empty spelling list becomes `false`.
- **Result:** first call 2.3 s -> 0.37 s on the live API; with `yearFrom=2020&yearTo=2021` 3.6 s -> 1.1 s. Cached pages stay ~0.2 s.
- **Limit:** the rollups are refreshed with the registry (`refreshStats`); a new spelling is invisible to a brand + model search until then, same as the suggestions.
- **Left:** brand + model + year/colour still spends ~1 s in a lossy bitmap heap scan (year bitmap AND brand/model bitmap, 1M rechecked rows). A composite `(brand, model, make_year)` index would remove it but costs a big build and disk on the 8.8 GB table - only if that combination proves common.
- **Tests:** `search.service.test.ts` (spelling lookup + one registry query, empty list).

## Advanced search legend and icons, news page, page width, traced silhouettes (2026-10-29, docs sync)

- **Advanced search (`AdvancedSearchRoute.tsx`):** result rows show the brand logo (also beside the Make input), kind pictogram, body icon, colour, fuel, region flag and the registration-status icon before the status text; the Colour / Kind / Fuel / Status labels show the selected value's icon at a fixed height and the status dropdown options carry theirs. A collapsible **Legend** lists colours, fuels, kinds, purposes, statuses and body types. The sort-direction button reads "A-Z / 0-9" style plus a "?" (`advancedSearch.sort.plate` was missing). API: `searchResultRowSchema` gained `kind`, `body`, `operName`, `operCode`, all `.nullable().optional()` (it is `schemas.ts`, so saved offline data is discarded once).
- **Cache bug (`309fcd9`):** the result cache stored a lazy query, not its rows, so it never saved work; it now stores the awaited rows (see "Photo search: upload shrink size" for timings).
- **News (`NewsRoute.tsx`, `lib/news.ts`):** title, updated-at and reset/sort/search buttons share one wrapping row; `NEWS_SOURCE_GROUPS` carry a hue per outlet (`newsTagColor`, `newsGroupOfSource`); source chips are tinted with a checkmark when selected, `NewsCard` has a matching left accent and a tinted domain; page / filter loading shows skeleton rows instead of dimmed stale items.
- **Page width:** every route page uses `max-w-6xl`; the floating scroll buttons (`ScrollButtons.tsx`) follow the page content edge.
- **Photo search (`7bfb74c`):** whole photo again, status line while reading, slow-link hint after 8 s; `shrinkImage` runs in `lib/image.worker.ts` (details above).
- **Side silhouettes traced from real photos (`silhouettes.ts` `SIDE_PATHS`):** sedan, hatch, wagon, coupe, SUV, MPV, van and pickup outlines were traced from side-on photos (flipped to face front-right) and the glass, door seams, lamps and mirrors regenerated to fit; motorcycle, bus and truck stay hand-drawn. Only simplified outlines are kept, no photo is shown or stored. The About drawings line says so (it no longer claims "all hand drawn"). Which photos were traced is not recorded; if a licence question comes up, redraw the outlines from catalogue dimensions instead.
- **Pickup examples (`body-types/content.ts`):** Toyota Hilux, Ford Ranger and VW Amarok added (L 200 and Navara stay, no size data).
- **Docs/About:** release log 2026-10-29 gained four items (`latest.ts` unchanged, same day); About feature lines for advanced search, news and drawings updated; no new data source was added today, so `SOURCES` is unchanged. `CLAUDE.md` trimmed (pins moved to `PLAN.md`).

## Discovery/SEO: purge, Step 1 check, page share cards, IndexNow (2026-10-30)

- **Purge:** `deploy-api.yml` purges `/robots.txt` and `/sitemap.xml` (exact URLs, any plan) before the `/og/` prefix purge.
- **Catalog Step 1 check** (read-only SQL, 24.7M rows): top 300 raw pairs fold into 181 canonical keys; five defects and two decisions
  (Lanos one page, Prado separate) are recorded in `docs/catalog-plan.md` "Step 1 check results". MVP about 2 days, full about 4.
- **Page share cards:** `GET /og/page/<slug>.png` (`og.controller.ts` `pageCard`, `buildPageCardSvg` / `pageCardHeadline` in `og-card.ts`,
  slugs in `page-card.ts`). Headline = title before the first colon (68 px, 26 chars/line; over 50 chars: 56 px, 30 chars/line; two lines
  max), description two lines of 54 chars. Every static page except `/` uses it as `og:image`; unknown slug = 404; same font-less
  no-cache rule as plate cards. `/read/extremes` ua title shortened to fit.
- **IndexNow:** key constant in `apps/api/src/spa/indexnow.ts` (now `spa/seo/`) (public by design, no env var), served at `/<key>.txt` by `SeoController`;
  `deploy-api.yml` POSTs all sitemap `<loc>` to `api.indexnow.org` after each api deploy (best-effort).
- **Not touched on purpose:** `releases.ts` / About (infrastructure and link previews, nothing a user sees in the app).

## Share links `/go/<alias>` and `/share` page (2026-10-30)

- Five alias URLs with their own link previews that redirect client-side to the home page and pulse the matching search entry; a public `/share` page lists them with copy buttons, language switch and `src` tag. Conventions: `docs/features-reference.md` "Share links".
- Chosen over server redirects because scrapers follow 301/302 and would show the home preview; the alias is `noindex` and kept out of the sitemap.

## Model catalog MVP: `/cars/:make/:model` (2026-10-30)

Design: `docs/catalog-plan.md`, conventions: `docs/features-reference.md` "Model catalog". Built in five steps:

1. **`catalogSlugs`** (`packages/shared/src/catalogKey.ts`, 11 tests): fixes the five Step 1 defects. Make from `modelFamily().brand` with Lanos always `zaz/lanos`; the prefix fold also runs on the
   `wikiSearchName` pass-through; Prado kept apart via the known set; the real-model list is injected (shared cannot read `scripts/`), so the UK bias is fixed in the build (Vauxhall to Opel, plus VehiclesDB and
   `model_generations`); non-cars are excluded by building from passenger cars only.
2. **Data** (migration 0081, `catalog-build.ts`, `catalog-taxonomy.ts`, `catalog-overrides.csv`): real DB (24,721,694 rows, only `catalog_*` written): 15,769 passenger pairs -> 13,885 aliased -> 1,697 pages (300 indexable),
   109 makes, about 3 min. The first build left variant pages (`landcruiser200`, `landcruiserprado150`, `prado`, `sprinter313cdi`, `chevrolet/niva`, `chevrolet/nubira`, `focuscmax`) because VehiclesDB lists them as models; fixed with
   `fold` overrides (and `name` overrides for wrong display names), not by changing the fold rule.
3. **API**: `/api/catalog/:make/:model` (in-memory taxonomy, `LOOKUP_CACHE`, throttle, public OpenAPI prefix), SPA meta + injected `#root` block, thin pages `noindex`, edge-friendly HTML cache header.
4. **Web**: `CatalogModelRoute`, `CatalogStatsSection`, `ModelSections` (model-only `LazySection`s), i18n ua/ru/en, About feature, `releases.ts` (2026-10-30, `new`).
5. **Sitemap**: `/sitemap.xml` index + `/sitemap-pages.xml` + `/sitemap-cars.xml` (900 URLs = 300 pages x 3 languages); card `/og/page/cars--make--model.png`; deploy purge and IndexNow read the child sitemaps.

Checked: shared, api (270) and web (511) tests, `tsc` in shared/api/web, curl of `/api/catalog/bmw/x5` (200 + cache header), 404 for an unknown model, 400 for an invalid slug, the index and the 900-URL cars sitemap against the dev API.
**Entry points (2026-10-30, follow-up block 1):** plate card make/model text, the VIN card chip row and the `/stats` top-model board link to the model page through `GET /api/catalog/lookup` (alias map first, then plain slugs; null = no link). Checked: `tsc` api/web, curl for `BMW X5`, `TOYOTA LAND CRUISER PRADO`, an unknown brand (`page: null`) and a missing `model` (400).
**Hubs and breadcrumbs (2026-10-30, follow-up block 2):** `/cars` and `/cars/:make` (API `makes` + `:make`, SPA meta, injected blocks, cards, sitemap-cars lists the 43 indexable makes before the 300 models, `BreadcrumbList` JSON-LD on all three levels, sibling chips, "Browse by make" in `QuickLinks`). Checked: `tsc` api/web, vitest (1619), curl of `/cars`, `/cars/bmw`, `/cars/bmw/x5?lang=en` (title, canonical, JSON-LD, block), 404 for an unknown make.
**Variant chips (2026-10-30, follow-up block 3):** `ModelVariants` = year, generation, fuel and body chips over `ModelSections` (local state, defaults to the typical car; pure rules in `ModelVariants.helpers.ts`, 7 tests). Checked: `tsc`, vitest.
**Rollout 2026-10-30:** deployed (PRs #75, #76). First build on the VPS: `run-ingest.sh catalog` (the VPS has no pnpm; new manual `catalog` job in `scripts/src/jobs.ts`), 1,689 `catalog_model` rows, 300 indexable, about 10 min there (the one grouping-sets scan; the 3 min figure is a dev machine). The API holds the catalog in memory for an hour, so a build run before the API starts or reloads shows an empty `/sitemap-cars.xml` until then. Cloudflare: "Cache model lookups" extended with `starts_with(... "/api/catalog/")`, new rule "Cache catalog pages" for `/cars/`; MISS then HIT confirmed for `/api/catalog/bmw/x5`, `/cars/bmw/x5` and `?lang=en`.
**Browser-checked on prod** (Chrome, desktop light 1280 px, mobile dark 390 px): `/cars/bmw/x5` renders, no page-level horizontal overflow, `<h1>` inside `#root` in view-source, collapsed lazy sections, no plate field, no console errors. Spot-checks passat, zaz/lanos, toyota/landcruiserprado return 200 with `<h1>`, title and canonical; `mazda/xedos6` (1,667 cars) has `noindex, follow`; an unknown model (`bmw/z8`) returns the SPA shell with `noindex` and the API 404. Found: a browser with the previous service worker shows the **home page** at `/cars/...` until the new version is installed (the cached shell has no such route; unregistering the worker fixed it), and fuel/body/colour values are the raw Ukrainian registry words on the English page. Not checked: dark desktop, light mobile. **Fixed afterwards (not yet deployed):** the English/Russian page and block showed raw Ukrainian fuel/body/colour words and regions, so (regions moved to shared `regionLabels.ts`) `registryLabels.ts` (shared) now localizes them for the page, the summary sentence and the server block, merging `СЕДАН` + `СЕДАН-B`; the old-service-worker home page and the client tab title ("Cars UA - BMW X5", same as plate pages) were left as they are. **Owner to do:** Search Console / Bing resubmit, Phase 0, hit-ratio check after 2 weeks.
**Prod verification and fixes (2026-10-30, evening):** checked on prod with curl and Chrome. MISS then HIT for `/cars/bmw`, `/api/catalog/makes` and (after the rule fix) `/cars`; `sitemap-cars.xml` 1,029 URLs, read by Search Console; plate (`ВС6743РН` to `/cars/kia/ceed`) and VIN (`3MZBN1V32JM232372` to `/cars/mazda/mazda3`) links, `/stats` links and "Browse by make" work. Found and fixed: (1) the "Cache catalog pages" rule did not match `/cars` (no trailing slash); (2) Cloudflare held 3-hour-old catalog HTML after the deploy (old asset names, raw labels, no breadcrumb), so `deploy-api.yml` now also purges the `<host>/cars` and `<host>/api/catalog/` prefixes; (3) `CatalogService.byYear` wrapped the stored `{ byYear }` object a second time, so every model returned empty generation stats (data was fine, no rebuild needed); (4) the catalog job takes about 15 min on the real registry with the year pass (not 3 or 10). Block 5 extras: `Car` JSON-LD (`catalogCarJsonLd`), the typical engine size / power line in the injected block (ua/ru/en), the empty-catalog retry (`EMPTY_RELOAD_MS`), and `name` overrides for the display names that repeated the make or were all caps (scan of the 40 biggest makes: Mazda 2/3/5/6, Multivan T5/T6, Kombi T6, Megane Scenic, UAZ Patriot; they show after `run-ingest.sh catalog`). The scan of the other 69 makes added Mini Cooper SD/D, MG 4, JAC iEV S4, Polestar 2, DS 3, Jetour T2, Changan CS55 Plus, and `honda/ciimomnv` is named "Ciimo M-NV" (4,300 Chinese-market EVs from the folded spelling "CIIMO M-NV"; the name is inferred from the data, not stated by the registry). Left as is: the KrAZ truck codes (`srhsp5`, `ydct52`), which are real designations. Checked: `tsc`, API vitest (291 passed). **Owner to do:** Search Console "Pages" check in about 2 weeks (Bing sitemaps were imported from Search Console and read: 3 sitemaps, about 1.1K URLs, no errors).
**End of day 2026-10-30:** the second `catalog` run timed out at 20 min (nothing written, old catalog kept), so the job timeout became 60 min; the third run finished `ok` in 13 min and the api picked the names up on its hourly reload (a stale `api-blue` was started by hand by mistake and stopped again within a minute, see `docs/deploy.md`). After the prefix purge all 13 spot-checked renamed pages (Mazda 3/6, Multivan T6, Megane Scenic, Patriot, Mini Cooper SD, MG 4, iEV S4, Polestar 2, DS 3, Jetour T2, CS55 Plus, Ciimo M-NV) read correctly with fresh HTML. What is left: `docs/catalog-plan.md` "Done and left".

## Size drawing, VIN fallbacks, section share text, catalog polish (2026-10-30, docs sync)

- **Size drawing:** blueprint style is the default (`useUiStore.blueprintEnabled`, `localStorage` `carplates.blueprint`); Blueprint / Colour tabs, "Save image" PNG (`size/export-schema.ts`) and a front view (`SizeCarFront.tsx`). Conventions: `docs/features-reference.md` "Blueprint style".
- **VIN:** EU model fallback from the 4th character (`lookupVdsModel`, `packages/shared/src/vds.ts`, source `vds`: registry > vds > wmi); a US importer name is swapped for the prefix maker outside North America; the curated plant country beats vPIC's importer address (U5Y = SK). Verification links gained Historia Pojazdu (gov.pl); the auction section gained a "History in the country of origin" block for J / KL-KR / L VINs (Car VX, Checkcar.vin, China Vehicle History; link-out through the copy-and-paste modal, no VIN-in-URL search exists).
- **Share:** `?section=<id>` links get a section title and description (`SECTION_TEXT`, `spa-text.ts`); `/go/` share page and a Share button on the home page.
- **Catalog:** per-generation car counts and stats, sidebar link, table-style model list with search, localized fuel/body/colour/regions, a retry after a minute when the catalog loads empty.
- **Docs/About:** release log 2026-10-30 gained three items (`latest.ts` unchanged, same day); About gained sources CarVX, Checkcar.vin, China Vehicle History, Historia Pojazdu and extended feature lines; the duplicated `about.feature.share` key (second one lost in JSON) became `sharecard`.

## Compare two vehicles, phase 1 (2026-10-30)

`/compare?a=…&b=…`: two slots, each a plate, a VIN or a catalog model ref, resolved to one `CompareCar` and compared in a mirrored table built from the existing row definitions (`SPEC_ROWS`, `computeVehicleSize`, `valueEstimate` / `ukrPrice`, Euro NCAP / NHTSA, recalls, MOT, catalog stats). Rows neither car has are pruned after each group's queries settle (footer counts them), one-sided gaps show "-", "this exact car" registry data is a separate labelled group, `person` is never read, and the better side is marked only where unambiguous. "Compare" chip on the plate card, VIN card and model page; swap and "differences only" controls; per-row "?" explainers reuse the RDW ones. Conventions: `features-reference.md` "Compare two vehicles". Open: phase 2 visuals (radars, bars, curves, size overlay, generated sentences), phase 3 export, phase 4 tray / suggestions / saved / indexable pairs.

## Compare two vehicles, phase 2 rest and phase 4 client side (2026-10-30)

Phase 2: ranges (dumbbells), Euro NCAP / NHTSA stars, CO2 on the card scale, NL price and UK MOT curves, generations Gantt, parking and garage verdicts, size overlay PNG. Phase 4: compare tray on the catalog pages, slot B suggestions, saved comparisons in IndexedDB. Files: `components/compare/extras.ts`, `CompareRanges.tsx`, `CompareCurves.tsx`, `suggestions.ts`, `CompareSuggestions.tsx`, `CompareTray.tsx`, `CompareSaved.tsx`, `store/compare-tray-store.ts`, `lib/compare-db.ts`, `compare.*` / `section.about.compare.*` strings (ua/ru/en). Left: depreciation and registrations curves, pills for the other four safety programmes, tray buttons beyond the catalog, indexable pairs, `GET /api/compare`, `/read` embeds, the new blocks in the export.

## Compare two vehicles, phase 3 export (2026-10-30)

A "Save comparison" menu on `/compare` (clipboard, txt, md, csv, docx, pdf) built from the rows on screen: biggest differences, one table per group (better side marked, scope label "this car" / "typical for the model"), notes (hidden rows, footnote), sources that actually contributed, and the shareable link. "Differences only" carries into the export. Files: `lib/export-compare.ts` (+ test), `components/compare/CompareExportButton.tsx`, `components/use-compare-export-actions.ts`, `compare.export.*` (ua/ru/en). Left: radar and size-overlay pictures as `chart` sections for docx / pdf.

## Compare two vehicles, phase 2 visuals and slot editing (2026-10-30)

Visual blocks above the table, shown once all groups have loaded (skeleton while loading, no layout shift): per-car "main differences" lists (top 5 measures where that car is larger, `visuals.ts` `buildHighlights`) and zero-based mirrored bars (`buildBars`, shared `SIDE_COLOR`); four radars (`radar.ts`, performance, practicality, economy and cost, safety) on fixed absolute scales reused from `SPEC_ROWS`, less-is-better axes flipped, an axis only where both cars have a value, bars under 3 axes, hidden for different vehicle kinds, data table per radar (open by default); RDW fuel, body and colour as stacked share bars (`shares.ts`); size overlay at true scale on a metre grid (`size-overlay.ts`, `CompareSize`): views side / top / front / all, layouts side by side, overlay, stacked, in place (draggable divider, pointer + range slider), regular and blueprint styles, lighter A/B tokens inside `.blueprint`. Every block has an anchor and a link button (`compare-share.ts`) carrying both cars, language and tab state; opening it restores tabs and scrolls to the block. Each top heading has a "?" explanation (`section.about.compare.*`), "Read" guide pills per group (`guides.ts`, each article once), a Compare chip in the Size section of plate and VIN pages, and a slot can be edited (make, model, year, fuel) through the prefilled model picker. Open: curves, Gantt, dumbbells, verdicts, PNG save, phases 3-4 (see `compare-plan.md`).

**Ranges redesign (2026-10-30).** `CompareRanges.tsx` `Dumbbells`: one neutral track per measure with both cars on it (car 1 range on the upper half and ▼ median above, car 2 on the lower half and ▲ below, like the CO2 scale), legend line and one `min · median · max` text line per car under it. `buildDumbbells` (`extras.ts`) now gives every axis `axisMin: 0` and a max shared by all measures with the same `unitKey`, because per-row auto axes put the lines left/centre/right for no readable reason. Trade-off: narrow-spread measures (dB) sit in a small stretch at the right; segments have a 4px minimum width. `compare.ranges.note` (ua/ru/en) rewritten as a how-to-read text. Follow-ups done: towing limits are their own axis group (`TOW_KEYS`), and a row whose two cars together span < 15% of the group axis is zoomed (axis cut to their values with 15% margin, `Dumbbell.zoomed`, "zoom" marker with a tooltip, note text extended in ua/ru/en). Checked in the browser (dark and light, 390px).

**Generations timeline and chart fixes (2026-10-30).** The generations block is no longer an SVG Gantt: `GenerationTimeline` (`CompareCurves.tsx`) renders one newest-first `Timeline` per car (years, code or label, a "compared car" chip and a filled dot on the car's own generation, `TimelineItem.highlight`), the same look as the registration history; `buildGantt` still supplies the data. The price curve's y-axis label was clipped (`€84,800` in a 44px margin), `BOX.left` is now 60. About: `about.feature.compare` rewritten to cover phases 2-4, new source Plate Recognizer (`about.source.plateRecognizer`, optional cloud plate reading), `releases.ts` 2026-10-30 gained the export / saved / tray and the visuals entries.

## Contact page and footer copyright (2026-10-31)

Footer `© {year} carsua.app` on every route linking to the new `/contact` page: who makes the site, "order a new app" offer, a contact form and a link to `/discuss`. The form mails the owner's private `CONTACT_TO` inbox through Resend with the sender as Reply-To, so no personal address is published; signed-in users send directly, anonymous senders pass Turnstile and confirm their address with an emailed code (`contact` challenge purpose); one message per sender per 10 minutes, per-IP throttle, max 2 links, honeypot, nothing stored; recipient falls back to `MAIL_REPLY_TO`. About (feature + Resend source text), privacy copy and the legal pages' contact line updated; release entry added. Conventions in `docs/features-reference.md` "Contact page".

## Garpun wanted plates and SETAM auction lots: data, API, card, `/auctions` (2026-10-31, plan steps 1-7a)

Two new data.gov.ua feeds (CC BY), plan and handoff notes in `docs/garpun-auctions-plan.md`.

- **Garpun (National Police, wanted licence plates):** `registry.wanted_plates` (migration 0083, 20 174 plates, only 41 overlap with the vehicle list: different facts, both kept), `pnpm ingest:wanted-plates` (CKAN `package_show` -> JSON, Zod rows, `--dry-run` / `--file`, min-rows guard), own daily job 04:45, own refresh / tracked-since dates. `GET /api/wanted` adds `plates[]` + `plateWanted` (optional fields in `packages/shared/src/wanted.ts`), the wanted card shows an amber "Garpun" chip and a note that a wanted plate is not proof of theft. The feed has no reason field and no history before our first run; `wanted_plates` is in `backup.sh` `IRREPLACEABLE`.
- **SETAM lots (seized and confiscated property):** `registry.auction_lots` (migration 0084, `lot_no` PK, 16 866 distinct car / truck lots; the monthly CSVs repeat a lot as its status changes), `pnpm ingest:auctions` (daily job 04:55 reads the newest 2 files, `--all` = backfill ~1 min; files ordered by CKAN `last_modified`, header-name-driven parser tolerant of the `Проовадження` typo). `scripts/src/auctions-parse.ts` extracts plate (`normalizePlate`), VIN (look-alike folding, `isVin`) and make (curated `MAKES` table) from the free-text title; the winner column is never read. Re-ingestable, so not in seed CSVs or `backup.sh`. Sold = `sale_price IS NOT NULL`.
- **API + card:** `GET /api/auctions` per plate / VIN (all lots newest first, sold highlighted, contract in `packages/shared/src/auctions.ts`), "Ukrainian auctions" card section (`UaAuctionCheck`, `components/ua-auctions/*`, share id `ua-auctions`) with status banner, currency switch, timeline + price chart, "From auction" chip, a short history of the auctions and world practice, lot number linking to the SETAM filter page.
- **`/auctions` page (7a):** `GET /api/auctions/stats` + `/lots` (rollup cache), breakdown by region / make / year / month, filters (make, region, status, outcome, price, sort, page, all in the URL), "new lots open for bids" block; in `llms.txt`, sitemap, `STATIC_PAGES`.
- **Verified:** locally against the real registry, API by plate and VIN, browser, tests green. Post-deploy checklist: `docs/garpun-auctions-plan.md` "After the deploy". Skipped: a direct lot link and a SETAM scrape (SETAM terms forbid automated copying).

## Garpun tab on /wanted, auction stats cards and catalog auction line (2026-10-31)

- **Garpun tab (plan step 7b):** `GET /api/wanted/stats` gained an optional `plates` block (`wantedPlatesStatsSchema` in `packages/shared/src/wanted.ts`): summary, by seizure year, by region, by police unit (top 100) from `registry.wanted_plates`. `/wanted?src=plates` shows it (`WantedPlatesPanel`): amber note that a wanted plate is not proof, cards, year chart, region table / map, unit table. Verified in the browser (20 174 plates, Luhansk 10 458, no console errors); tests in `wanted-stats.service.test.ts` and `helpers.test.ts`.
- **Step 10a:** `/auctions` cards: sold share, total sales, re-listed proceedings (2 765 locally, from `relistedProceedings`). **10b:** "At Ukrainian auctions" line on make and model catalog pages (`CatalogAuctionLine`, Toyota: 366 lots, 140 sold, median 229 101 UAH). **10c:** the open-lots block already existed on `/auctions` (step 7a); the home / wanted placement is not done.
- **Follow-ups:** Garpun tab got a recent-plates list (`plates.recent`, links to the plate cards); the feed has no "reason wanted" field, so none is shown. Both `/wanted` tabs open with an explainer, and switching tabs slides the content in from its side (`animate-tab-from-*` in `global.css`).
- Reused `/api/auctions/stats`, so no new endpoint and no new Cloudflare rule: the existing manual item still applies (add `/api/auctions/stats` to the live cache rule, text in `docs/deploy.md`).

## Read guide /read/auctions (2026-10-31, plan step 9)

- New guide `apps/web/src/routes/read/auctions/` (`AuctionsGuideRoute`, `AuctionsGuideSections`, prose in `content.ts`): lot, our numbers (`auctionStatsQuery`), how to take part, world practice, history, checks, sources. Route in `App.tsx`, `ROUTE_TITLE_KEYS`, `STATIC_PAGES` ua/ru/en, `GUIDE_PATHS` / `GUIDE_META` (`AUCTIONS_GUIDE_PATH`), `ARTICLES`, sitemap test, `nav.readAuctions`; linked from the `UaAuctionCheck` card section. Deposit sizes, steps and deadlines are deliberately NOT quoted (SETAM pages did not yield them; the copy points to the Procedure z1301-16 and the lot page). SETAM terms (clauses 10-11) forbid automated copying beyond browser-like use, so no scrape; the lot link stays the filter URL. Banner: `assets-src/read/auctions.webp` (Fooocus image of 2026-10-29), built with `pnpm --filter scripts build:read-images`; 375 px checked; About text mentions the guide; Copart / IAA 1982 verified on referenceforbusiness.com.

## Auction price check and owner-history markers (2026-10-31)

- **10d:** `priceCheck` on `GET /api/auctions` (newest sold lot vs median of other sold lots of the same make + model [+ year], at least 3 peers) and the `UaAuctionPriceCheck` line; **10e:** "At auction" markers (sold lots + newest lot) in `RegistrationTimeline` via `auctionKeys`. Verified locally: АС4358ЕІ (VW Caddy sold 45 375 vs median 145 151 of 20 = -69 %), ВІ5652АМ (ВАЗ 2101, -7 %), ОО0780АВ (unique G 400 D, no line). Details in `docs/features-reference.md`.

## RU/BY/Baltic data and СТО research (2026-10-31)

Question: are there free sources for ex-USSR/Russian cars, Baltic registry data (imports) and repair data for service stations (СТО)? Result: no new source worth building; one small change shipped.

- **cats.parts** (checked on the front page only, no VPN needed): Russian shop + parts catalog for **BMW and Mini only** (~730,000 records, ~6,100 models, since 1928). No API, no open data, no VIN decoder, no repair info, no named data source, no licence. Almost certainly a resold factory EPC; scraping gives BMW only plus legal risk.
- **Russia / Belarus:** no free open dataset or API for VAZ, GAZ, UAZ, Lada. Free catalogs (7zap.com with VIN decoder; ilcats, catcar, epcdata from memory, unchecked) are browse-only, no documented API or bulk download, scraping = terms risk. Russian developers use TecDoc or paid "CARS&PARTS". Nothing found for Belarus. Russian GIBDD open data believed shut down after 2022 (not verified).
- **Baltic inspection / registry data (none is VIN-keyed):**
  - Latvia: CSDD "Tehniskas apskates" on data.gov.lv, CC0, annual CSVs 2017-2024. Head of the 2024 file read directly: date, make/model string, year, fuel, inspection type, 0/1 flag. **No VIN, no plate** - aggregate stats only. Per-car mileage history exists only in the CSDD app / e-CSDD by plate (no API, Latvia only).
  - Lithuania: TRANSEKSTA inspection dataset (data.gov.lt, weekly, since 2015) - per search results the VIN/plate are **pseudonymized**, plus make, model, year, fuel, mileage. Regitra says plate/VIN data cannot be published (GDPR). Only model-level averages possible. data.gov.lt blocked our fetches (500/403): columns unverified.
  - Estonia: Transpordiamet "Soidukite staatused Eestis" (andmed.eesti.ee, monthly CSVs since 2020, split by category). Spec marks VIN and plate as not public; columns unverified. Model-level counts only.
  - Decision: no per-car feature. Paid reports (carVertical, AutoDNA) stay as link-outs in the Auction history section. RDW (NL) remains the only strong free source for EU imports. Possible later: model-level mileage/failure stats for the model catalog.
- **СТО repair data:** nothing free, open and complete. NHTSA recalls/complaints/TSBs free (US models); Open Labor Project (community labor times, torque, fluids, DTC; public API paid, licence unverified); MOTOR (paid, API/bulk); TecDoc (paid, standard for OEM numbers/analogs/fitment in Europe and Ukraine; cheapest via resellers, gray zone); Autodata/Haynes Pro/ALLDATA (paid, labor times and torque); CarMD/CarsXE (small free tiers); generic OBD-II DTC code lists are plentiful and open.
- **Shipped:** recalls on the VIN page - `VinTypicalData` mounts `RdwRecalls` (EU RDW, US NHTSA, CA + NHTSA complaints) for the VIN's typical make/model/year, `LazySection` id `recalls`. NHTSA has no per-VIN recall API, so it stays model-year level. Notes in `docs/features-reference.md` "VIN page"; release note in `packages/shared/src/releases.ts` (`improved`).
- **Not started:** generic OBD DTC lookup page (open code lists; would need a new public route: `ROUTE_TITLE_KEYS`, `STATIC_PAGES` ua/ru/en, `@Throttle` if enumerable).

## Home blocks, brand line, quiz full screen (2026-10-31) ✅

- **Home page:** recent Garpun plates (`HomeWantedSection`) and the newest auction lots (`HomeAuctionsSection`). Conventions in `docs/features-reference.md` "Home page blocks and brand line".
- **Brand line:** slogan + "Free, no ads, open data" notice (`app.free`) in the layout, search page, `index.html` and `spa-text.ts`.
- **Quizzes:** full-screen button in `PlayRoute`.
- **Catalog:** cross links between the cars catalog and advanced search.
- **Docs/About:** About features (recalls on VIN, home blocks, full screen) and releases updated; planning docs added: `docs/road-safety-plan.md`, `docs/prozorro-sale-auctions-plan.md`.

## Road crash statistics page `/road-safety` (2026-11-01) ✅

- **Route:** `/road-safety` (`/safety` is the vehicle crash-ratings page), sidebar link, `ROUTE_TITLE_KEYS`, `STATIC_PAGES` ua/ru/en (indexed, in the sitemap). Web code in `apps/web/src/routes/road-safety/`; data from `GET /api/road-safety/*` (plan steps 4-5).
- **Page:** year picker (`?year=`, partial years marked "months 1-N"), national totals, region map (reuses `StatsMap`, so geoBoundaries ODbL attribution is the map's own line), top regions by deaths and by deaths per 100k registered cars (fleet = today's registrations, labelled as cars, not drivers), state roads, causes and types, hour and weekday peaks, footnotes (injured/killed only, occupied regions, war-year gaps, not a per-model risk) and the sources line.
- **Lazy:** map, roads, causes and time are `LazySection`s (own chunks and queries). None is shareable by `?section=`, so nothing was added to `SHARE_SECTIONS`.
- **Site plumbing:** About `SOURCES` `patrolPolice` + `irsu` and `about.feature.roadSafety`, `section.about.roadSafety`, release entry 2026-11-01. Hazardous sections (Infrastructure Restoration Agency) are loaded and served by the API; the page shows them as a list and a map (see page extras).
- **Tests:** `road-safety/helpers.test.ts`.
- **Page extras (2026-11-01):** source data strip on top, interesting-cases block, fleet vs deaths / crashes scatter with Pearson r and the regions furthest from their fleet share, hazardous sections with List / Map tabs (kind tabs, region filter, OSM links; `HazardMap` draws region outlines from `StatsMap` geometry plus hazard points with hover details).
- **Plate-card chip (step 8):** `components/RegionCrashChip.tsx` ("Region: N crashes in <year>, rank k of M", deaths rank, links to `/road-safety`), rendered in `ResultCard` after `TopStatBadges`; `regionCrashFact` in `routes/road-safety/helpers.ts`. Online-only (no `offline-cache.ts`), nothing when the region has no row. i18n `result.regionCrashes*`.
- **Refresh cron (step 10):** jobs `dtp-patrol` (monthly, the 5th) and `dtp-hazards` (yearly, 10 Feb) in `scripts/src/jobs.ts`, `ingest.cron`, `run-ingest.sh`, `HC_PING_DTP_*` in `deploy-ingest.yml`; the healthchecks.io checks and GitHub secrets are still to create.

## Source strip and related pages on statistics pages (2026-11-01) ✅

- **Source strip:** shared `components/PageSources.tsx` ("Source data" card: links with notes, plain lines, optional footer) on `/stats`, `/wanted`, `/auctions`, `/fuel`, `/safety`; `/road-safety` `SourceData` now wraps it. Strings `pageSources.*` (ua/ru/en).
- **Cross links:** `components/RelatedPages.tsx` at the bottom of all six pages, driven by `lib/related-pages.ts` (`RELATED_PAGES`, 16 pairs; `RELATED_TARGETS` deep-links the regional map of `/stats` and `/wanted`). Each pair has a number-free hint `related.<from>.<to>` saying what the other page answers.
- **Not done:** live cross-dataset facts (e.g. thefts per 1,000 registered cars by region) would need a new API query.
- **Docs:** `docs/features-reference.md` section, release entry 2026-11-01.

## Road-safety context in `/read/safety` (2026-11-01) ✅

- **Why:** crash tests only mean something next to what happens in real crashes; the article now reads the `/road-safety` data (no new API, rollup or migration).
- **`RoadSection`:** newest-year national crashes / deaths / injured and deaths per 100 crashes; deaths-by-year bars (one `roadSafetyRegionsQuery(year)` per year via `useQueries`, partial years faded and starred, the headline compares the last two full years only); pedestrian and child share of crashes (`crashShare`, null when no region reports the column).
- **`WhySection`:** top 5 crash types and causes as a share of deaths, peak hour and weekday, `TEST_LINKS` (pedestrians, children, collisions, obstacles → what Euro NCAP / IIHS test) and a note that most causes are driver behaviour.
- **Helpers (`read/safety/helpers.ts`, tested):** `changePercent`, `lastTwoFullYears`, `deathsPer100Crashes`, `crashShare`. Copy in `content.ts` (`ROAD_NOTE`, `WHY_NOTE`, `TEST_LINKS`), keys `read.sec.safRoad|safWhy`, `read.safety.*` (ua/ru/en), `SAFETY_LEAD` extended.
- **Not done:** SEO title/description of `/read/safety` in `spa-text.ts` unchanged; ideas left: crash score vs deaths per 100k by region, month seasonality, hazardous sections for the plate's region.
- **Docs:** `docs/features-reference.md` (`/read/safety` paragraph), release entry 2026-11-01.

## Own ALPR: shared-secret auth (2026-11-01)

The ALPR container had no authentication of its own; it was protected only by network isolation (prod: no published port, dev: `127.0.0.1`), so any container on the internal Docker network could call it.

- **Service:** `services/alpr/app.py` `_require_key` dependency on `/recognize` and `/recognize/vin`: 401 unless `x-alpr-key` equals `ALPR_API_KEY` (`hmac.compare_digest`). Unset = open (bare local run). `/healthz` stays open for the container healthcheck.
- **API:** optional `ALPR_API_KEY` in `env.ts`; `local-recognize.service.ts` and `vin-recognize.service.ts` send the header when set.
- **Deploy:** `deploy-api.yml` writes `ALPR_API_KEY` to `api.env` and to a new `env/alpr.env`; `docker-compose.prod.yml` gives only `alpr` that file (`required: false`), so it never sees the api's other secrets. Secret `ALPR_API_KEY` (`openssl rand -hex 24`) documented in `docs/deploy.md`.
- **Rollout order:** deploy api first (writes both files), then ALPR (the recreate picks up the key). Either order is safe: api sends the header regardless, ALPR enforces only once it has the key.
- **Verified in prod (2026-11-01):** a call from inside the container without the key returns 401; `ALPR_API_KEY` is identical in `api.env` and `alpr.env`.

## Games navigation, Relax zen mode, guides hub search (2026-11-01) ✅

- `components/game/GamesNav.tsx`: chips to the hub, every quiz (`/play?game=`), `/race` and `/relax` (current page marked); shown on `RaceRoute` and `RelaxRoute`.
- `/relax`: a card (what it is, 3 steps, Zen + Share buttons) and the `LayersPanel` inline (the header layers button is hidden on phones). **Zen mode** = `useUiStore.zen` (never persisted): `Layout` hides the header and `QuickLinks`, `App` the page share button, `ScrollButtons` stay unmounted; Esc or a faint corner button exits, leaving the route resets it.
- `/read`: search box + topic chips (`articleTopics`, `filterArticles` in `read/helpers.ts`, URL params `q` / `topic`), "Guide" label on every card, phones get a compact row (thumbnail beside the text, `ArticleBanner compact`).

## Hub tiles, region quiz on mobile, small fixes, load test (2026-11-01) ✅

- **Hubs:** `/play` poster tiles (`GameTile.tsx`, `games.ts`), `/read` blog-style tiles (`ReadHubRoute.tsx`).
- **Region quiz:** easier on phones (bigger targets); `StatsMap` restructured, desktop unchanged.
- **Plate card:** the selected chip is highlighted in "Also found" (`PlateCandidates.tsx`); auction lots keep the vehicle line when the VIN decode names no make (`OtherSourcesFound.tsx`, `auctions-parse.ts`); long road names wrap in the `/road-safety` roads card.
- **Link previews:** the generic OG card tagline now fits inside its panel (`og-card.ts`, tested); `.github/dependabot.yml` tweak.
- **Load test:** `pnpm load-test` (`scripts/src/load-test.ts` + tested `load-test-lib.ts`) ramps cold plate lookups in steps; 429s are excluded from latency/rps. `THROTTLE_DISABLED` (`env.ts`, `throttle.ts`) switches the per-IP throttle off locally and is ignored in production. Procedure in `docs/deploy.md`, commands in `docs/commands-reference.md`. Ran on the VPS 2026-11-01 (throwaway api container, generator in a node container, script bundled with esbuild): ceiling ~60 cold lookups/s, 0 errors, prod api idle; all lookup queries indexed, the ~10-15x gap vs a dev PC is not fully explained (results and ideas in `docs/deploy.md`).
- **Deploy:** first-load jobs and seed CSVs for road-safety / region-facet data ship in the ingest image (`jobs.ts`, `run-ingest.sh`, `.dockerignore`).
- **Planned:** air-raid alert badge, background layer and history (`docs/alarm-plan.md`).

## Sitemap page `/sitemap` (2026-11-01) ✅

A human-readable map of every public route, grouped by category (search, cars, statistics, guides, games, community, account, about) with emojis, in the chosen language, no filters. Below the groups a "Everywhere on the site" block describes what has no URL: the sidebar settings (language, theme, accent, text size, font, offline data), the background layers popup, the news bell and the profile/sign-in popup. Linked from the footer. Details: `docs/features-reference.md` "Sitemap page".

## Data freshness: real data-end label and `/data-status` (2026-11-01) ✅

`/stats` said "covers registrations to November 2026" because the label took the CURRENT month when the last year equalled the current year; the registry really ended in August. The label now states where the data ends.

- **Real span:** migration `0086_stats_data_span.sql` adds the one-row materialized view `registry.stats_data_span` (first and last registration date; future-dated typos ignored; no "last plated date": backfilled plates make it equal the last date), rebuilt by `refreshStats()`. `WITH NO DATA`: until the first `pnpm db:refresh-stats` Postgres THROWS on a select (55000, not zero rows), so `DataStatusService` catches it and sends `null` dates and the label falls back to the last year of `byYear`. On the VPS (2026-11-01) the page showed "Request failed" until `REFRESH MATERIALIZED VIEW registry.stats_data_span` was run by hand via `docker compose exec postgres psql`.
- **API:** `GET /api/data-status` (`apps/api/src/data-status/`, contract `packages/shared/src/dataStatus.ts`): the first/last date plus the newest and the newest-ok run of every job in `registry.job_runs`. `ROLLUP_CACHE`, outside `PUBLIC_API_PATH_PREFIXES` and the Cloudflare rule on purpose (small, describes our own pipeline).
- **Web:** `/stats` label uses `monthYearLabel(lastDate)` and links to the new `/data-status` page (`routes/data-status/`): the registry span, a status summary, then every dataset grouped by cadence (daily, weekly, monthly, quarterly, twice a year, yearly, frozen, live) with its last update and a chip fresh / due / stale / failing / frozen / live / unknown.
- **Catalog:** `routes/data-status/datasets.ts`. Scheduled sources name their `job` (last ok run from the server); hand-refreshed ones carry `refreshedOn`, the date of the last seed-CSV export. Status = age of the last sync against the cadence (fresh up to 1.25 periods, due up to 2, stale beyond); a failed or timed-out newest run is `failing`.
- Not changed on purpose: "Jan 2013 - 29 Apr 2026" in the not-found hint and About is a statement about plates, which really end there.
- **Scheduler honesty (same day):** only sources with a cron line say "updated automatically". `rdw-recalls` (monthly, 2nd 05:55) and `ca-recalls` (quarterly, 3rd of Jan/Apr/Jul/Oct 06:15, `--refresh`) became scheduled jobs (`jobs.ts`, `ingest.cron`, `run-ingest.sh`, `HC_PING_RDW_RECALLS|CA_RECALLS` in `deploy-ingest.yml`, `deploy.md`, `SCHEDULE.md`); their seed CSVs are still exported by hand. The registry line on `/data-status` has its own chip (`registryStatus`: fresh to 75 days behind, due to 120, then stale). Group descriptions no longer claim we automate the half-yearly/yearly sources.

## Prozorro.Sale vehicle auctions next to SETAM (2026-11-01) ✅

Plan and decisions: `docs/prozorro-sale-auctions-plan.md`; conventions: `docs/features-reference.md` "Prozorro.Sale lots in Auction history".

- **Data:** `registry.prozorro_auctions` (0087), parser `prozorro-parse.ts` (vehicle test, plate/VIN, seller kind from `sellingEntity` / tags / `BANK_EDRPOU`), feed reader `prozorro-feed.ts`, daily job `prozorro-auctions`. Local DB: 14 431 Prozorro rows (full history 2017-2026, 33 MB) next to 16 866 SETAM lots.
- **API:** union query for lookup / list / stats, merged `vehicle` facts, photo resizer `/api/auctions/photo/:docId` (WebP 320 / 960 / 1600; removed 2026-11-02, see the follow-up).
- **Web:** grouped lots with chips, merged specs with conflicts, photo thumbnails + zoom, per-source chart markers, `/auctions` source tabs, category / type filters with "?" help, About source, i18n ua/ru/en.
- **Browser check (same day):** Renault card with both sources (groups, chips, specs, chart legend), a lot with 130 photos at 390 px, `/auctions?source=prozorro&group=customs`. Fixed: empty "()" in the status line and timeline for a Prozorro lot sold without an auction (no date; new `*Undated` texts); the zoom dialog's plate-box toggle is hidden when there are no plate candidates.
- **Backfill (2026-11-01):** parser guard for template-text property lots (`isTemplateItem`, "ТЗ/СГ" in brand / model / color; 3 rows removed). Full crawl 2017-01-01 to now: 674 460 feed records, 26 min, 14 431 rows; 1.0 percent multi-vehicle auctions (one row per auction stays); overlap with SETAM 12 VINs / 19 plates; dump `prozorro_auctions.sql.gz` (8.1 MB) made for the VPS. Totals and the restore steps are in `docs/prozorro-sale-auctions-plan.md` step 4.
- **VPS load (2026-11-02):** `infra/vps/load-prozorro-dump.sh` loaded the dump (14 431 rows) and ran the daily job once (0 inserted, 6 updated).
- **Follow-up (2026-11-02, after the deploy):** the live check found that Prozorro's Cloudflare challenges every server-side image fetch (VPS `403` `cf-mitigated: challenge`; Cloudflare Image Transformations also failed with 9408), so the resizer, `sharp` in `apps/api`, the photo route / throttle / cache constants and the web fallback chain were removed and photos load straight from Prozorro. Two data bugs from the same check: cancelled auctions with a bidding start in the future (2022 lots shown as July 2027, first under "newest"; 105 rows have a future start, 103 legitimately running) now get the registration start (`PROZORRO_START`), and the stats `avgDeltaPercent` is a median (a 0.50 UAH start gave +26 254 percent on average; now +8.3). The VPS dump load is done (see above).
- **Guide update (2026-11-01):** `/read/auctions` got a "Who sells" section (SETAM, customs, bankruptcy, banks, ARMA / state / privatization, `SELLERS` in `content.ts`), an "Examples" section (3 real sold Prozorro lots, no plates, each linking to `/auctions?source=prozorro&group=…`; prices checked against `/api/auctions/lots` on 2026-11-01), a "One lot, one source" fact (about 20 cars in both tables), the Prozorro open-data source and a refreshed lead. Examples are static: re-check them if the parser or bank list changes.

## Share price section (phones + catalog) ✅ DONE (2026-11-01)

The share-price chart lived only in the desktop-only left `StockWidget` on `/` + `/:query`. Now:

- `StockQuote` (price, change, sparkline, 1D/1M/1Y, Yahoo link) extracted from the widget; both use it.
- `SharePriceSection` - collapsed, shareable `?section=shares`, hidden for unlisted makes, fetches once opened; in `ResultCard` and catalog `ModelSections`; open `standalone` card on `/cars/:make` (`make.topBrand`).
- `shares` added to `SHARE_SECTIONS` and `spa-text.ts` `SECTION_TEXT`; About `FEATURES` + `about.brief/feature.shares`; `section.about.shares` info popup; release entry.
- Checked the Kia 1D drop (-11.73%) against Yahoo: `chartPreviousClose` 108300 vs price 95600, a real move, not a baseline bug.
- Not built: a market-index chart (no index series in `apps/api/src/stocks`).
- **Instruments + bonds (same day):** the section got a chip per instrument of the listed company (Hyundai 1st/2nd/3rd preferred `005385/005387/005389.KS`, ADRs such as `TM`/`HMC`/`NSANY`, OTC lines, second listings like `RACE.MI`, `9866.HK`, `002594.SZ`), each with its own chart and facts (`GET /api/stocks/quote`), a "what is this" line per kind, Yahoo + TradingView links, and a bonds note with a web-search link (the Frankfurt search URL was dead: "Content not available"). Tickers probed live; `HYMTF`, `KIMTF`, `BMW3.DE`, `BMWYY`, `GELYY` return nothing on Yahoo and are left out. Bond prices have no free API, so bonds are link-out only. The desktop side widget is unchanged.

## Import customs calculator `/customs` (2026-11-01) ✅

Duty, excise, VAT and the pension fee for a car imported to Ukraine, at the NBU euro rate. Six steps, conventions in `docs/features-reference.md` "Import customs calculator".

1. **Shared calc** (`packages/shared/src/customs.ts`): versioned rules `ua-import-2026.1`, `calcImportCosts`, query parser, `mapFuel`, presets (fixtures: the 3 presets, excise EUR 480 / 1,200 / 60). Also fixed `customsAgeK` (now - make year, no -1; Tax Code art. 215.3.5-1).
2. **Route** `/customs`: form, result with every step, official sources, presets, rules audit card; route checklist done.
3. **Sitemap**: `STATIC_PAGES` entry, `/sitemap` page entry, tests in `apps/api/src/spa/sitemap.test.ts` (now `spa/seo/`) and `routes/sitemap/helpers.test.ts`.
4. **Read guides**: `CostSection` in `/read/imports` with shared `CustomsCalcLinks`; no rates quoted (an `/read/auctions` section was added and then removed: that guide is about Ukrainian auctions).
5. **Prefill link**: VIN page engine card only (hidden for cars with a Ukrainian registry history); hybrids never prefilled and the form fuel stays empty until picked. Auction-lot links were built and removed (lots are sold in UAH inside Ukraine); `AuctionCheck` has a plain `/customs` link.
6. **Docs and release**: About, `releases.ts` `new` item, features-reference, this entry.

Verification: excise formula and thresholds, age coefficient, EV per-kWh rate, pension tiers and the 2026 minimum (3328) were checked on zakon.rada.gov.ua. Customs Tariff 2697-IX (duty 10%, EV 0%) and Cabinet resolutions 1740 and 1129 could not be checked in the primary text. Hybrids use petrol rates and are shown as an estimate. Later / low priority: links from `/cars/:make/:model`, `/compare`, `/fuel`.

## Not-found plates, favorites, login pages and polish (2026-11-01) ✅

Small items shipped between the Prozorro.Sale and customs work; conventions are in `docs/features-reference.md` ("Other-source fallback for registry 404s", "Side widgets on a 404", share aliases, "Registration certificate fallback").

- **Plates missing from the registry:** the other-sources card follows the registry card (photo, region, merged facts below the photo, wiki model photo as the last hero slide after the lot photos); side widgets show for not-found plates and VINs known from wanted / auctions; such plates and VINs can be favorited, `FAVORITES_LIMIT` raised to 300 (`packages/shared/src/account.ts`).
- **Accounts pages:** `/login` and `/logout` routes plus `/go/login` and `/go/signup` share aliases.
- **ALPR:** plate read from a registration certificate photo when `/recognize` finds none.
- **UI:** guide topic chips colorized (`topic-colors.ts`) and collapsed to two rows on mobile; plate region in the test-drive modal header; logo quiz blurs brand names inside the emblems; empty state in the saved comparisons card.
- **Docs and About:** About `recognition` / `share` / `account` texts extended, release items added for 2026-11-01 (`latest.ts` unchanged, same day); CLAUDE.md trimmed.

## Data freshness links, favorite labels popover, Prozorro photos (2026-11-02) ✅

- **Freshness chip:** `DataFreshness` ("Updated <date>" + `/data-status` link) on `/wanted`, `/auctions`, `/road-safety`, `/fuel`, `/safety`; a link next to the update time on `/news`. Convention in `docs/features-reference.md`.
- **Favorite labels popover:** rendered in a portal with fixed positioning, flips upward near the viewport bottom, closes on scroll/resize (result cards no longer clip it).
- **Prozorro photos:** the resizer was dropped (see the Prozorro.Sale entry follow-up); About source text now says photos load directly.
- **Prozorro backfill:** dump loaded on the VPS (14 431 rows) with `infra/vps/load-prozorro-dump.sh` (quoting and runner fixed).
- **Docs and release:** `releases.ts` 2026-11-02 (`latest.ts` bumped), About `prozorro` source and `dataStatus` feature texts, PLAN.md build order for shareable photo links.

### Later the same day (2026-11-02)

- **Latest record per source:** `GET /api/data-status` returns `latest` (dataset id to newest record date); `DatasetGroup` prints "Latest record: ..." (a month for month-granular sources).
- **Plates outside the registry:** the preview (meta + `/og/<plate>.png`) and the not-found page fall back to wanted lists and auction lots; `vehicleKindFromTitle` reads the type from a lot title, `isShortSeriesPlate` matches series like АХ22925. The other-sources card shows the type and hides "unknown" / "other" values.
- **Prozorro VIN fix:** `findVin` needs a letter and a digit, so 17-digit asset numbers are no longer stored as VINs; `infra/vps/fix-prozorro-numeric-vin.sh` cleans old rows (dry run, `--apply`).
- **Page share QR:** `ShareQr` / `ShareQrButton` on `PageShareButton` and `ScrollButtons`; catalog pages get both share buttons.
- **Catalog make page:** chips and extra sections; `?section=shares` scrolls to the share price.
- **Logo quiz:** Opel, Jeep, Forte, DAF wordmarks blurred; fullscreen is exited on leaving a game.
- **Docs and About:** release items, About `share` / `catalog` / `otherSources` texts, CLAUDE.md trimmed.

## Shareable photo-search links (2026-11-02) ✅

Was PLAN.md "Shareable photo-search links"; design as decided, then the outcome per slice.

Share button on the photo card; opening `/<plate>?p=<token>` fills the same `photo` state in `use-plate-recognition.ts` with no re-recognition on the viewer's side.
The photo is a private, time-limited capability link, never a public image host.

- **Privacy: the uploaded file is already pure pixels.** `shrinkImage` re-encodes through a canvas, which drops EXIF/GPS/device/ISO/maker notes/ICC
  (only `readPhotoMeta` reads the ORIGINAL file, on-device). Share the shrunk file, **never the original, never `meta`** (no GPS, no capture date).
  Defence in depth: the API rejects anything that is not JPEG/WebP or still has an APP1/APP13/COM segment (cheap marker walk, no new dependency).
  Pixels can still show faces, other plates, house numbers, so the share dialog says "everything visible in the photo is public to anyone with the link".
  **Not shareable:** photos recognized via the registration-certificate fallback (`readDocumentPlates`; name/address on the document): hide the button.
- **Faces are blurred on the server (decided 2026-11-01).** `services/alpr` already ships OpenCV (`cv2`), whose `FaceDetectorYN` runs the small MIT-licensed YuNet ONNX
  model (~230 KB, CPU, tens of ms). New `/anonymize` endpoint: detect faces on the full-resolution upload, blur them (strong Gaussian/pixelate, boxes padded ~30%), return the JPEG.
  Server-side so a client cannot skip it. Recall is not 100% (profiles, tiny/far faces, masks, occlusion), so: the dialog shows the **blurred preview before confirming**
  and says "faces are blurred automatically, check the preview"; later option to tap a plate box in the preview to blur other plates. Eval on a few own photos with people before shipping (as for `services/alpr/eval`).
- **Retention is fixed, not editable (decided 2026-11-01): 7 days** (one constant, `SHARE_TTL_DAYS`; 30 is the alternative but 7 means less exposure of other people's photos and ~4x less storage).
  No extend, no choice. Per-user cap **3 active shares** (constant, 5 is the alternative); at the cap the dialog asks to delete an old one first.
  A "My shares" list in the account (thumbnail, plate, expires in N days, copy link, **Delete**): Delete removes the row and the storage object immediately; expiry does the same via a daily API job.
  Expired/deleted → "this link has expired". Account deletion deletes its shares. The API enforces the exact `expires_at`; the bucket lifecycle rule (delete after 8 days) is only the backstop (R2 lifecycle runs daily).
  Say it in the dialog: a messenger/crawler that already fetched the `og:image` may keep its own copy after expiry.
- **Link = capability URL:** token 128-bit random (base64url), only its SHA-256 stored (like `carsua_sid`); `X-Robots-Tag: noindex` and `Referrer-Policy: no-referrer`
  on the share endpoints, never in the sitemap. Image via `GET /api/shares/:token/image` (API checks token + expiry, streams from storage, `Cache-Control` no longer
  than the time left); also the `og:image` through the existing meta-injection. `/api/shares` stays out of the offline cache and out of `PUBLIC_API_PATH_PREFIXES`.
  **Not presigned storage URLs:** R2 presigned GETs work only on the `r2.cloudflarestorage.com` S3 host (not a custom domain), bypass our expiry/revoke check and make `og:image` unstable.
- **Storage: a second private Cloudflare R2 bucket (`carsua-shares`)**, free within limits and already our provider for backups: 10 GB-month storage, 1M writes + 10M reads
  per month, **no egress fees**. Free third-party hosts (the Gemini list: ImgBB, Postimages, MyIMGs, MEGA) were checked and rejected: all are public-URL hosts (anyone with the URL,
  nothing private), we would have no exact expiry/delete control (ImgBB can expire an upload, the others cannot, MyIMGs is permanent by design, MEGA is a file cloud with no stable hotlink for `og:image`),
  their terms/uptime/limits can change, the user's photo goes to an extra third-party processor (Privacy page + GDPR/Ukrainian law), and bans on "bulk automated uploads" are common. R2 keeps it
  on one provider we already trust, with private objects behind our API. Also rejected: Postgres `bytea` (`app.*` is in the nightly `pg_dump` to R2, blobs bloat every backup).
  Rows in the **`app` schema** (user data, backed up): `app.shared_photos` (`id`, `user_id`, `token_hash`, `object_key`, `plate`, `candidates jsonb` as 0-1 fractions, `bytes`, `created_at`, `expires_at`).
  Own R2 token (this bucket only); new env vars → `env.ts` + `deploy-api.yml` + deploy.md.
- **Image size: detect big, store small.** The upload is the existing `shrinkImage` file (up to ~2.5 MB, max side 4608 px) so ALPR and the face detector see full resolution.
  The stored copy is made after that: blur, then downscale to max side **1600 px**, JPEG q~80 (~250-450 KB; plate boxes are kept as fractions so they still line up), hard cap 600 KB.
  Nothing is ever re-recognized from the stored copy. Budget: 10 GB / 0.45 MB ≈ 22,000 images; 3 per user ⇒ ~7,000 users with all slots full, realistically far more.
  **Global free-tier guard:** `POST /api/shares` refuses with "sharing is temporarily unavailable" when the sum of `bytes` of active rows passes ~8 GB (`SHARE_STORAGE_CAP_BYTES`), so we never leave the free tier
  (beyond it R2 is $0.015/GB-month, i.e. pennies, but the guard keeps it at zero).
- **Trust and abuse:** the client never sends the recognition result. `POST /api/shares` **re-runs the ALPR on the uploaded bytes** (~0.6 s) and stores the server's
  own candidates/boxes, so nobody can attach a plate to an unrelated photo, and a photo with **no plate found is rejected** (not usable as a general image host).
  Also `SessionGuard` (accountable uploader), `@Throttle` ~10/h/user + per IP, size cap, a "Report" link on the shared view (contact flow), admin takedown by SQL
  (`UPDATE app.shared_photos SET revoked_at = now()`); never log the image or the plate tied to the user.
- **Signed-in only, photo picked before signing in:** the Share button shows for everyone; an anonymous click opens the login popover with "sign in to share this photo".
  The shrunk photo is **parked in IndexedDB** (one `pending-share` record, JPEG blob ≤ ~2.5 MB, 1 h TTL, deleted on use / sign-out / expiry; pattern of `lib/idb.ts`),
  because the Google button signs in without a reload (state would survive) but the email magic link or Telegram widget can reload or open another tab.
  Once the session becomes authenticated the page reads the record and reopens the share dialog with the photo; if it is gone the dialog says "pick the photo again".
  Viewing a share stays public, only creating is gated.
- **Open decisions:** 7 vs 30 days and 3 vs 5 shares (both single constants); whether the preview lets the user blur other plates (later);
  **"Copy link" in My shares (decide before slice 3):** keep the random token and have the web store the link it got at creation (localStorage), or derive the token as `HMAC(AUTH_SECRET, id)` so the owner's link is recomputable (see the slice 2 "Gap" note).
- **Resume / build order (~3-5 h, four committable slices):**
  1. ✅ **Done 2026-11-02 (committed)** `services/alpr`: `/anonymize` (YuNet face blur) + tests + a face eval on own photos (~1 h). **First verify** the OpenCV build pulled in by `fast-alpr` has `cv2.FaceDetectorYN`
     (needs OpenCV >= 4.5.4); if not, run the same ONNX model through `onnxruntime` (already in the image). Model file (~230 KB): commit under `services/alpr/` or fetch in the Dockerfile.
     **Outcome:** OpenCV 5.0.0 has `FaceDetectorYN`; model committed in `services/alpr/models/`. Contract for slice 2: `POST /anonymize` (multipart `image`, `X-Alpr-Key`)
     returns `image/jpeg` at the **full input resolution** (no downscale, no EXIF) + `X-Faces-Blurred: N`; 400 undecodable, 413 > 6 MB, 502 failure; ~0.3 s median, ~0.8 s max.
     The API still has to downscale to 1600 px / q~80 (sharp), call `/recognize` on the original bytes, and wire a client method next to `local-recognize.service.ts`
     (same 10 s timeout idea). Hand-counted recall on own photos ~94% on the beach shot, misses = profile / looking down / tiny faces; false boxes on logos/bumpers are possible.
     Needs an ALPR image redeploy before slice 2 can run in prod (manual, user).
  2. ✅ **Done 2026-11-02 (committed)** API + DB: migration `app.shared_photos`, R2 client + env vars, `POST/GET/DELETE /api/shares` (re-run ALPR, blur, downscale to 1600 px, caps, throttle, global 8 GB guard),
     daily expiry job, `og:image` + meta injection, tests (~1.5-2 h).
     **Outcome:** `apps/api/src/shares/` (conventions: features-reference.md "Shared photo links"), migration 0088, contract `packages/shared/src/shares.ts`. Manual steps (bucket, lifecycle rule, token, secrets, ALPR redeploy): docs/deploy.md "Shared photo links".
     Gap for slice 3: the token is returned **only by `POST /api/shares`** (only its hash is stored), so `GET /api/shares` cannot give "copy link" in My shares; the web must keep the link it got at creation (localStorage), or the token becomes `HMAC(AUTH_SECRET, id)` (recomputable by the owner; one function in `shares/helpers.ts`, decide before slice 3).
  3. Web: Share button + dialog with blurred preview, anonymous login hand-off via IndexedDB `pending-share`, "My shares" list with Delete, viewer, i18n ua/ru/en, tests (~1.5-2 h).
  4. Docs + release: `plan-done.md`, `features-reference.md`, `releases.ts`, About, Privacy/Terms text (~0.5 h).
- **Infra: no new Docker service.** Blur lives in the existing `services/alpr` container (rebuild + redeploy that image), the API changes ship in the existing blue/green api container
  (expiry job runs inside it), R2 is external. The user must create the `carsua-shares` bucket + token and add the secrets to `deploy-api.yml` / GitHub.

### Slices 3-4: web, docs and release (2026-11-02)

- **Web:** `SharePhotoButton` on the photo card (`PhotoThumbnail` `shareFile`) -> `SharePhotoDialog` (lazy). The dialog **uploads on open** (the API blurs and stores) and previews `/api/shares/:token/image`; "Create and copy link" confirms, any other close `DELETE`s the upload (there is no separate preview endpoint). Errors: `share-photo.helpers.ts` (`shareErrorKey`).
- **Hidden for certificates:** the API marks a read taken from the registration-certificate fallback with `source: 'document'` (outside `schemas.ts`; `local-recognize.service.ts`), the web keeps it as `photo.fromDocument` and `isShareable` hides Share.
- **Anonymous:** an inline sign-in panel on the card (Google / Telegram / email, the same lazy components as the login popover) and the shrunk photo parked in IndexedDB (`lib/pending-share.ts`, 1 h, deleted on use/sign-out) with a `localStorage` marker; after a reloading sign-in `SearchRoute` mounts `PendingShareResume`, which reopens the dialog or says "pick the photo again".
- **Copy link decision (2026-11-02): option (a).** Only the token's SHA-256 is stored; the web keeps the token of shares made on this device in `localStorage` (`lib/share-links.ts`, cleared on sign-out, pruned against the server list). Shares made elsewhere show Delete only. An HMAC-derived token (b) was rejected: one secret would unlock every link and `GET /api/shares` would return live links.
- **My shares:** `routes/profile/SharesSection.tsx` on `/profile` (`#shares`), key `['account','shares']`.
- **Viewer:** `/<plate>?p=<token>` -> `useSharedPhoto` -> `openShared` in `use-plate-recognition.ts` (no recognition); 410 or a malformed token -> `SharedPhotoNotice` "link expired"; Report links to `/contact`.
- **Docs/release:** `features-reference.md` "Shared photo links (web)", `releases.ts`, About `photoShare`, Privacy/Terms `sharedPhotos` sections (7 days, blur, account deletion, 14-day backup of the metadata rows). i18n keys are `photoShare.*` (`share.*` belongs to the /share page).
- **Open:** blur other plates in the preview; a real preview endpoint so cancelling does not touch storage.
- **Deployed and verified 2026-11-02:** bucket, 8-day lifecycle rule, R2 token, secrets, ALPR image and API are live; sharing works end to end. First prod try answered 503 `SHARING_UNAVAILABLE` because `SHARES_R2_SECRET_ACCESS_KEY` was not set yet (see docs/deploy.md).
- **CI fixes on the way:** `apps/api` `sharp` ^0.34 -> ^0.35.5 (`pnpm audit --prod --audit-level=high` flagged libvips/libheif/librsvg; `scripts` was already on 0.35); the noise-image `downscaleForShare` test got a 30 s timeout (about 5 s on a CI runner).

## Shared photos v2, S1-S7 (2026-11-02) ✅

Follow-ups to "Shareable photo-search links"; each step shippable alone, all new UI lazy inside `SharePhotoDialog` / `SharesSection`. Conventions: features-reference.md "Shared photo links".

- **S1** admin cap 50 (`shareMaxActive(role)`); the limit error names the user's max and links to `/profile#shares`.
- **S2** owner-only `GET /api/shares/:id/preview` (share id, not the token; `private, max-age<=300`) for the My shared photos thumbnails; click opens the lazy `PhotoZoomDialog` with prev/next.
- **S3** the dialog preview opens a raised `PhotoZoomDialog`; 🏷 toggles the plate outlines.
- **S4** `og:image:width/height` from `shared_photos.width/height` (migration 0089), image throttle 120/min. Still by hand: the curl check in deploy.md on production.
- **S5** `removed` ({ facesBlurred, originalSize, storedSize }, migration 0090) from the ALPR `X-Faces-Blurred` header + sharp sizes; `ShareRemovedList` in the dialog and My shared photos.
- **S6** `PhotoPlateBoxes` outline the parsed plates on the preview; `GET /api/shares` returns `candidates`.
- **S7 manual blur editor.** Decision (user, 2026-11-02): **option A**, keep the unblurred upload privately so "erase blur" can restore it, over option B (paint onto the blurred copy only, no original kept, can only add blur). Privacy trade-off: the original lives as `shares/<id>.orig` (migration 0091 `original_key`) only while the dialog is open; deleted on confirm (`DELETE /api/shares/:id/original`), cancel / close / delete, expiry, account deletion, and by a 15-minute sweep (older than 60 min) with the bucket's 8-day rule as the last backstop; Privacy text and deploy.md say so.
  `POST /api/shares/:id/retouch` re-renders from the original every time (ALPR auto face blur, then the user's strokes in order: `add` lays a pixelated + blurred frame, `erase` the original, through an SVG mask at <= 1600 px), replaces the object under the same key (token and copied link stay valid). The client sends only 0-1 polylines, never pixels. Web: lazy `PhotoBlurEditor` (canvas, add / erase, brush size, undo / redo, zoom 1x-3x, Save); saved strokes stay in the dialog.
  Fixed on the first real run: the migration had not been applied locally (500 on create); the browser cached the plain `/image` URL so the link showed the pre-edit copy (the dialog now always loads `?v=N`, N >= 1); painting lagged (one paint per frame, points spaced by a quarter of the brush radius); a raw sharp `composite` returned 4 channels and scrambled the frame (`removeAlpha()`).
  Open: a retouch leaves the owner thumbnail in My shared photos stale for up to 5 min (`/preview` cache).

## Photo viewer, share-link polish, catalog skeletons (2026-11-02) ✅

- **Photo zoom modal:** prev/next buttons over the photos of the current gallery (car, auction lot, My shared photos); the auction lot carousel shows a zoom badge on the photo so it reads as enlargeable.
- **My shared photos:** clicking a thumbnail previews it; shared links write the plate in Latin look-alikes (`shareUrl` in `lib/share-links.ts`) so a pasted link stays readable (the API normalizes both).
- **Catalog:** skeletons for make and model pages remove the layout shift; model and make pages show popularity, 3D/360° and test-drive chips; `/auctions` opened from a make page scrolls to the lots.
- **Fixes:** race modal close button stays visible on mobile; `sharp` 0.35.5 (see "Shareable photo-search links").
- **About:** new feature `photoZoom`; new sources `yunet` (OpenCV Zoo face model behind the share blur) and `uqr` (QR code generator).
- **Link preview text:** `sharedPhotoText` (`spa-text.ts`) adds a note (faces blurred, plates recognized, valid until <date>) to the description and gives plates outside the registry the title "car photo <plate>" (they had no description before).
- **Release notes:** all of the above are in the 2026-11-02 day of `releases.ts`.

## Link-preview polish, /discuss contact link, security plan (2026-11-02, late) ✅

- **Shared photo link image:** `shares/outlines.ts` draws the parsed plates in amber on the `og:image` (`/api/shares/<token>/og`), same boxes as the dialog preview (S6).
- **`?section=` links:** `og:url` carries `?section=<id>` (+ `&lang=` when not ua) for known share sections (`MetaInput.ogUrl`, `isShareSection`); `canonical` stays the bare plate. Telegram/Facebook key their preview cache on `og:url`, so every section link reused the first cached preview.
- **Static page text limits:** over-long titles and descriptions of `STATIC_PAGES` shortened; `meta.test.ts` now enforces title ≤ 65, description ≤ 200 characters and uniqueness per language (a new page that breaks it fails CI).
- **/discuss:** one line linking to `/contact` for private messages and custom apps (`discuss.contact.*`, ua/ru/en).
- **Security:** `docs/security-hardening-plan-2026-11.md` - assessment (the app is already hardened), local pentest lab runbook, prioritized open items (CSP enforcement, Redis throttler, Postgres roles) and a phased execution plan. Doc only, no code changed. Phase A done 2026-11-05 (doc only): folded into `security-checklist.md` (§1, §1b, CSP report-sink design) and the new `docs/pentest-lab.md`; PLAN.md pointers and backlog added; fail2ban note reconciled (installed by `bootstrap.sh`). The plan file is deleted once the user confirms. Next: Phase B (`POST /api/csp-report` + `report-uri`, then CSP enforcement).
- **Docs/release:** `features-reference.md` "Link previews" and "Shared photo links", `releases.ts` (2026-11-02), About `sharecard` text.

## /stats tabs + fleet age chart (2026-11-03) ✅

- **Why:** the page was one long stack of panels; RST's stats (age bars, share/count toggle, tabs) showed what was missing. Not copied 1:1: own teal-to-amber ramp, plain SVG-free CSS bars, no new dependency.
- **Done:** four tabs (`?tab=`, old deep links resolve to the right tab), age chart with % / count toggle fed by `byMakeYear` on `/api/stats/origin`.
- **Monthly trend (same day):** matview `stats_by_month` (migration 0092, ~12 s refresh; the live query was ~2 s), `/api/stats/monthly`, `MonthlyTrendPanel` with All / New / Imported / Resale chips and a year-earlier line. No new cache rule: it sits under `/api/stats/*`. Run `db:refresh-stats` on the VPS after deploy.
- **Cars-only filter (same day):** real `registrations.kind` values checked first (read-only; 19.6M `ЛЕГКОВИЙ` of 24.7M, 12 other kinds, no nulls). Migration `0093_stats_by_month_cars` rebuilds `stats_by_month` `WITH DATA` with an `is_car` column (`kind = 'ЛЕГКОВИЙ'`); the previous release still works against it (same `month` / `op_group` / `n`, its fold sums the extra rows). The response gets `months[].cars` (`.nullable().optional()`), `foldMonthlyStats` fills it, and `MonthlyTrendPanel` shows a Cars / All vehicles chip row (default All, hidden while `cars` is missing). Applied and refreshed locally.
- **Shared charts (same day):** `components/charts/ColumnChart` (plain SVG columns on a nice-max axis, optional line series, `faded` columns, `--age-0` bars / `--age-3` line) now draws the monthly trend, the /wanted stolen-by-year chart (found = line, was paired columns) and the /road-safety hour and weekday charts (peak stays solid, the rest faded). `BarList` (horizontal rows) draws the age chart and the /fuel adoption-by-model-year rows (bar height class `h-3` there). Page data contracts unchanged; `niceMax` moved to `charts/helpers.ts`. Prod check (2026-11-03, Chrome DevTools, 485 px wide, dark mode, no console errors): `/stats` (Cars chip, monthly, age, top-3 strip), `/wanted`, `/road-safety`, `/fuel` all render. Found: the weekday chart was about 1.5x the text size of the hour chart when stacked on a phone (narrower viewBox, same rendered width), fixed with a `className` cap on that chart (needs a deploy). Light mode and desktop width not yet looked at. Note: a returning visitor keeps the old shell until they press Update in the PWA prompt (`registerType: 'prompt'`), so the old `/stats` shows for them until then.
- **Regions top-3 strip (same day):** `RegionTopStrip` (+ `topRegionShares` in `RegionTopStrip.helpers.ts`, tested) under the map in the registry tab: the three biggest regions of the chosen metric (`distinctPlates` / `distinctVins` / `totalRows`) with rank dot (`--age-0..2`), flag, localized name, share of all regions, a bar scaled to the leader and the count. Reads `stats.byRegion` through `dimensionRows`, so no API or cache change; shown in map view only (the table already lists every region). Not a `LazySection`: it sits directly under the map, same data as the map.
- **Docs/release:** `features-reference.md` "/stats tabs and fleet age chart", `releases.ts` (2026-11-03), About stats line.

## Market offers (CarAPIS) (2026-11-03) ✅

- **Why:** the "Cars in stock" section only linked to the importer's site; real for-sale cards of the same make + model are more useful. CarAPIS (free tier, 100 requests/day) delivers Auto.ria and EU marketplace listings; we scrape nothing. Plan, probe results and decisions: `docs/market-plan.md`.
- **API** (`apps/api/src/market/`): `GET /api/market/:make/:model?kind=`, `/vehicle/:id`, `/go/:id` (302 to the listing); Postgres cache + per-UTC-day budget (migration 0094), UA step then EU fallback below 6 rows, SWR when the budget is low.
- **Web** (`components/market/`): `useMarketActions` (off until the section is open), `MarketBlock` / `MarketCardTile` / `MarketPhoto` (thumb, then shared model photo marked illustrative, then a text tile) / `MarketModal`; `StockSection` shows it first and labels the importer rows "From the official <brand> site". Same-year cards float first. Online-only, no offline group.
- **Counters:** a muted "requests today" line (`MARKET_SHOW_BUDGET`), the admin Server tab tile (`adminServerResponseSchema.market`), a `live` row on `/data-status`.
- **Manual check (real key, 4 requests):** KIA Ceed = 1 request (`ua`, 50 cards, same cache entry for the `CEE'D` spelling); Alfa Giulietta = 2 requests (`eu`, UA cards first); detail 1 request; `go/:id` 302 to auto.ria.com at no cost, unknown id 404. Photos come from `media.carapis.com` (the CSP `img-src https:` already allows it). No-key and over-budget paths are covered by API unit tests only.
- **Docs/release:** `features-reference.md` "Market offers", `releases.ts` (2026-11-03), About `market` feature + `carapis` source.
- **Follow-up (2026-11-03): large view, currency, skeleton.** Header button "Open large view" and "Show more (N)" open `MarketListModal` (grid / rows / table, sort, layout remembered; no extra request, the cards are already loaded; Esc closes, the detail modal sits above it). The price chip cycles USD / EUR / UAH at NBU rates (`use-market-currency.ts`, `fxQuery` requested only for a non-USD choice or an open modal; USD until the rates arrive; remembered). `MarketSkeleton` mirrors the block geometry while the list loads. Admin Dashboards tab gained a CarAPIS link (`my.carapis.com`). The "requests today" counter is our own count (CarAPIS sends no header); the 100 / day limit and the 00:00 UTC reset are unverified, compare with the CarAPIS dashboard. No data, error or over-limit = the block is hidden silently (decision: no "limit exceeded" message, and no separate marketplace route on the free tier: each uncached model costs 1-3 of 100 requests).

## Hazard map on OSM, customs currency and VIN prefill, native Share (2026-11-03) ✅

- **Hazard map (`/road-safety`):** `HazardMap` moved to Leaflet 1.9.4 on OpenStreetMap tiles (lazy chunk, no key). Each point opens a popup with the road and a Google Street View link; a "Near me" button (browser geolocation, asked only on click, never stored) centres the map and lists the closest sections (`helpers.ts`, tested). `road-safety.service.ts` / `roadSafety.ts` return the extra coordinate fields. Attribution is shown on the map; the About `osm` source covers it.
- **Customs:** the VIN-page engine card link builds the calculator URL from NHTSA data (`use-vin-customs-href.ts`, hybrids never prefilled); the calculator got a currency switch and `AuctionPriceCheck` accepts a lot price in USD / EUR / UAH (`/customs?cur=`), converted at the NBU rate.
- **Native Share:** `SharePhotoDialog` and the profile "My shared photos" list use `navigator.share` when available (`lib/share-links.ts`), copy-link stays the fallback; `Spinner` no longer renders as an oval.
- **Shared charts / stats tabs / market block:** see the entries above; all three have release notes.
- **Docs/release:** `releases.ts` (2026-11-03: hazard map, customs, native Share), About `roadSafety` / `customs` / `photoShare` texts, this entry.

## SETAM lot reason and debtors register (2026-11-04)

Question: what more can be learned about a SETAM "arrested property" lot (reason, owner)? Verified live:

- The SETAM feed has no owner or reason column; the title prefix ("Конфіскація майна за рішенням суду", "Добровільний продаж") is the only reason and survives on ~10 % of our lots. `auctionReason` reads it.
- **Unified Register of Debtors** joins on the proceeding number: 1 304 of 3 975 proceedings found (open ones only), giving debt category, issuing body and bailiff office. The screenshot lot 608367 (proceeding 71795326) resolves to "конфіскація у кримінальному проваджені", Дрогобицький міськрайонний суд, Дрогобицький ВДВС. The register also holds the debtor's name and birth date (private persons): **not stored, not shown**.
- **ARMA arrest register** has no VIN or plate on vehicles (0 of 955 in an 80 MB sample): not joinable, not built.
- Built: migration 0095 `registry.auction_proceedings`, `scripts/src/auction-proceedings.ts` (+ parse + 5 tests), job `auction-proceedings` (Sunday 02:10, `HC_PING_AUCTION_PROCEEDINGS`), shared `auctionReason` / `auctionProceedingSchema` / `GENERIC_DEBT_CATEGORY`, left join in `auctions-union.ts`, lot rows "Reason for sale", "Type of enforcement", "Writ issued by", "Enforcement office" + a source note in `UaAuctionLot` (ua/ru/en).
- Local numbers: open lots covered 267 of 1 717 (16 %), all lots 3 348 of 16 866; the share rises as weekly runs catch proceedings while open.
- **After deploy:** merge, API deploy (migration 0095), `deploy-ingest` (cron), then once `bash /opt/carsua/compose/run-ingest.sh auction-proceedings` (as the deploy user; the bare `docker compose run` fails outside the compose dir) on the VPS; check disk (~1 GB temp ZIP in `/tmp`).

## Housekeeping after the reason feature (2026-11-04)

- `/data-status`: two entries in `datasets.ts` - `prozorroAuctions` (daily, job `prozorro-auctions`, live on the VPS since 2026-11-02, it was missing) and `auctionProceedings` (weekly, job `auction-proceedings`). The jobs' last runs come from `registry.job_runs`, no API change needed.
- About: source `debtors` (Unified Register of Debtors, `about.source.debtors` ua/ru/en) and one added sentence in `about.feature.uaAuctions`. The brief + full feature cards already sit between the main card and the sources card (all 46 features).
- `releases.ts` 2026-11-04 now also lists the day's other commits: "↓" jump to a lot from the registration history and collapsible lots (`9074cee`), phone layouts of profile / road-safety and the readable hazard list (`9074cee`, `392a255`), #anchor scrolling in `Layout` (`392a255`, fixes `/read/auctions#world`).
- Deploy order for a fresh environment is in `docs/deploy.md` (first load of the debtors register): the job needs `auction_lots` filled first.
- `CLAUDE.md` + `CLAUDE_RULES.md` reviewed: 4.2 KB + 2.4 KB (about 1.7 k tokens), every line is a rule the linters and tests do not catch, so nothing was cut (trimming would save ~100 tokens and risk losing a rule). The big docs (PLAN 156 KB, features-reference 202 KB, plan-done 549 KB) are never auto-loaded; they are read by heading only.
- **Live on the VPS (2026-11-04):** deployed, then `bash /opt/carsua/compose/run-ingest.sh auction-proceedings` ran ok in about 3 min (09:23-09:26 UTC): 11 664 592 register rows read, **1 309 of 3 982 proceedings found and stored** (locally 1 304 of 3 975, so the ratio matches), logged in `registry.job_runs` (so `/data-status` shows the job). Checked in the browser on plate АА8292ТМ: the four rows and the source note render. The bare `docker compose run ...` line from the first write-up fails outside `/opt/carsua/compose` (`no configuration file provided`); always use `run-ingest.sh <job>`.

## 3DTuning "Customize in 3D" link-out (2026-11-04) ✅

Plan and research: [tuning-3d-plan.md](tuning-3d-plan.md). Their pages cannot be iframed, so it is a link-out only; no content is copied.

- **Data:** `pnpm ingest:3dtuning` parses `https://www.3dtuning.com/sitemap.xml` (cached in `scripts/.data/tuning3d/`) into `registry.tuning_links` (migration 0096, new table only): 2,462 car pages, 133 makes, 1,518 make+model pairs (one sitemap entry has the typo year 3013 and is rejected). Seed `scripts/seed-data/3dtuning-links.csv.gz` (`pnpm export:3dtuning:csv`, loaded by `ingest:3dtuning:csv` inside `ingest:ratings:csv`). The stored `path` has no locale.
- **Matching** (one place, `packages/shared/src/tuning3d.ts`, pure): make + model by a punctuation-free key (`3.series` = `3-series` = `3 Series`), make alias table (`mercedes-benz` to `mercedes`, `vaz` to `lada`), our make prefix dropped from the model (`mazda3` to `3`), then the page with the largest `startYear <= car year`. **Never a wrong link**, so a link needs all of: a model on their site; a body class the car can be (registry body mapped to families: sedan, hatchback, wagon, suv, coupe, convertible, van, pickup; `УНІВЕРСАЛ` is the registry catch-all and allows wagon, suv, hatchback and van; an unknown body only links a model with a single body class); at most 12 years since the generation started (the sitemap has no end year); no newer generation listed for another body of the same model (more than 2 years newer = stale); one generation only (several door counts of one generation count as one).
- **Measured** with `pnpm ingest:3dtuning --match-report` (catalog population, 13.3M cars, body split estimated from each model's body shares): **48.2% of cars get a link** (631 of 1,689 models). Misses: car older than their first page 19.5%, model not on their site 18.0% (zaz, lada priora and kalina, volkswagen transporter, toyota landcruiser: their slugs carry the generation), body class mismatch 7.8%, stale 2.5%, ambiguous 1.8%, gap over 12 years 1.7%, make missing 0.5%. Grow `MODEL_ALIASES` from this report only with certain pairs.
- **API:** `GET /api/tuning?brand&model&year[&body]` (`apps/api/src/tuning/`), answer `{ link: { path, body, generation, startYear } | null }`. The index is read from the table once an hour; brand and model resolve through the catalog alias like `/api/catalog/lookup`. `TUNING_THROTTLE`, `LOOKUP_CACHE` headers, not in `PUBLIC_API_PATH_PREFIXES` (third-party derived).
- **Web:** `TuningChip` (a chip beside the 3D view and 360 chips, with an info popover; no section, nothing to share), hidden unless there is a link and the device is online; the link opens in a new tab with `rel="noopener noreferrer"`, locale `ru-RU` for ua and ru, `en-US` otherwise (they have no uk-UA). Not offline-cached: it is a link out.
- About: `tuning3d` feature and source (plain tile, no logo cleared); `releases.ts` 2026-11-04 (`improved`, so not mailed).

## Virtual showroom `/showroom` (2026-11-04) ✅

Route name chosen to stay technology-neutral, so AR / XR can join 360°, 3D and tuning without a rename.

- **Data:** no new tables. One in-memory catalog (rebuilt hourly) from `car_models_360`, `winner_360`, `car_models_3d` and `tuning_links`; entries merge on `tuningMakeKey(make)` + `tuningKey(model)`. Measured on the dev DB: 2,184 entries (360°: 479, 3D: 1,129, tuning: 1,500).
- **API:** `GET /api/showroom?q&kind&offset` (48 per page, per-kind counts) and `GET /api/showroom/detail?brand&model` (404 when empty); `SHOWROOM_THROTTLE`, `LOOKUP_CACHE`. Shared contract and helpers in `packages/shared/src/showroom.ts` (+ tests).
- **Web:** `routes/showroom/` (search debounced into `?q=`, kind chips `?kind=`, cards with a button per kind). Entries open in `Model360Modal` / `Model3dModal` (new `hideShare` prop) via `ShowroomViewer`; 3DTuning is a link-out modal per generation. AR / XR teaser card states only what works today (AR inside the Sketchfab viewer).
- **Navigation:** sidebar (after Compare), home `QuickLinks`, `/sitemap` page, `STATIC_PAGES` ua/ru/en, `ROUTE_TITLE_KEYS`.
- Also fixed a duplicated `tuningQuery` in `queries.ts`.
- **Not done yet:** `releases.ts` / `latest.ts` note, `AboutRoute.tsx` entry (tracked in PLAN.md).

## Official OEM links in the showroom (2026-11-04) ✅

Research first: only premium makes expose stable configurator links and allow scraping; mass-market configurators are per-market apps (Toyota disallows them in robots.txt, Mercedes / Tesla / Porsche return 403), so there is no 3DTuning-style year match for them.

- **Data:** `registry.oem_links` (migration 0097), loaded by `ingest-oem-links.ts`; 29 links for 5 makes. Link-out only.
- **Showroom:** new kind `oem` (`SHOWROOM_KINDS`, `nOem`, `counts.oem`, `detail.oem`), `ShowroomOemModal`, filter chip "Official".
- **Tests:** `scripts/src/oem-links-parse.test.ts`.

## Sidebar groups, ZAKON font, About and releases (2026-11-04) ✅

- **Sidebar:** links split into six groups (search, stats, personal, read, interactive, misc) with hairline separators, definitions in `components/sidebar-groups.ts`; settings / admin join "personal" when signed in or admin; `text-sm`, tighter padding; footer links (contact, sitemap, data status, feedback, privacy, terms). `/sitemap` regrouped the same way.
- **ZAKON font:** `scripts/src/fetch-zakon-font.ts` (`pnpm fetch:zakon-font`, `--force`) downloads Zakon-Regular/Bold.otf from mincult.gov.ua into `apps/web/public/fonts/zakon/` (gitignored); `@font-face` paths fixed. 2026-11-05: prod served the SPA shell for `/fonts/zakon/*.otf` because the CI build never had the font; `deploy-web.yml` now runs `node scripts/src/fetch-zakon-font.ts` (Node 24 strips types) before the build. Verified live: real OpenType files, both faces `loaded`.
- **Showroom polish:** layouts (`?layout=`), Wikimedia thumbnail fallback, shareable `?open=&show=` state, skeletons.
- **Docs / About:** `TESTING_PLAN.md` added (integration and e2e plan, nothing built). About: `showroom` feature + brief and the `oemLinks` source; `releases.ts` 2026-11-04 gained the showroom (`new`) and sidebar (`improved`) items.

## Air-raid alerts: poller, region chip, `/alarms` (2026-11-04) ✅

Plan and live API findings: `docs/alarm-plan.md`.

- **Step 1 (deployed, verified on prod):** `apps/api/src/alarm/` polls Ukraine Alarm every 30 s (pauses on 429) and serves `GET /api/alarms` from memory, one entry per oblast (`full` / `partial`, level, types, areas). Contract in `packages/shared/src/alarm.ts`. `ALARM_MOCK=true` for dev.
- **Step 2:** `RegionAlarmChip` on the plate result (shared `alarmsQuery`, `enabled: !!region`, refetch 60 s while visible). Nothing is shown for no region, no alert, loading or 503.
- **Step 2b:** `/alarms` (`routes/alarms/`): own discrete map (whole / partial / none) plus a text list, so colour is never alone. 503 shows "no data" and no map. Checked in the browser: live full + partial, empty list, 503.
- **Step 3:** `alarm` background layer (`AlarmBackground`, `BACKGROUND_MODES`, picker / share link / `/relax` pick it up automatically; `defaultMode` tolerant via `.catch`). Sitemap page entry added.
- **Rules:** fail closed; online-only (no `schemas.ts`, no `offline-cache.ts`, not in link previews); wording informational, never a weapon name.
- **Docs / About:** `releases.ts` item (`new`), About `alarms` feature + `ukraineAlarm` source (ua/ru/en).

## Air-raid alert history ingest (2026-11-04) ✅

Step 4 of `docs/alarm-plan.md`. Per-oblast rollup chosen over raw rows (seed 527 KB instead of ~8-10 MB; raion detail dropped).

- `registry.alarm_history_daily` (migration 0098), `scripts/src/alarm-history-parse.ts` (+ test), `alarm-history-csv.ts`, `ingest-alarm-history.ts`. Real run: 299,275 official + 120,357 volunteer rows, 0 skipped, 56,800 day rows.
- Fixed the `ingest:ratings:csv` chain: it named `oemlinks` but had no command for it (names and commands are positional); both `oem-links:csv` and `alarm-history:csv` are in now.
- About `sirenDataset` source (MIT, eTryvoga). Not done: daily refresh cron, step 5 page.

## Air-raid alert history page (2026-11-04) ✅

Step 5 of `docs/alarm-plan.md`. Built as a section of `/alarms` (no new route, so no new-route checklist), not of `/road-safety`.

- `GET /api/alarms/history?year=` (own controller / service / pure helpers + test in `apps/api/src/alarm/`), edge-cached with `STATS_CACHE`, throttled, Cloudflare rule entry `/api/alarms/history` in `docs/deploy.md` (to add to the live rule after deploy).
- `AlarmHistorySection`: year picker, official / volunteer switch, estimated-end share, map (hours under alert or alert count) and a per-region table (alerts, time, longest alert, crashes, deaths), footnotes for the honesty rules. Checked in the browser (phone width, volunteer switch, 404 state).
- Docs / About: `releases.ts` item, About `alarms` feature text, `features-reference.md`.

## Air-raid alerts: active list and today stats (2026-11-04) ✅

- `/alarms` list now shows start time and duration per area (grouped by oblast, searchable); new recorder table `registry.alarm_events` (migration 0099) filled by the poller; `GET /api/alarms/stats` + `AlarmStatsSection` (total, longest, shortest, by hour, by oblast). Details in `features-reference.md`.

## War-loss figures on `/alarms` (2026-11-05) ✅

General Staff "approximate" figures of Russian losses, relayed by the community API `russianwarship.rip/api/v2` (third-party, no docs / SLA; `zsu.gov.ua` blocks bots). Decisions (owner, 2026-11-05): section on `/alarms` only (no `/losses` page), full daily history stored, Ukrstat only checked this round.

- **Data:** migration `0100_war_losses_daily.sql` / `warLossesDaily`: `day` PK, `day_number`, `resource`, `stats` + `increase` as jsonb keyed by category (a new upstream category needs no migration). `pnpm ingest:losses [--dry-run]` (`scripts/src/ingest-losses.ts`, job `losses` in `jobs.ts` + `run-ingest.sh`) pages `/statistics` (**limit max 50**, upstream answers 422 above that) and upserts ~1,713 days (2022-02-25 ...). **`increase` can be negative** (upstream corrections), so the contract allows it. No seed CSV (the script is the source and is cheap).
- **Daily fetch:** `LossesService` (`apps/api/src/losses/`) fetches `/statistics/latest` on start and every 30 min (6 h until 2026-11-06) and upserts; failures are only logged; two instances (blue/green) are harmless. Reads never touch upstream.
- **API:** `GET /api/losses` (newest day: totals, increase, `sourceUrl` only when http(s)) and `GET /api/losses/history?category=` (one category, oldest first, days without a value skipped). `LOSSES_CACHE` (30 min edge; was `STATS_CACHE`), `LOSSES_THROTTLE`, 404 while the table is empty, not in `PUBLIC_API_PATH_PREFIXES`. Contract + the 15 `LOSS_CATEGORIES` + `LOSSES_SOURCE_URL` in `packages/shared/src/losses.ts` (own file, offline cache untouched).
- **UI:** `LossesSection` (LazySection under `AlarmStatsSection`, inside `LoadErrorBoundary compact`): 15 category buttons (total + signed daily change), a hand-rolled SVG running-total chart of the picked category (`losses-helpers.ts`, tested), "approximate" wording in the title, intro and footnote, date, day number, link to the source post. Names `losses.cat.*` (ua/ru/en; `/terms` is 404). About `SOURCES` credit `russianWarship`. Error / 404 hides the section.
- **Deploy:** run `run-ingest.sh losses` once after the migration; add `/api/losses` + `/api/losses/history` to the Cloudflare Cache Rule (`docs/deploy.md`).

### `/alarms` polish round (2026-11-05) ✅

- **Losses:** shareable infographic (`lib/losses-infographic.ts`, `LossesInfographic.tsx`, tested) and a details modal (`losses.view.details`, `losses.close`) instead of an always-open chart; the section id is in `share-section.ts`.
- **Map and list:** `AlarmMap` zooms and drags; alert types get names (`alarms.type.*`) and icons (`alarmTypeIconOf`, incl. chemical / radiation / other); `ActiveAlarmList` starts collapsed.
- **Ops:** job `losses` runs daily at 04:50 (`infra/vps/ingest.cron`, repairs gaps) and has a `/data-status` row (`datasets.ts` + `data-status.service.ts` `max(day)`). Seed CSV not needed.
- **Docs/UI:** About gets a `losses` feature + brief and a fuller `alarms` text; `releases.ts` day 2026-11-05.

### Ukrstat population - check result (2026-11-05, nothing built)

`DF_POPULATION_STRUCTURE` 8.0.1: `REGION` is **KATOTTG** (`UA` + 2-digit oblast code + zeros + a suffix, e.g. Kharkiv `UA63000000000041885`; `UA00000000000000000` = Ukraine; 28 values: 24 oblasts, Kyiv city `UA80...`, Crimea `UA01...`, Sevastopol `UA85...`), not the plate-region names, so a KATOTTG -> `REGIONS` map is needed. Indicator `PNMI_01` = size of the existing population (`PNMI_02` = permanent; `PNMI_03/04` = averages), key `PNMI_01.<region>._T._T._T.A`. **Latest annual year is 2022** (national 41,167,335, the pre-invasion 1 Jan 2022 figure); Crimea and Sevastopol stop in 2014. Per-100k figures would therefore use a pre-war denominator, which must be said on the page.

## `/alarms` views: Cars and regions, Rhythm, Roads, Alerts vs fleet (2026-11-05) ✅

Goal (owner): keep the classic alarm page as is and add alternative views on the **same live red / yellow map**.

- **Shell:** `?view=` tabs (`views.ts`, `AlarmsRoute`), `LiveView` = the old page unchanged, `AlarmMapCard` = the shared map card, `AlarmMap` gained `overlay` and `onSelectRegion` / `selectedRegion`. One `alarmsQuery` for all views.
- **Cars and regions:** fleet chips (5 modes of the `/stats` map, reusing the region rollups and `spreadLogos`) + `RegionCard` (alert status, fleet, last year alerts / hours next to crashes / deaths). No new API. Checked in the browser (desktop, 390 px phone, forced 503: only neutral fills, card says "no data"). Fixes after the check: chips moved above the region names, brand logos on white chips in the card.
- **Rhythm:** 24-hour chart of today's alerts vs crashes by hour (shares of own totals). Owner chose "today only" (no backend work); the multi-day and hourly-history options stay open.
- **Roads:** `RoadsView` draws `roadSafetyHazardsQuery` (hazard / concentration toggle) as neutral blue dots (size = crashes over 3 years) via the overlay; `AlarmMap` overlay context gained `project(lon, lat)`. Clicking a region shows its deaths / crashes (`roadSafetyRegionsQuery`) and section count. Dots with missing or out-of-Ukraine coordinates are skipped (`roads-helpers.ts`). No new API. Checked in the browser (desktop); phone and forced 503 not checked.
- **Alerts vs fleet:** `FleetView` + `FleetScatter` (plain SVG, x = EV / diesel share of the regional fleet from `region-facets`, y = hours under alert from the official history source). One dot per region with both numbers (`scatterPoints`); no trend line, no correlation coefficient, no score on purpose; a boxed "correlation, not cause" note under the chart. Hover / focus highlights the region (map outline via `selectedRegion`, caption), click pins it. The note states the covered days (`firstDay` - `lastDay`), because the history year can still be running. Shares of the fleet, not per-capita. Checked in the browser (desktop). Limitation: on desktop the map and the chart are not on screen together, so the map outline is out of view while hovering.
- **URL state:** `view-params.ts` keeps a view's choice (`?mode=` Cars, `?kind=` Roads, `?fuel=` Fleet) and the selected region (`?region=<plate-region name>`) in the URL with `replace` (no history spam); defaults are left out, unknown values fall back. A tab switch drops the view-own params and keeps `region`. Checked in the browser on a 390 px phone: a shared link restores the state, forced 503 still fails closed (Fleet), back button works.
- **Not built yet (owner skipped, 2026-11-05):** fleet age on the scatter (a third option of the Electro / Diesel toggle; needs a new region rollup), Rhythm over many days (range switch on the Rhythm tab), scatter placement next to the map. None needs a new tab.
- **Docs/UI:** `features-reference.md` "Views / tabs", About `alarms` text, `releases.ts` day 2026-11-05.

## DREAM recovery view on /alarms (2026-11-06) ✅

Owner decision: keep all war-related stats on the one `/alarms` route, so DREAM became a new tab, not a new route. Research (licences of reukraine.shtab.net, ACLED and DREAM) concluded: shtab.net has no licence (link only), ACLED needs a registered EULA (not built), DREAM has a public API.

- **Data:** migration `0102_dream_projects.sql` / `dreamProjects`; `pnpm ingest:dream` (job `dream`, cron 05:10, incremental by `updated_at`, `--full` for the first load). Verified live: 16,172 projects, API needs no key, details one call per project, locations are KATOTTG codes (no coordinates), committed funding in UAH.
- **API:** `GET /api/dream/summary` (per plate region + country; cancelled left out); contract `packages/shared/src/dream.ts`.
- **UI:** `?view=recovery` (`RecoveryView`): alarm map + a marker per region (projects or funding) + region / country card with status and kind-of-work breakdown; strings `alarms.recovery.*`, About `SOURCES` credit, `/data-status` row.
- **Not built:** ACLED (licence), shtab.net (no licence), sector split, community level.

## UI polish round, faster war-loss sync, data-status notes (2026-11-06) ✅

Triggered by a phone review of the home page, /read, /auctions and /alarms.

- **Home "new lots" (`HomeAuctionsSection`):** each row is two lines: name + price, then month/region + plate/VIN link.
- **Search "+" hint (`SearchField`):** the tooltip shows only for hover-capable pointers (`@media (hover:hover)`) and stays hidden after a click until the pointer leaves / the toggle blurs (touch kept it stuck).
- **/read hub:** cover images are `aspect-[21/9]` below `sm` (desktop crops unchanged).
- **/auctions tiles:** median / total sale use `formatPriceCompact` ("2,3 млрд грн") when the full price is over 11 characters; the exact sum sits behind an `InfoPopover` "?".
- **/alarms losses chart:** a pulsing skeleton of the same height replaces the chart while `history.isPending` (topic switch), so nothing shifts.
- **Why /alarms lagged a day:** upstream already had day N while we showed N-1: 6 h API poll + 6 h `STATS_CACHE` at the edge + 1 h SWR (up to ~13 h). Now `LossesService` polls every 30 min and `LOSSES_CACHE` = `max-age=300, s-maxage=1800, stale-while-revalidate=600`. Upstream publishes the new day once, usually in the Kyiv morning (after the General Staff post); the data is JSON (the infographic is not parsed) and past days can be corrected later. If the Cloudflare Cache Rule uses a fixed edge TTL instead of the origin header, it needs the same change.
- **/data-status:** optional `Dataset.noteKey` prints an extra line under a source; used by `losses` (`dataStatus.note.losses`, ua/ru/en).
- **Docs/UI:** About `play` text + a "third-party games" source, `releases.ts` day 2026-11-06.

Stage G3 step 1 of `DATASETS_PLAN.md`, 2019 added (2026-11-06). Runbook: mileage-per-age check for cars (class 4, miles) 2019 vs 2021/2022 (median at age 3: 25.5k / 22.1k / 21.3k mi, age 10: 77.6k / 78.8k / 76.7k, so same unit, COVID explains the low 2021-22 young cars), backup (`scripts/.data/mot/backup-before-2019.csv.gz`), `pnpm ingest:mot --dir <folder> --years 2019 --merge` (31.66M tests indexed, 1,991 tracked models in the run, diagnostics `noMileage` 90,822, `implausibleMileage` 71,331, `itemTestMissing` 4,169,745), `pnpm export:mot:csv` (seed 3.59 -> 3.91 MB, 301,898 lines). `mot_meta.years` = 2019, 2021-25 (2020 file is in the folder but not loaded). No code changes.

Stage G3 closed (2026-11-06): measured the 2005/2006 files (key census, Lada Samara alias) and decided to skip the old era; numbers and reasoning in `DATASETS_PLAN.md` "G3 measurements". Only 2019 was added (entry above). No code changes.

MOT seed auto-load (2026-11-06). The MOT seed was not in the image and `seed-if-empty` skipped filled tables, so a new year never reached prod by itself. Built: `.dockerignore` un-ignores `scripts/seed-data/mot.csv.gz` (+3.9 MB), `mot-store.ts` `readMotSeedYears` / `motSeedNeeded` / `loadMotSeedIfNewer` (replace only when the seed has every loaded year plus at least one more; never a downgrade; equal years = no-op), called last in `seed-if-empty.ts` (runs after `deploy-api.sh` migrations and at the end of `deploy-ingest.yml`). Tests: `mot-store.test.ts` (`motSeedNeeded`). Local run: "mot: loaded years are current, skipped". Data-status row: name lists the years, `refreshedOn` 2026-11-06.

About + releases sync (2026-11-06). New About source `ocha` (UN OCHA COD-AB outlines, CC BY-IGO; it was in `/data-status` but not credited; `AboutRoute.tsx` `SOURCES` + `about.source.ocha` ua/ru/en), `about.source.mot` now names the loaded years (2019 and 2021-25), and a `data` item for MOT 2019 on the 2026-11-06 day of `releases.ts` (`LATEST_RELEASE_DATE` unchanged). The About feature list (`FEATURES`, 50 keys: a brief grid card, then the full list card) already sits between the main card and the sources card, so nothing moved. CLAUDE.md + CLAUDE_RULES.md were re-measured (3.5 KB + 2.4 KB): already slim, no cut that would not lose a guard rail.

## Compare queue, Latin share links, link previews (2026-11-06) ✅

Follow-up to `/compare` after a phone review. Conventions are in `features-reference.md` "Compare queue" and "Share + link preview".

- **Queue chip (`CompareChip`):** "Add to compare" (one chip) -> double chip "Remove from compare" + "⚖️ Compare →" once queued. Store `useCompareTray` is persisted in localStorage (`carsua.compare-tray`, max 6, refs as URL text re-parsed on read). Shown on the plate card, VIN card, model page, size section, **favourites and history rows** (`LocalRecordRow`).
- **`/compare`:** `CompareQueue` (each queued car a differently coloured chip, A / B buttons, remove, clear), the same chip in every slot header, a → link to the plate / VIN card, a "?" popover explaining the source chips (`compare.coverage.about`), a "Copy link" button, and the saved comparisons list also below the results.
- **Latin plates in links:** `parseCompareRef` / `formatCompareRef` moved to `@carplates/shared` (`compareRef.ts`), plate written as `plate:BE6756HE`.
- **Link preview:** `ComparePreviewService` (`apps/api/src/spa/compare-preview.ts`) feeds `SpaController` (title `A vs B | Cars UA`, description, `og:image`) and `OgController` `GET /og/compare.png?a&b&lang`. `noindex`.
- **Tests:** `compare-tray-store.test.ts`, `compare-preview.test.ts`, `spa.controller.test.ts` (pair tags), `ref.test.ts`.
- **Not browser-checked** (typecheck + unit tests only): chip colours, the "?" popover, the OG card layout.

## Data status counts + run history, small UI rounds (2026-11-06) ✅

Conventions: `features-reference.md` "Data freshness" and "Small UI rounds".

- **/data-status:** "Records in our database: N" under every source (`counts` in `/api/data-status`; OCHA outlines use `staticCount` 1935), "Data update history (N)" card (cadence chips with counts + timeline of the last runs, smooth scroll and flash to the tile), group headings show their size, order `minutely`, `live`, daily ... `frozen`. Test: every cron job has a dataset.
- **Alert map:** fullscreen shows the whole country (meet), no black bars from the old strip layout.
- **History:** search box (`filterHistory`).
- **Engines:** non-matching generation engines collapse into "Other engines".
- **Search field:** "+" tooltip removed, unused `search.advancedHint` deleted.
- **Docs:** About `dataStatus` / `account` feature texts extended (no new source), release items on the 2026-11-06 day, CLAUDE.md re-measured (3.5 KB, no cut that would not lose a rule).
- **Verified:** typecheck (api, web), data-status tests. **Not browser-checked:** the timeline dots, chip scroll animation, fullscreen on a phone.
- **After deploy:** API first (new `counts` / `history` fields); the page tolerates an old API (both default to empty).

## Wiki photo colour filter, web (step 5, 2026-11-06)

Plan: `docs/wiki-recolor-plan.md`. The hero photo of a model is repainted to the registry colour when it differs from the photographed paint.

- **Data flow:** `getWikiRecolor` / `getWikiPaintMask` (`lib/api.ts`), `wikiRecolorQuery` / `wikiPaintMaskQuery` (`lib/queries.ts`, `retry: false`, not offline-cached), `use-wiki-recolor.ts`, `wiki-recolor.helpers.ts` (`wikiRecolorTarget`, `coverRect`, `paintLayer`), `WikiRecolorCanvas.tsx`.
- **UI:** pill `[swatch] Colour filter: on|off` top-right of `WikiHeroImage`, note under the photo, credit "(modified: colour)"; i18n `wiki.recolorOn|Off|Note`, `wiki.imageCreditModified` (ua/ru/en), colour names from `vehicleColor.*`.
- **Store:** `wikiRecolorEnabled` + `carplates.wikiRecolor` (default on).
- **Tests:** `wiki-recolor.helpers.test.ts` (every skip case, cover-crop maths, layer), `WikiHeroImage.test.tsx` (button only when applicable, off state, mask / request error, toggle). Canvas pixels are not covered by jsdom.
- **Browser-checked (2026-11-06, Audi A1 2012, white photo):** red plate -> canvas and `<img>` have the identical box (700x320, `object-fit: cover`), opacity transition 0.3s, pill `aria-pressed`, credit "(изменено: цвет)`and the note show; toggling off removes canvas, note and credit, persists in`carplates.wikiRecolor` across a reload and no mask is fetched while off; a white plate of the same year shows no pill, canvas or credit. No console errors. Nothing to fix. Not covered: the mask alpha is read from a canvas, so very low-alpha shading is quantised by premultiplication (weight is low there, expected invisible).

## Wiki photo colour filter, rollout (step 9, 2026-11-06)

Plan: `docs/wiki-recolor-plan.md`. The scan runs as a scheduled job; the owner reviews a sample before the filter is trusted.

- **Job:** `wiki-paint` in `scripts/src/jobs.ts` (`tsx src/wiki-paint.ts --limit 1500 --rps 1`, timeout 120 min), `run-ingest.sh` usage line, `infra/vps/ingest.cron` (nightly 00:30), `HC_PING_WIKI_PAINT` in `deploy-ingest.yml`, `/data-status` row `wikiPaint` (`datasets.ts`, `data-status.service.ts` counts `wiki_image_paint`, note `dataStatus.note.wikiPaint` ua/ru/en), `SCHEDULE.md` row.
- **CLI:** `--order popular|url|random` (default `popular`: photos of the models with the most `stats_by_model.total_rows` first, unmatched keys last; replaces `--random`), orphan cleanup after every non-dry run (`wiki_image_paint` rows no `ok` `wiki_image` row uses; skipped when there are no `ok` photos at all; `--keep-orphans` opts out), `--out DIR` also writes contact sheets `sheet-N.jpg` (`wiki-paint-sheet.ts`, original beside the red preview, 18 photos per page), run time logged.
- **Model:** SegFormer q8 (~15 MB) downloads on the first run into `scripts/.data/wiki-paint/hf-cache`, which is the `ingest-data` mount on the VPS (persists between runs; ingest container limit 2 GB).
- **Owner only:** apply migration 0101 on the VPS, the Cloudflare Cache Rule, schedule the job, gallery review of the sample, commit.

## Brand pronunciation (2026-11-07) ✅

Speaker button beside the make name: popover with the respelling / IPA in the UI language and, where Commons has one, the origin-language clip with its credit. Conventions are in `features-reference.md` "Brand pronunciation"; plan, probe and step notes in `docs/brand-pronounce-plan.md`.

- **Steps done:** probe (46% of makes had a form on Wikipedia, so the overrides CSV became the main source), parser + tests, migration 0103 + ingest + job + seeds, overrides CSV (302 rows, 109 of 109 makes, owner read it), API + `hasPronunciation`, web popover, Commons audio (26 of 109 makes). Step 5 (Piper TTS) skipped on purpose: weak ja/ko/zh voices and about 100 clips to review by ear.
- **Tests:** parser / rows / audio helper tests in `scripts`, `brands.service.test.ts`, `BrandPronounce.test.tsx` (lazy fetch, error line, credit, no button without audio).
- **Not browser-checked:** audio playback under the production CSP, popover layout on a phone.
- **Left:** button on the decode-only VIN card and model pages; owner steps under PLAN.md "After deploy".

## CSP report sink (2026-11-08) ✅ code

Phase B step 1 of the security hardening: violations of the Report-Only CSP now reach Sentry instead of only whoever has DevTools open. Enforcement is a later, separate step (after about a week of real traffic). Design: `docs/security-checklist.md` finding #2.

- **API:** `POST /api/csp-report` in `apps/api/src/csp/` (`csp.controller.ts`, `csp.service.ts`, `csp.module.ts`, `helpers.ts`, `types.ts`, `csp-parsers.ts`). Accepts `application/csp-report` (`report-uri`) and `application/reports+json` (Reporting API batch; non-`csp-violation` entries are skipped); `registerCspParsers` in `main.ts` adds both Fastify content-type parsers. Zod body (strings capped at 2048, batch at 50), 400 on malformed JSON or shape, **204** otherwise, `Cache-Control: no-store`.
- **Noise dropped** (never reaches Sentry): `blocked-uri` empty, `data` / `data:`, `about` / `about:`, `chrome-extension:` / `moz-extension:` / `safari-extension:` / `safari-web-extension:`, or a `source-file` inside an extension. `inline` and `eval` are real violations and are kept.
- **Sentry:** `captureMessage` at `warning` through the existing SDK (`instrument.ts`; no-op unless telemetry is on). Fingerprint = directive + blocked origin (one issue per pair, not per user or page); tags `csp_directive`, `csp_disposition`, `csp_blocked_origin`; context `csp`. Query strings, hashes and opaque 22+ char path segments (share tokens) are stripped from every URL first.
- **`OriginGuard` exemption:** browsers send reports with whatever `Sec-Fetch-Site` / `Origin` the violating context has, so the guard lets `/api/csp-report` through (`CSP_REPORT_PATH`). Safe: no cookie, no session, writes nothing but Sentry.
- **Throttle:** `CSP_REPORT_THROTTLE` 60/min per IP (`common/throttle.ts`), on top of the global limits.
- **Caddy:** `; report-uri /api/csp-report` appended to the (still Report-Only) policy in `infra/Caddyfile`. Same origin, so no new allow-list entry and no Sentry key in the header.
- **Cache / Cloudflare:** a POST is never cached, the response is `no-store`, and the path is on no Cache Rule. Whether Cloudflare passes the POST was **not** checked (no production scanning); it is an After-deploy step in PLAN.md.
- **Tests:** `csp.controller.test.ts` over HTTP (both content types, 204 + `no-store`, noise table, extension source, inline/eval kept, URL scrubbing, malformed bodies, `OriginGuard` exemption with a cross-site request, 429 burst per IP).
- **First prod findings (2026-11-08):** sink verified end to end (both formats 204 through Cloudflare, Sentry issues grouped, no query string). First real reports: browser-side fetches of the Social / Community sections (api.bsky.app, api.stackexchange.com, lemmy.world, from lib/bluesky.ts and lib/community.ts) were missing from connect-src; added to infra/Caddyfile (needs a Caddy reload, the one-week watch restarts from it). Second batch, same day: connect-src gets https://_.wikimedia.org (the service worker refetches every Wikimedia image in CORS mode, vite.config.ts) and https://_.disqus.com (links.services.disqus.com ping/domains). Deliberately NOT allowed: *.liadm.com (LiveIntent ad/identity scripts that Disqus injects: script, connect, frame), so enforcement will block that tracking. Ignore as non-CSP console noise: Permissions policy unload (Disqus, Chrome default), non-passive listeners, powerPreference, forced reflow. Third batch (incognito walk, same day): style-src gets https://accounts.google.com (Google sign-in button stylesheet /gsi/style). Not ours, ignore: console errors inside the Google iframe (gstatic boq-identity script, requestStorageAccess) and inside the Turnstile iframe (connect-src data:, WOFF/OTS, No available adapters): those are the vendors own CSPs. Small app note: google.accounts.id.initialize() is called multiple times (GSI_LOGGER). Enforced-view walk (DevTools header override, same day): everything passes (Google sign-in, Turnstile, Disqus, Maps, embeds, market modal, carshow360, Sketchfab, PDF, plate card) except the Telegram widget. Cause read from the public widget source: __parseFunction() eval()s the data-onauth attribute (data-auth-url takes a branch with no eval). The sink now drops *.liadm.com (IGNORED_BLOCKED_HOSTS in csp/helpers.ts; blocked on purpose, no signal) and Model360Modal allow gets accelerometer; gyroscope (Permissions-Policy console error, carshow360 tilt). OG image checked on the local API: /og/default.png and /og/BC6743PH.png are valid 1200x630 PNGs (the OG card is server-side, not touched by the page CSP; the Save-as-image plate card is client canvas). Open decision: telegram-widget.js evaluates a string as JS (script-src eval report); under enforcement the Telegram login widget may break unless unsafe-eval is allowed (not recommended) or the flow changes.
- **Telegram under enforcement (2026-11-08, option b):** widget hosted in `apps/web/public/telegram-frame.html` + `telegram-frame.js` (bot/lang from the query, validated), own CSP via a per-path Caddy header with `'unsafe-eval'`; `lib/telegram-login.ts` mounts the iframe and accepts only messages from its own origin and frame window with a Zod-valid payload; the five call sites are unchanged. Two bugs found on prod and fixed: a missing space merged two hosts in `frame-src` (browsers ignore the whole directive), and the SW denylist `$` anchor never matched the frame URL with its query (a controlled page got `index.html` inside the frame after sign-out). Lint: `public/*.js` gets browser globals.
- **Left (owner):** one probe POST, about a week of real use, then enforce (PLAN.md "Deploy-time security checklist").

## Telegram frame, PWA speech, export auctions, RealOEM chip (2026-11-07 / 2026-11-08) ✅

- **Telegram login in an isolated frame:** `public/telegram-frame.html` + `telegram-frame.js` host `telegram-widget.js` (which uses `eval`) on its own same-origin page; `lib/telegram-login` mounts the frame and accepts messages only from that frame's window and our origin, Zod-validating the payload (`postMessage` to our own origin only). `infra/Caddyfile`: `frame-src 'self'` plus a per-path CSP for `/telegram-frame.html` with `'unsafe-eval'`, so the app policy stays eval-free. The frame page stays out of the service worker's navigate fallback. Tests: message validation, mount and cleanup. Still to check on stage with the CSP enforced (PLAN "Deploy-time security checklist").
- **CSP follow-ups:** Report-Only policy widened after the sink's first findings (`accounts.google.com` styles, `api.bsky.app` / `api.stackexchange.com` / `lemmy.world` / `*.wikimedia.org` / `*.disqus.com` connect); `liadm.com` (ad scripts Disqus injects) stays blocked on purpose and never reaches Sentry (`IGNORED_BLOCKED_HOSTS`, look-alike hosts covered by a test); the 360 viewer iframe allows `accelerometer` and `gyroscope`.
- **Brand pronunciation, later rounds:** English respelling for all 109 makes; the button falls back to the browser voice (`speechSynthesis`) when a make has no Commons clip; Android PWA fix (no `cancel()` before `speak()` when idle, pick a uk/ru/en voice, keep the utterance referenced, resume a paused engine, reset the button if speech does not start within 2 s); `brandPronunciationQuery` `staleTime` 1 day and key suffix `v2` (devices had kept the first answer for 30 days); `GET /api/data-status` `gaps.brandPronounce` and an amber gap line on the tile.
- **Export:** a "Ukrainian auctions" section (SETAM / Prozorro.Sale lots: status, month, start and sale price, location) in every export format, both sources listed under "Sources"; the plate/VIN auction lots are fetched in the "copy all info" gather step. i18n `export.status`, `export.auctionsSource`.
- **Contact form:** Turnstile script is preconnected and preloaded when the form mounts.
- **RealOEM parts-catalog chip (BMW only):** `realoemUrl` / `realoemBrandUrl` / `realoemLink` in `packages/shared` (BMW WMIs only; from a VIN the link is that car's page via the last 7 characters), `PartsCatalogChip` on the result card and the catalog model / make pages; link-out, hidden offline and for other makes. i18n `partsCatalog.*`.
- **Smaller 2026-11-07 items:** alerts / losses link previews (`/og/alarms.png`, `/og/losses.png`, `/alarms?section=` text), war duration, racer immersive mode and crash vibration, header route progress line, alarm-region pulse, Cloudflare edge-traffic card in admin Statistics, active-shares counter, app version in the footer / About / What's new, lot-carousel model slide with the colour filter and original thumbnails, wiki mask 404 for an unknown id, `wiki-paint --model`, PAINT_ALGO 2.

## Wiki extra photos: colour-matched hero + photo strip (steps 7-8, 2026-11-09)

- **Web:** `useWikiPhotos` / `wikiPhotosQuery` (`GET /api/wiki/photos`, online only, silent failure). The hero takes the first `colorMatch` photo (no filter, credit "Photo of another car of this model", no refresh button), falls to the next match and then to the stored hero + colour filter when a photo fails to load, and waits for the list so it never flashes a photo it replaces. `WikiPhotoStrip` under the hero: the other photos, 4 + show more, credit link to the Commons page, zoom dialog (replaced 2026-11-12, see "Wiki photo thumbnails" below).
- **Job:** `wiki-candidates` (80 models per night, `--rps 1`, cron 01:45), `/data-status` row `wikiCandidates`, `/api/wiki/photos` added to the Cloudflare rule text in `docs/deploy.md`, controller test (also runs the Zod query pipe), root `ingest:wiki-candidates` script.
- **Review fixes (2026-11-09, 100-model dry run):** the `toy` title filter rejected every Toyota (now `btoys?b`); the job searches and analyses once per search term, because the registry holds both `daewoo` / `lanos` and `daewoo  lanos` / `lanos`. Known limits: Cyrillic brands without an alias (`заз`) find nothing; photos with no year in the title cannot be matched to a generation.

## Competitor comparison page `/alternatives` (2026-11-09)

- **What:** public page `/alternatives` (sidebar "read" group, `/sitemap`, `STATIC_PAGES` ua/ru/en, title key `nav.alternatives`, `max-w-[96rem]` - wider than the usual `max-w-6xl` on purpose, 8 columns) comparing carsua.app with
  AvtoNomera (ua.carplates.app), baza-gai.com.ua, Opendatabot, AUTO.RIA (check by VIN), RST, carVertical and CARFAX.
  Cells: ✅ free, 💳 paid report, 🟡 partial or link-only, ➖ not found on their site, ❔ could not check; each column header has a price badge and a scope line.
- **Data:** `routes/alternatives/helpers.ts` (`ROWS`, one cell per `SERVICES` entry in `types.ts`; `SERVICE_URL`, `SERVICE_PRICE_ICON`). "Only here" (`OUR_EDGE`) and "What we lack" (`OUR_GAPS`) are **derived** from `ROWS`, never typed by hand.
  Row labels `alt.row.<key>`, columns `alt.service.*` / `alt.scope.*`, ua/ru/en in the i18n JSON.
- **How the cells were filled (2026-11-09):** from the services' public pages and from screenshots of real lookups (BC6743PH on AvtoNomera, baza-gai, AUTO.RIA; a Passat report on carVertical). Press reviews only for Opendatabot's free part and price.
  CARFAX answered 403, so its column is mostly ❔. RST's home page had broken encoding: it is kept as a marketplace reference (no plate/VIN check found), not a rival.
- **Mistake worth remembering:** ua.carplates.app was first taken for our own v1 (README says v1 is `Krak86/carplates`); the screenshots showed it is a separate commercial service (AvtoNomera), so the column and the "v1 is not a rival" rule were removed.
- **Not added on purpose:** AvtoNomera's free owner block (person/legal entity + address): our open registry has no owner data and we do not want to push toward personal data.
- Also: roadmap idea "Own sale listings (limited)" (`marketplace` in `CONSIDERING_FEATURES`, shown on `/features`), About feature entry, release entry `v2.1173`, bottom links to `/about` and `/data-status`.

## Result summary strip (carVertical idea 1, 2026-11-09)

- **What:** a strip of six small cards at the top of the result card (under the header, above the value chip): wanted check, registry (last operation), crash tests, CO2, auctions (SETAM / Prozorro), recalls. Each is "Attention", "No problems found" or "No data" (dashed, untinted, `?`), plus one detail line naming the source and the date.
- **Files:** `components/ResultSummary.tsx` (view), `ResultSummary.helpers.ts` (pure card builders, tested in `ResultSummary.helpers.test.ts`), `ResultSummary.types.ts`, `use-result-summary.ts` (the queries). Strings `summary.*` in ua/ru/en; `chip-attention` tone in `global.css` (sRGB fallback, oklch on P3).
- **No new endpoints:** every query is the one a section or chip already runs (same keys, shared TanStack cache, offline groups unchanged). Crash tests count a programme only when it has the rating of this car's generation (`applicable*`), NHTSA rows are narrowed by body style like the section does; low stars (<= 2, Euro NCAP or NHTSA) is the flag.
- **Wording:** never "this car is fine". "Nothing found in <source> on <date>" with the check date; a failed request, a never-loaded list or no rating is "No data". Recalls and crash tests say they are for the model; the note under the strip repeats it.
- **Cost to know:** the strip runs its queries as soon as the card mounts (6 rating sources, 3 recall sources, fuel, wanted, auctions) instead of when a section opens. They are cached per model, so it is a one-off per model.
- Also: `/alternatives` row `summary` (carVertical 💳, ours ✅, the rest ❔ until checked), About feature entry, release entry `v2.1175`.

## Crash-test board and summary fixes, API 4xx, touch-only swipe (2026-11-09)

- **Crash boards** (`safety-stats`): doubled model names ("GX 470 GX 470", "Q7 Q7") fold into one model in `modelLeaderboard`; "BRAND MODEL" duplicates (double space) keep only the make via `split_part` in the model leaderboard and brand averages. The "?" help says score 0 is the worst grade, not missing data (ua/ru/en).
- **IIHS score** (`crashScore`): `iihsScore` needs a frontal or side impact test; head-restraint or roof-only entries return null (fixed the false "0" on the Lexus GX 470). Tests added.
- **Summary strip:** the crash tile is `attention` when an applicable IIHS crashworthiness test is Poor (`isIihsCrashTest` exported from `shared`).
- **API errors:** `AllExceptionsFilter` keeps a numeric 4xx `statusCode` from plain errors (bad CSP report body, 413, unsupported media type) instead of a generic 500 + Sentry event; `all-exceptions.filter.test.ts`. `esc()` also escapes `'`.
- **Security docs:** pentest pass 3 (two-user IDOR, upload, admin role, stored XSS) in `docs/pentest-lab.md` "Run log"; ranked remaining work in the security docs.
- **Web:** photo swipe ignores mouse pointers (`useSwipeSlide`, `WikiHeroImage`). `/read/*` English titles are keyword-first ("<keywords> | Cars UA").
- Release entry `v2.1180` (day 2026-11-09).

## Wiki photo thumbnails (2026-11-12)

- **Fix + redesign:** the strip of other model photos (`WikiPhotoStrip`, step 8) had no width cap, so on prod it stretched to the page width as a grid of big photos with "Show more photos". Replaced by one row of small thumbnails (`h-12 w-16`, like `UaAuctionHero`) inside `WikiHeroImage.tsx`, capped at `max-w-content`, scrolling sideways. A click sets `pickedUrl` and swaps the hero to that photo (no filter, other-car credit in the hero badge); a "Stored photo" thumbnail returns to the stored hero when there was no colour match; the filter slide thumbnails come first when they apply.
- **Removed:** `WikiPhotoStrip.tsx`, `wiki.photoStrip`, `wiki.photoStripNote`, `wiki.photoMore`, `wiki.photoLess`, `wiki.photoAlt`; added `wiki.photoStored`. The Commons link per photo is gone (the credit is text in the hero badge).
- **Tests:** `WikiHeroImage.test.tsx` covers the thumbnail row and the swap. `LATEST_RELEASE_DATE` bumped to 2026-11-12.
- Release entry `v2.1182` (day 2026-11-12).

## Deploy plumbing shared across workflows (2026-11-12)

- **Why:** the four deploy workflows (`deploy-api|web|ingest|alpr.yml`) repeated the same GHCR build job, Cloudflare purge `curl`, env-file writing (`emit` + `umask 077` ssh) and the VPS `.env` tag / health-wait snippets.
- **Composite actions** (`.github/actions/`): `build-image` (buildx, GHCR login, push `:sha` + `:latest`, outputs `owner`), `cf-purge` (purge by `files` or `prefixes`, skips when the token or zone is unset, `warn-on-failure` for the best-effort api steps); `ssh-setup` already existed.
- **Helpers:** `infra/ci/lib.sh` on the runner (`emit`, `push_env`), `infra/vps/lib.sh` on the VPS (`set_env`, `wait_healthy`, enters `/opt/carsua/compose`). Each deploy rsyncs `lib.sh` to `/opt/carsua/compose/` before the script that sources it runs, so there is no manual VPS step.
- **Scripts:** the inline ingest / alpr heredocs became `infra/vps/deploy-ingest.sh` and `deploy-alpr.sh`; `deploy-api.sh` uses the helpers. The ingest and alpr `paths` triggers gained the new scripts, `lib.sh` and `.github/actions/**`.
- **Dependabot:** `github-actions` lists the three action directories (composite actions are only scanned when listed).
- **Verified on prod (run of 2026-11-12):** all four deploys green; api blue/green, migration and `seed-if-empty` ran through `lib.sh`; both Cloudflare purges returned `"success":true`. The public `/healthz` 403 warning is the existing Bot Fight Mode advisory.
- **Verified by hand (2026-11-13):** Deploy ingest (#87) and Deploy ALPR (#11) dispatched with no path change, both green with no warnings. The `lib.sh` + script rsync worked on its own; ingest logged `ingest image … ready; crontab installed` and `seed-if-empty: ok`, ALPR logged `alpr healthy`.
- **Gotcha:** Prettier rewrites flow-style `inputs: { description: a, b }` and splits at commas; action inputs are written in block style.

## GDPR and cookie consent: cookieless analytics, click-to-load embeds, shorter backups, legal pages (2026-11-13)

- **Decision:** no cookie banner. Nothing non-essential is stored on the device: PostHog runs with `cookieless_mode: 'always'`, `persistence: 'memory'`, autocapture, session replay, surveys and dead clicks off (`apps/web/src/lib/telemetry.ts`, options pinned by `telemetry.test.ts`; project-level autocapture, heatmaps and web vitals are off too). Research and rationale: `docs/privacy-compliance.md`.
- **PostHog EU:** new EU project (348169), `VITE_POSTHOG_HOST=https://eu.i.posthog.com` plus the new key in the GitHub vars, server HogQL proxy pointed at the EU host. Verified: events go to `eu.i.posthog.com`, no `ph_*` cookie or localStorage key. The US project is left alone until it is not needed.
- **Click-to-load embeds:** `RegionMap` (OpenStreetMap), `DiscussRoute` (Disqus), `NearbyServices` (Google Maps, also from a `?section=nearby` link) and a shared `LiveBackground` layout (`SharedLayoutPrompt`) show a placeholder until a click; `ThirdPartyNote` in the YouTube player modal. ua/ru/en strings, tests: no iframe before the click.
- **Backups:** `backup.sh full` excludes the `app` schema (account data lives at most in the nightly dump, 14 days). `AccountPurgeService` writes a deletion ledger (`deleted/<uuid>` in the shares bucket, no PII, ledger first), and `infra/vps/restore-replay-deletions.sh` re-applies it after a restore (`ENV_FILE` and `PG_CMD` overrides for a scratch DB). Bucket rules: 15 days on `deleted/`, the 8-day rule scoped to `shares/`. `docs/deploy.md` "Restore from R2" updated.
- **Legal pages:** Privacy rewritten in ua/ru/en (controller shown as "carsua.app" plus the Contact page, legal bases, cookie and retention tables, processors, rights), `routes/LegalRoute.tsx` + `routes/legal/LegalTable.tsx`. Retention: shares 7 days (unblurred original 1 h), deleted account 14-day grace, backups 14 more days, sync tombstones 30 days.
- **Deletion test (2026-11-13, throwaway account, VPS):** delete ends sessions and removes the shared photo and its R2 object at once; restore on sign-in; after a back-dated purge every `app.*` count is 0 and the ledger lists the id; replay on a scratch DB removes it. Results in `docs/privacy-compliance.md` Step 5. The old share link answers **410**. `email_challenges` for the address are cleaned a day after expiry, not by the purge.
- Release entry `v2.1219` (day 2026-11-13), About account feature mentions deletion.

## Crash-test stars chip, CO2 vs breathing, data-status history, docs move, About (2026-11-13 / 2026-11-14)

- **Combined crash chip** (`SafetyStarsChip.tsx`, `SafetyRatings.helpers.ts`): one "N / 5 crash test" chip on the result card, the average over the star-based programmes that tested the generation (Euro NCAP, NHTSA, JNCAP, KNCAP; zero and missing ignored, C-NCAP and IIHS excluded). Loaded in the background, click goes to the crash-test section. Tests in `SafetyRatings.helpers.test.ts`.
- **CO2 vs a person** (`CO2Badge.helpers.ts`): `humanDaysPer100Km` = g/km x 100 / 1000 / 1 kg a day (`HUMAN_CO2_KG_PER_DAY = 1`), shown as "like N people breathing for a day" with an info note that breath is part of the natural carbon cycle.
- **Install page:** the "Best practice for PWAs" section (`install.best.*`) is gone (developer-facing).
- **Data status** (`RunHistory.tsx`, `data-status.service.ts`): the update history lists every source with its last update date, not just the latest runs; the unused shared type was removed.
- **Telemetry:** PostHog heatmaps and performance capture pinned off in `telemetry.ts` (a cookieless-mode requirement).
- **Docs / CI:** secondary plan files moved from the repo root into `docs/` (`WANTED_PLAN.md` and others; references in migrations, scripts and `ingest.cron` updated); Deploy ingest skips releases.ts-only changes (`deploy-ingest.yml` path ignore); the shared deploy plumbing workflows were also tidied twice. Dependabot minor-and-patch group (35 updates) merged 2026-11-12, pins unchanged.
- **About:** new `privacy` feature + brief entry (ua/ru/en), safety and fuel entries mention the star chip and the breathing comparison. No new external data source this period: the Wikimedia, PostHog (EU), Disqus, OpenStreetMap, Google Maps and YouTube source texts were already updated on 2026-11-09 and 2026-11-13.
- Release entry `v2.1342` (day 2026-11-14), `LATEST_RELEASE_DATE` bumped to 2026-11-14.

## PostHog data finally arrives + admin browser / device / OS breakdown (2026-11-17)

- **Symptom:** admin Statistics PostHog card read 0 visitors / 0 pageviews (7 and 30 d) while the Cloudflare card (edge, independent of PostHog) had thousands. Network showed `POST eu.i.posthog.com/e/` -> 200 `{"status":"Ok"}`, CSP and GitHub vars (`VITE_POSTHOG_KEY/HOST`, `POSTHOG_PROJECT_ID/API_HOST`) were right, and the PostHog dashboard only showed "Sample data" placeholders.
- **Cause 1 (project setting):** "Cookieless tracking" was off in the EU project, so PostHog discarded every cookieless event after a 200 (Activity > Event ingestion warnings: 668 discarded `$pageview`/`$pageleave`/`plate_searched`). Fixed by enabling it and pressing Save (Settings > Web analytics). Discarded events are lost; counts start 2026-11-17. The setting is per project, so a new project needs it again.
- **Cause 2 (code):** PostHog starts on idle / first interaction (`lib/telemetry.ts`), so with `capture_pageview: 'history_change'` the landing `$pageview` was not reported. Now `posthog.capture('$pageview')` runs right after `init`, and a `before_send` hook drops a same-URL `$pageview` fired within 2 s (the SDK's own, if any). Covered by `telemetry.test.ts`.
- **Feature:** `GET /api/admin/analytics` also returns 30 d unique-visitor breakdowns by `$browser`, `$device_type`, `$os` (top 8, optional `browsers`/`devices`/`os` in `adminAnalyticsResponseSchema`); `AdminStatsTab` shows them under the PostHog tiles ("-" when empty), ua/ru/en labels `admin.stats.browsers|devices|os`.
- **Verified on prod 2026-11-17:** Activity > Events shows `$pageview` + `plate_searched` for `cookieless_*` persons; admin card shows 1 visitor / 2 views, top paths `/` and `/KA5675MT`, Chrome / Desktop / Windows.
- **Caveats:** cookieless counts a person once per day (daily-rotating hash), so the 30 d "visitors" tile overcounts true uniques; with cookieless on, PostHog does no GeoIP or bot enrichment (no country breakdown there). Release version `v2.1359`.

## Strict script-src, phase 1 (2026-11-17) ✅ code

Follow-up the same day (details in PLAN.md "Strict `script-src` phase 1"): prod header verified; Cloudflare's injected JS Detections inline snippet is the only remaining script violation (left on, filtered in the sink via `'report-sample'` + `isNoise`); **regression found and fixed:** the lazy `exifr/dist/lite.esm.mjs` import threw on `parse(file, { pick })` (`undefined is not iterable`), `readPhotoMeta`'s `catch` returned `null`, so photo date + GPS vanished. `pick` is gone; verified in Node against a real Samsung JPEG (lite: date + GPS OK, full build same). Lesson: a bundle-size swap (full to lite build) needs a real-file check of the feature, not only a build. Sentry then showed `wasm-eval` (ONNX / transformers.js) and `blob` script reports that block enforcement. Next (same day): `'wasm-unsafe-eval'` added to the site `script-src` (CARSUA-2B); CARSUA-27 fixed by upgrading http://i.infocar.ua news thumbnails to https in NewsService, CARSUA-28 / -29 need no change (see PLAN.md); offline home skeletons hidden and `/logos/` no-response fixed. Prod walk of AR + translation (same day) found: OPUS-MT model downloads need `connect-src` `huggingface.co` + `*.hf.co` (added); CARSUA-2P traced to `transformers.web` loading onnxruntime wasm from `cdn.jsdelivr.net` and running it as a `blob:` script (self-hosting is the open item, see PLAN.md); CARSUA-28 is the JSD `oneshot` POST and CARSUA-29 the Cloudflare beacon injected into `/telegram-frame.html` (both dropped in `isNoise`). Lesson: grep Sentry titles are per (directive, origin) and the console of a real walk finds blocked hosts Sentry has not seen yet (here Hugging Face), so walk every opt-in feature before enforcing.

Google CSP Evaluator marked `script-src` red for `'unsafe-inline'` and for host allowlists (`accounts.google.com`, `*.disqus.com` host JSONP). Phase 1 removes the first.

- **No inline scripts left in `index.html`:** the pre-paint theme script is `apps/web/public/theme-init.js` (synchronous `<script src>` in `<head>`, no flash); the language modulepreload script is emitted by `preloadHints()` (`vite.config.ts`, `generateBundle` `order: 'pre'`) as `assets/lang-preload-<hash>.js` and loaded with `async`. Both are precached by the service worker.
- **`infra/Caddyfile`:** `'unsafe-inline'` dropped from `script-src` (`style-src` keeps it). Still Report-Only.
- **Why not a nonce / `'strict-dynamic'`:** `/cars/*` HTML is edge-cached for a day and `/index.html` is precached by the PWA, so a per-request nonce would be shared by every visitor. Phase 2 (optional) is a build-time hash of one inline loader + `'strict-dynamic'`, with the header set by the API (`spa.controller.ts`); watch the Cloudflare Web Analytics auto-injected beacon.
- **Same day, bundle size:** `exifr` (89 KB of the 184 KB entry chunk) is now a dynamic import of its `lite` build in `lib/photo-meta.ts` (type shim in `vite-env.d.ts`): entry 184 KB -> 114 KB (33 KB gzip), lazy chunk 45 KB. `__vite__mapDeps` in the entry is Vite's lazy-import preload map (~10 KB), kept on purpose.

- **CARSUA-2P fix (2026-11-17, code, not deployed):** OPUS-MT translation no longer needs `cdn.jsdelivr.net` or `blob:`. transformers.js 4.3.2 pins `onnxruntime-web@1.31.0-dev.20260914-8d85527a0` (the app's own is 1.31.1, mixing breaks the wasm ABI), so `apps/web` has an exact-pinned alias `onnxruntime-web-dev`; `lib/ort-wasm-paths.ts` imports its `.asyncify.mjs/.wasm` (and the plain pair for Safari < 26 without WebGPU) with `?url`, `translateWithOpus` sets `env.backends.onnx.wasm.wasmPaths` and `env.useWasmCache = false` (otherwise transformers wraps the glue in a blob URL) before the first `pipeline()`. Files are emitted to `assets/` (wasm 27 MB, fetched only on first translation), outside the Workbox precache. Enforcement now needs neither host nor `blob:`.
- **CARSUA-2P verified on prod (2026-11-17):** OPUS-MT nl→uk translates with the self-hosted runtime (`.mjs` + `.wasm` from carsua.app, no jsdelivr, no `blob:`, no connect-src violation from our code). Follow-ups shipped the same day: `.wasm` served as `application/wasm` (the wrong `application/octet-stream` made streaming compile fail and the 27 MB wasm download twice; now one `wasm` request), `/api/vin/:vin` answers with the registry rows when NHTSA vPIC is down (was a 502 for a VIN our registry knows), `/telegram-frame.html` `connect-src` += `'self'` (Cloudflare beacon posts to `/cdn-cgi/rum`). Remaining console noise comes from the challenges.cloudflare.com iframe (`data:,` fetch, WOFF parse) and Chrome perf hints, not from the app.
- **CARSUA-2A closed in code (2026-11-17):** its remaining events carried the sample `window.__CF$cv$params={r:'...`, document `about`: the second script the Cloudflare JSD snippet writes into its hidden `about:blank` iframe (the iframe inherits our policy). `isCloudflareJsd` now matches `CLOUDFLARE_JSD_SAMPLES` (both prefixes); `csp.controller.test.ts` has a case for each, and a made-up inline script is still captured. Tests today: `pnpm --filter api exec vitest run src/csp` (20 pass), `vitest run src/lib/ort-wasm-paths.test.ts` in `apps/web`. VIN registry fallback: `pnpm --filter api exec vitest run src/vin` (2 pass). No test for the `.wasm` MIME entry.

## Origin lockdown H0-H4, compression, race camera, Twelve-Factor audit (2026-11-16 → 18)

Source of truth for the steps: `docs/origin-hardening-plan.md` (runbook + handoff); open boxes stay in `PLAN.md` "Origin lockdown".

- **Origin lockdown (code, `stage`):** H0 baseline (a direct hit to the VPS IP returned 200), H1 SSL/TLS pinned to Full (Strict), H2 Authenticated Origin Pulls enforced (`infra/Caddyfile` `client_auth require_and_verify`; the AOP cert is a CA-signed leaf, a self-signed CA:TRUE cert is rejected by Cloudflare; `secrets/` holds the local-only certs), H3 Cloudflare-range firewall (`infra/vps/cf-firewall.sh`: ipset + `DOCKER-USER` v4 / `INPUT` v6, `enable` = boot unit + daily cron + self-check; new VPS = `bootstrap.sh` then `enable`), H4 origin publishes only 443/tcp (compose, ufw). H5 SSH stays key-only + fail2ban, H6 Tunnel deferred, H7 ask Contabo for a new IPv4 with H10, H8 closed as moot, H9 host patched (kernel 6.8.0-149, docker-ce 29.10), H10 no in-place Ubuntu 26.04 upgrade (revisit 2027-Q2 via a fresh VPS + R2 restore). H4 is not merged to `main` until the counter test on the VPS reads 0.
- **Compression:** Cloudflare is the only compressor; a Compression Rule "Prefer Brotli over zstd" (br, then gzip) makes Chrome/Edge/Firefox get Brotli (`index-*.js`: br 33,005 B, zstd 34,481 B, gzip 33,156 B). `/api/stats/version` is deliberately not edge-cached. `caddy:2` floats within major 2. Details in `docs/deploy.md`, `docs/vps-http2-http3.md`.
- **CSP noise:** Cloudflare challenge-frame console errors (`data:,`, "No available adapters") are not ours: do not add `data:` or the challenge hosts to the policy (`features-reference` CSP report sink).
- **Race `/race` camera:** forward/back phone pitch relative to the starting hold drives a render-only camera rig (height 700-2000, FOV 90-120, eased) via `Racer.setCamera`; `RaceCredits` (MIT engine credit + PDR link) is shown in the modal and on `/race`.
- **`/features` "What's next":** "Coming soon" and "Under consideration" merged into one list with Planned / Idea / Researching chips (13 PLAN.md items added, blocked or skipped ones dropped); intro links to What's new and `/about#brief`.
- **Twelve-Factor audit:** compliant on I, III-V, VII-XII; 4 small gaps recorded in `PLAN.md` (rollback by image tag, drop `:-latest` compose fallbacks, `stop_grace_period`, JSON logs).
- **Docs added:** `docs/ai-chat-plan.md`, `docs/home-parking-cameras.md`, `docs/origin-hardening-plan.md`, Helmet header review and Contabo incident checklist (PLAN.md).

## Helmet-style headers and CSP row layout (2026-11-19) ✅

- Added to the `carsua.app` Caddy block: `Cross-Origin-Opener-Policy: same-origin-allow-popups` (never `same-origin`, it breaks the Google / Telegram popups), `Origin-Agent-Cluster: ?1`, `X-Permitted-Cross-Domain-Policies: none`; the site CSP (still Report-Only) gained `script-src-attr 'none'`. `upgrade-insecure-requests` is deliberately not in Report-Only (ignored there, one red console error per frame); add it with the rename.
- The CSP is now one directive per row in a Caddy `vars { csp_site_* / csp_frame_* }` block, joined by `{vars.…}` placeholders in each header (a Caddyfile string cannot span lines). Verified on prod with `curl -sI`: same policy text and order.
- `CARSUA-2A` was Cloudflare's injected JSD snippet on `/telegram-frame.html`: that page's policy had no `'report-sample'`, so `isNoise` could not match the sample. Added `'report-sample'` to the frame policy; the count stayed at 27 afterwards.
- Lesson: a copy of the headers in the API `onSend` made every value appear twice (`x, x`); a doubled COOP is invalid and ignored. Headers set by Caddy must not also be set by the API (the earlier `Referrer-Policy` / `nosniff` live only in `onSend`).
- Web: Sketchfab iframe `allow` += `accelerometer; gyroscope`, redundant `allowFullScreen` dropped, Google Identity `initialize()` runs once per loaded script (`initGoogleIdentity`).
- Verified on prod the same evening (PR #208, Deploy API #163 / Web #131 green): single COOP, no `upgrade-insecure-requests` in either Report-Only header, no GSI_LOGGER / accelerometer messages on a plate page, the 360 + 3D modals and the sign-in popover. `frame-ancestors` google.com source not reproduced in a fresh MCP session (Google frames only appear inside carshow360's own ads, and that frame was a 404 page); the inline `script-src` violations on every page are Cloudflare's JSD snippet (hash changes per request, left on).
- Telegram frame: the owner's console showed `static.cloudflareinsights.com/beacon.min.js` blocked by the frame's `script-src`; host added to `csp_frame_script_src` (needs a Caddy reload; hypothesis for `CARSUA-2A/29`).
- New `apps/api/src/csp/caddyfile-headers.test.ts` reads `infra/Caddyfile` and guards: every `{vars.*}` has a row and every row is used, rows are single directives, no `upgrade-insecure-requests` in Report-Only, `frame-ancestors 'self'` on both documents, COOP set once as `same-origin-allow-popups`, `apps/api/src` never sets COOP / Origin-Agent-Cluster / X-Permitted-Cross-Domain-Policies. 8 tests, `src/csp` suite 28 passing.
- Owner walk the same night (incognito Chrome, Firefox, Bot Fight Mode on): Telegram popup login / re-auth / sign out, Google sign-in, 360 modal (CarShow360, Interior tab), Save as picture, Telegram and meta-tag link previews, phone width, WipEout modal on /play (PhobosLab menu loads, `phoboslab.org` is in `frame-src`), Disqus on /discuss all work. Only Report-Only noise left: Cloudflare JSD inline scripts (already filtered by `isCloudflareJsd`), Disqus LiveIntent `liadm.com` (`IGNORED_BLOCKED_HOSTS`), Cloudflare Turnstile iframe own CSP (`data:,`), Google FedCM in incognito, Chrome `unload` Permissions-Policy error from Disqus bundles. Decision: keep JSD, keep Bot Fight Mode on (was already enabled), enforce the strict `script-src` anyway. Safari still to walk.

## Result page load order and skeletons (2026-11-19) ✅

Trigger: Lighthouse on `/BC6743PH` (mobile, slow 4G): performance 42, FCP 7.0 s, LCP 21.6 s, CLS 0.112, 4.6 MB payload. Research (no code) before the change: the app is already a backend-for-frontend in effect (one NestJS app serves the SPA, the per-plate `<meta>` and `/api/*`, behind Caddy and Cloudflare); a separate BFF service was rejected (one client, an extra deploy hop and contract copy). The result page makes about 15 model-keyed requests (ratings, recalls, fuel), but those are edge-cacheable and not the LCP bottleneck; an aggregate `/api/summary` stays an idea until measured.

- **Hero no longer waits for the photo list** (`WikiHeroImage`): the stored hero starts as soon as `/api/wiki/image` answers; a colour match from `wikiPhotosQuery` loads on top of the photo already shown (no blank flash). Skeleton only until the first hero paints.
- **Photo strip always present** once there is a hero (one photo = one selected "Stored photo" thumbnail); same-size placeholders until the hero has painted, then the thumbnails load. `StripThumb` + `lib/commons-thumb.ts` request a 250 px Commons rendition (the contract URL is the 1280 px one, shown at 64 px before), lazy, `fetchPriority=low`. No API change.
- **Skeletons so nothing jumps:** `HeroSkeleton` (hero + 3 thumbnails, rendered as two siblings exactly like `WikiHeroImage` so the parent flex gap matches), `ResultCardSkeleton` (at least `min-h-svh`, so the links and footer stay out of sight; also the `Suspense` fallback of `ResultCard` / `VinResult`), `SearchButtonsPlaceholder` (disabled shells of the photo / camera / AR / VIN buttons until the lazy chunk loads).
- **Chips:** `CollapsibleChips` collapses to ~3 rows with "show more" on every viewport (was phones only), starts collapsed, and takes `pending={chipsPending}` to reserve ~3 rows while async chips arrive.
- Dev note: rewriting a component with a shell redirect can leave Vite's HMR with an empty cached module ("does not provide an export named default"); hard reload or restart `pnpm dev`.
- Not done (ideas from the research): server-side `<link rel="preload">` of the hero from the `spa` meta lookup, Cloudflare Early Hints, `/api/summary` aggregate, cache lifetimes of the 3 MB flagged by Lighthouse.

## Soft 404 root fix: embedded catalog data, `/news` noindex (2026-11-19) ✅

- Search Console reported 320 Soft 404 (`/cars/*?lang=ru|en`, `/news`). `robots` `Allow: /api/catalog/` was not enough: the catalog routes render from a client `/api/catalog` fetch, and a failed or slow fetch in Google's render left an error card or skeleton.
- **Embed:** `catalogPageOf` injects `<script type="application/json" id="catalog-data">` (`renderCatalogData`, `<` escaped) into the head of `/cars`, `/cars/:make`, `/cars/:make/:model`. Contract `catalogEmbedSchema` / `CATALOG_EMBED_ID` in `packages/shared/src/catalog.ts` (not `schemas.ts`: offline data untouched). The web reads it once (`lib/catalog-embed.ts`, Zod-parsed, same make/model only) as `initialData` of `catalogModelQuery` / `catalogMakeQuery` / `catalogMakesQuery`. The routes show the error card only when there is no data.
- **Decision:** `staleTime: Infinity` stays, so an embedded page makes no mount fetch (HTML edge-cached at most a day, catalog rebuilt monthly; a refetch would only reintroduce the render-time failure). Pages without a usable embed (in-app navigation, parse failure) fetch as before. For a refresh on mount, set `staleTime: 0` when seeded from the embed.
- **`/news`:** `NOINDEX` set in `apps/api/src/spa/sitemap.ts` (now `spa/seo/`) (known page, `noindex`, no `alternates`, out of `sitemapPaths`); `/api/news*` stays blocked in robots (third-party headlines).
- Tests: `sitemap.test.ts`, `spa.controller.test.ts` (news noindex, embed per page type), `catalog-text.test.ts` (escaping), `lib/catalog-embed.test.ts`. Version `v2.1414`.

## Dictionary step 1: delta fallback (2026-11-20) ✅

- Non-ua visitors no longer download the full `ua` (137 KB br) as the i18next fallback. `apps/web/i18n-fallback-plugin.ts` serves `src/i18n/<lang>.fallback.json` as a virtual module (the `ua` keys that language lacks; en 516 keys, 8.6 KB br; ru none), also registered in `vitest.config.ts`. The three language JSONs stay the only source.
- `i18n/index.ts`: `FALLBACKS` (en only), `loadLang(lang, true)` loads the language and after window `load` merges the delta into the `ua` bundle (no overwrite). `loaded` set tracks full dictionaries (`hasResourceBundle('ua')` is true after a delta merge, so it cannot be used).
- `lang-preload` and `meta.ts` unchanged. Test `i18n/fallback.test.ts`: en + delta and ru cover every `ua` key. Version `v2.1440`. Prod re-trace is an "After deploy" box in PLAN.md; step 2 (core + per-feature packs) is still open.

## Dictionary step 2a, slice 1: route packs (2026-11-20) ✅

- `apps/web/src/i18n/packs.ts` (`PACKS`: prefixes + `owners`), `i18n-fallback-plugin.ts` now serves `<lang>.<slice>.pack.json` / `<lang>.<slice>.delta.pack.json` (core = every key outside a pack), `i18n/index.ts` `SLICES`/`DELTAS`, `loadPacks`, `requestedPacks` (a language switch reloads the packs of the open route), `i18n/lazy-with-packs.ts` (`lazyWithPacks`, route chunk + pack in parallel).
- Packs: about, admin, profile, settings, sitemap, alternatives, discuss, relax (only route-exclusive prefixes; ~14% of the dictionary). `ua` core 120 KB br (was 137), en core 95 KB br. `lang-preload` matches the `\0i18n:<lang>-core` chunk.
- Tests: `fallback.test.ts` (slices partition each language, only en/core has gaps), `packs.test.ts` (owners guard). `i18nReady` loads all packs in test mode. Version `v2.1441`. CLAUDE.md i18n convention and features-reference updated.

## Hero photo carousel without a scrolling strip, save-as-image chip (2026-11-21) ✅

- `WikiHeroImage`: one flat `slides` list (filtered + original pair when the colour filter applies, the stored photo, the scanned photos) drives the hero arrows (wrap around), clickable dots and a touch swipe (any slide, not only the filter pair). The thumbnail strip stays but is a fixed-height `h-13` `overflow-hidden` row that never scrolls by hand (no scrollbar, no layout shift); the active thumbnail is centred through a ref callback. Dot labels use `wiki.slideDot`, thumbnail labels `wiki.photoOpen`; a thumbnail that fails to load drops its photo from the list.
- `HeroSkeleton` mirrors the strip (`mt-4 h-13`, three placeholders) so the loading swap moves nothing; keep both in step.
- `PlateCardButton` ("Save as image") moved from the links row into the end of `CollapsibleChips` in `ResultCard` (hidden until "Show more").
- Tests: `WikiHeroImage.test.tsx` (dots, thumbnails, arrows, swipe, single photo). Version `v2.1455`.

## Security images workflow green (2026-11-29) ✅

- First manual run of `security-images.yml` failed on fixable HIGH findings: libpam (CVE-2025-6020) and libzstd1 (CVE-2026-124851) in api/ingest (Debian 12.15) and alpr (Debian 13.8), Go stdlib CVEs in ingest, undici/brace-expansion in the bundled npm and corepack cache.
- The pinned `node:24-slim` digest was already the newest upstream and still unpatched, so the fix is `apt-get upgrade` in the runtime stage of `apps/api/Dockerfile` and `scripts/Dockerfile`, plus the same in `services/alpr/Dockerfile` together with a `python:3.12-slim` digest bump. The `upgrade` lines are a stopgap (open box in PLAN.md Phase 4).
- ingest: npm, corepack and the pnpm store are removed after the build (runtime is plain `tsx`); the pnpm override `esbuild@<0.28.2: ^0.28.2` replaced `^0.25.12`, because the 0.25 binary embeds a Go 1.23 stdlib.
- The scan reads `:latest` in GHCR, so it stays red until `deploy.yml` has pushed the rebuilt images (merge to `main`, PR #296). All three jobs green afterwards. No release entry: no app change.

## Dependabot config tightened (2026-11-25) ✅

- `.github/dependabot.yml`: all five ecosystems target `stage`, use the `chore(deps)` prefix, a `cooldown` and a minor-and-patch group. Security PRs still go to `main` (GitHub limitation).
- New ignores mirroring PLAN.md pins: `ioredis` and `bullmq` (minor, major), `drizzle-orm` (minor, major), `@tanstack/react-table` (major); major-only for `react`, `react-dom`, `zod`, `eslint`, `vite`, `vitest`.
- #264 (ioredis 6) is to be closed (bullmq needs exactly ioredis 5.11.1); #263 (8 minor/patch) is to be checked and merged. No release entry: no app change.

## Dependabot minor-and-patch group, 18 updates, #201 (2026-11-21) ✅

Applied by hand on `stage` (same updates as PR #201, so the PR can be closed): eslint 10.15.0, prettier 3.10.1, `@fastify/multipart` 10.1.9, `@fastify/static` 10.1.11, `@nestjs/{common,core,platform-fastify,testing}` 11.2.10, `@nestjs/throttler` 6.8.0, `@react-email/render` 2.3.1, `@sentry/nestjs` + `@sentry/react` 11.12.0, nodemailer 10.6.0, docx 9.15.4, posthog-js 1.450.0, vite 8.3.8, vite-imagetools 12.0.2, `read-excel-file` 9.3.17 (kept exact in `scripts/package.json`). Pins and majors unchanged.

- Checked: `pnpm lint` (0 errors), `pnpm build`, `pnpm test` (370 files, 2685 tests), API boots with every Nest module mapped, `GET /api/plate/…` and `/robots.txt` answer, Vite dev server compiles `main.tsx`.
- Not bumped: #202 react-i18next 18 (CI green, to be tried together with #203), #203 i18next 27 and #204 `@types/node` 26 (CI red; keep `@types/node` on the deployed Node major).
- No release entry: dependency-only change, no visible behaviour.

## CSP enforced, image pruning, sign-out confirm, section share aliases, Atom plan (2026-11-21) ✅

- **CSP enforced:** `infra/Caddyfile` site and Telegram-frame policies are `Content-Security-Policy` (were Report-Only); the site policy gained the `csp_site_upgrade_insecure` row (`upgrade-insecure-requests`, never on the frame policy). `caddyfile-headers.test.ts` asserts both headers are enforced. Deployed and curl-verified the same day, owner walk in Chrome clean. Open (PLAN.md): Safari desktop + iPhone walk, then resolve the old CSP issues in Sentry. Rollback: switch the two header names back to `-Report-Only`.
- **CSP noise:** `isExtensionUri` also matches `chrome-extension` etc. without a colon (`CARSUA-1S`), regression test in `csp.controller.test.ts`.
- **VPS image pruning:** `lib.sh` `prune_images` keeps the 3 newest tags per `ghcr.io/*/carsua-*` repo plus any image a running container uses (the idle blue/green colour stays as the rollback target); `deploy-api|ingest|alpr` call it once the new version is healthy. 259 sha-tagged images had piled up to ~130 GB of a 193 GB disk; after the one-off cleanup 157.5 GB -> 41.7 GB used. Never `docker image prune -a`. A new `carsua-*` image deploy must call `prune_images` (`docs/checklists.md`, `docs/deploy.md` "Disk usage and image cleanup").
- **Section share aliases:** `/s/<plate|vin>/<section>` and short alarms links `/s/losses`, `/s/map` (`ALARM_SECTIONS`, `sectionAliasPath` / `sectionAliasOfPath`, old `/s/alarms/<s>` still served); `SectionAliasRoute` redirects to the `?section=` page; `/s/:section` is a hidden route in the sitemap test. `/race` uses the committed `og-race.png` (`PAGE_IMAGES`). Decision: aliases only for plate, VIN and alarms.
- **Hero photos:** Left/Right keys page through the photos (ignored while typing, with a modifier, when zoomed or with a single photo); the zoom dialog has prev/next and an "n / total" counter.
- **Sign-out confirm:** `SignOutDialog` (portaled alertdialog) explains what staying signed in keeps; "Stay signed in" is focused, Escape/backdrop cancel; `AccountMenu` opens it instead of signing out at once.
- **Atom feed:** plan only (`PLAN.md` "Atom feed"): one small feed per language outside `/api/`, items = releases, read guides, monthly stats post, batched SETAM lots; "What's next" on `/features` lists it as an idea (`atom_feed` in `paid-features.ts`).
- **About page:** new brief entries `notFound` and `speed`; refreshed photo viewer, share, account and security texts. Release note v2.1468. No new third-party hosts since the 2026-11-18 About update.

## Twelve-Factor P2/P3 quick items (2026-11-21) ✅ built, awaiting deploy

Step 1 of PLAN.md "Build order"; the audit itself is in the Twelve-Factor audit entry above.

- **Rollback by tag (V):** "Deploy API" has a `image_tag` input (a full 40-char commit SHA, validated in the workflow). Set: `ci` and `build` are skipped, `deploy` runs anyway (`!cancelled() && !contains(needs.*.result, 'failure')`), `GIT_SHA` in `api.env` and the `deploy-api.sh` argument use that tag, `GH_OWNER` is derived from `GITHUB_REPOSITORY_OWNER` (the build job's `owner` output is gone). Empty = unchanged behaviour. `docs/deploy.md` "Rollback" covers it plus the manual API and web rollbacks.
- **No `latest` in prod compose (II):** `${API_TAG_BLUE|API_TAG_GREEN|ALPR_TAG|INGEST_TAG:?… not set}`. Compose needs every tag to parse the file (even for `up -d postgres`), so `lib.sh` seeds a never-deployed tag with the placeholder `unset` (an image that never exists, so a stray start fails loudly). The `sync_only` step now sources `lib.sh` for that. `deploy-alpr.sh` / `deploy-ingest.sh` already `set_env` their tag first; on a fresh VPS run `deploy-alpr` before the first api deploy (already the documented order), because `deploy-api.sh` does `up -d alpr`. `caddy:2` -> `caddy:2.11.9` (PLAN.md "Version pins").
- **Graceful stop (IX):** `stop_grace_period: 30s` on the `x-api` anchor. Applies to a colour when it is recreated (the old colour keeps 10 s until its next deploy).
- **JSON logs (XI):** `main.ts` passes `new ConsoleLogger({ json: env.NODE_ENV === 'production' })` to `NestFactory.create`; dev keeps text. No log parsing exists in the repo or docs that depends on the text format (`docs/privacy-compliance.md` greps `Purged`, which still matches the JSON `message`).
- **Checklist:** `docs/checklists.md` "Deploy" gained the exact-tag / `stop_grace_period` rule for new services.
- Owner checks after deploy: PLAN.md "Twelve-Factor audit" -> "After deploy".

## Redis throttler store (2026-11-22) ✅ built and deployed (owner VPS checks in PLAN.md)

Step 2 of PLAN.md "Build order". **What it is for:** the API throttler counted requests in each process's memory, so a deploy or restart reset every counter, the blue and green colours each counted separately during the overlap (a client could get up to double the limit), and nothing could be shared between processes. Redis is now the shared counter store, and the base the BullMQ mail queue (step 3) will reuse. BullMQ itself is **not** built.

- **Service:** `redis:8.10.3-alpine` in `docker-compose.prod.yml` (exact pin, listed in PLAN.md "Version pins"), no `ports` (internal network only), password from `env/redis.env` (`REDIS_PASSWORD`, written by "Deploy API" from the secret of the same name, hex only because it also goes into `REDIS_URL`), `--appendonly yes --appendfsync everysec --save ""`, `--maxmemory 256mb --maxmemory-policy noeviction` (every throttle key has a TTL, a cache would need `allkeys-lru` in a separate instance), data in `/opt/carsua/redisdata` (bind mount), `stop_grace_period: 30s`, `mem_limit: 384m`, `cap_drop: [ALL]`, `no-new-privileges`, json-file logs on stdout, a `redis-cli ping` healthcheck (password via `REDISCLI_AUTH`, never in argv). It runs as the deploy user's uid (`REDIS_UID`, seeded into `compose/.env` by `lib.sh`, which also creates `redisdata`): the image entrypoint only drops privileges when the command is literally `redis-server`, and here `sh -c` expands the password from the env file. `deploy-api.sh` starts it with the other stateful services and waits for health, but only warns if it is not healthy: the api never depends on it.
- **Store:** `apps/api/src/common/throttle-storage.ts`, `RedisThrottlerStorage implements ThrottlerStorage`, one Lua script (INCR + PEXPIRE on the first hit, fixed window, optional block key), keys `thr:<nest key>`. `throttleStorage()` in `common/throttle.ts` returns one shared instance for the three `ThrottlerModule.forRoot` calls (app, `AuthModule`, `RecognizeModule`; without it the two module-level ones would stay in memory). ioredis 5.11.1 (exact; not 6.0.0, the new `latest`), `enableOfflineQueue: false`, `commandTimeout: 250`, so a dead Redis costs a request at most 250 ms.
- **Redis down = fail open into memory.** An error or timeout falls back to Nest's in-process store for that request (counted per process, the pre-Redis behaviour), never a 5xx, and one `WARN` per minute is logged. Throttling is abuse protection, not a correctness invariant; failing closed would turn a Redis outage into a full API outage. Cost: while Redis is down the limits are per process again, and counts are not carried back when it returns.
- **`REDIS_URL` unset** (dev, tests, CI) = Nest's default in-memory store, so the suite needs no Redis. `env.ts` (optional string), `deploy-api.yml` (secret, `redis.env`, `REDIS_URL` in `api.env`; the deploy fails early without `REDIS_PASSWORD`), `docs/deploy.md`.
- **`contact/contact-limiter.ts` stays in memory (decided).** It is a once-per-sender cooldown; the worst a restart or the blue/green overlap allows is one extra message, and the per-IP throttle (now in Redis) plus the per-address code limits (`email-challenge.ts`, Postgres) still apply. Moving it would add a Redis dependency to a path that must work without it for no real gain. Revisit only if the form is abused.
- **Dev:** `infra/docker-compose.yml` has an optional `redis` service (`127.0.0.1:6379`, no password); set `REDIS_URL=redis://localhost:6379` in `apps/api/.env` to try it. Not needed for tests.
- **Tests:** `throttle-storage.test.ts` (reply mapping, block, fail-open with one warning, shutdown, unset URL). The Lua script and the fail-open path were also run once against a real `redis:8.10.3-alpine`.
- Owner checks and the one pre-deploy step (the `REDIS_PASSWORD` secret): PLAN.md "Redis throttler store" -> "Before / after deploy".

## BullMQ mail queue (2026-11-22) ✅ built, awaiting deploy (owner checks in PLAN.md)

Step 3a of PLAN.md "Build order", the first microservice-plan item. **Why:** a send used to run inside the request (10 s provider timeout, no retry), so a Resend blip failed a sign-in or lost a contact message. Now the mail is queued and retried.

- **Contract:** `mailSendSchema` in `packages/shared/src/events.ts` (`kind` code|notice|contact, `idempotencyKey`, the rendered mail), plus `MAIL_KINDS` / `QUEUE_NAMES` lists and `mailQueueStatusSchema`. The same contract is meant for a later RabbitMQ version. Mail is rendered in the api before enqueueing, so the queue holds no template data.
- **Queue:** `apps/api/src/mail/mail-queue.service.ts`, BullMQ `5.81.6` (pin chosen because it depends on exactly `ioredis` 5.11.1). Own ioredis connections (the Worker needs `maxRetriesPerRequest: null`, the throttler client must not), prefix `mq` (never `thr:`). Job id = idempotency key (`code-<challengeId>`), so a duplicate enqueue is a no-op. 5 attempts, exponential backoff from 5 s; completed removed after 1 h; failed kept 7 days / 1000 (they hold the rendered mail). Worker concurrency 3, closed gracefully on shutdown.
- **Worker in the api process, not a separate one:** one api replica (plus the short blue/green overlap, which BullMQ job locks make safe); `apps/worker` stays reserved for 2+ replicas.
- **Moved onto the queue:** email codes (`email-challenge.service.ts`), notices (`sendNotice`), contact. **Not moved:** the digest (its own `digest_sends` claim/release and pacing; two retry layers would fight). Callers keep `mail.send(mail)`; passing a `kind` opts in.
- **Redis down = direct send (decided).** `enqueue` fails or exceeds 2 s, so `MailService.send` transmits inline exactly as before, with one `Mail queue:` WARN a minute. Auth codes are never lost and the request never waits on a dead Redis. Jobs already queued wait in Redis (AOF, noeviction).
- **Visibility:** admin-only `GET /api/admin/mail-queue` (counts + last 20 failures, recipient masked, `no-store`), WARN per failed attempt and ERROR `giving up` at the last. No Bull Board, no admin UI page.
- **Config:** `MAIL_QUEUE` (boolish, default off; production refuses it without `REDIS_URL`) in `env.ts`, `deploy-api.yml` (repo variable), `docs/deploy.md` "Mail queue". Off or no `REDIS_URL` (dev, tests) = every mail is sent inline as before.
- **Tests:** `mail.service.test.ts` (queued = no direct send, enqueue failure falls back, digest bypass, disabled queue, masking); `contact.service.test.ts` updated for the `'contact'` kind. Also run once against a real `redis:8.10.3-alpine`: first attempt fails, backoff retry succeeds, duplicate id deduplicated, keys under `mq:mail:*`.
- `pnpm-workspace.yaml`: `msgpackr-extract` build script off (bullmq's optional native speed-up, pure-JS fallback).

## /auctions cars only, share filters, Prozorro is_car (2026-11-23) ✅

Features reference: `docs/features-reference.md` "Prozorro.Sale lots in Auction history", data guard (5).

- **Bug:** property sales with one vehicle among other assets (the Illichivsk plant, 696 M UAH) were listed as cars and topped "sale price" sorting. **Fix:** `registry.prozorro_auctions.is_car` (migration 0105), set by the parser; list and stats are cars only by default, "Лише авто" checkbox (`?cars=0`), "Share filters" button. Release note v2.1480.
- **Backfill:** local DB re-crawled 2017 to 2025-07 (1 173 of 14 407 rows false); VPS re-crawled by year with retries after deploy #244 (see the data guard for the commands and the Node 24 socket crash).

## Phone-collapsed tables, unofficial PDR tests, "On this page" TOC, About refresh (2026-11-24) ✅

Features reference: "Mobile collapsed tables and page TOC (2026-11-24)".

- **`MobileCollapse`** (`components/MobileCollapse.tsx`): phone-only "Show more" frame clipping tall tables with a fade; used for the region tables on `/auctions`, `/stats`, `/wanted` (8 rows or fewer and the virtualized year table stay open). `common.showMore` (ua/ru/en). Release v2.1482.
- **`latest.test.ts` guards:** first entry is the latest date, days strictly newest first, versions never drop, no future-dated day.
- **pdr-testy.com.ua** (unofficial, more flexible practice tests, links only): Verification row after the official pdr.infotech.gov.ua one, About source tile, second credit line in `/race` and the plate modal. Logos: `pdr.svg`, `hsc.webp` (all mvs.gov.ua services), `pdrtesty.jpg`; unused `bdr.svg` removed. v2.1483.
- **`PageToc`** (`components/PageToc.tsx`): "On this page" anchor list on `/install`, `/sitemap`, `/data-status` (and `/privacy`, `/terms`); i18n key `toc.title` is core. v2.1484.
- **About page** (`AboutRoute.tsx`): `about.feature.verify|uaAuctions|stats|sitemap` extended for the above; the brief and detailed feature cards already sit between the main card and Sources. v2.1487.

## Security wiki step 1 - share token and web telemetry scrub (2026-11-24)

`?p=<token>` is removed with `replaceState` once `useSharedPhoto` reads it. `lib/telemetry-scrub.ts` rewrites URLs for PostHog `before_send` and Sentry `beforeSend`/`beforeSendTransaction`/`beforeBreadcrumb` (token redacted; plate, VIN and share id become route templates). Sentry events carry a `share_ref` tag (first 8 hex of SHA-256 of the token) to correlate one share without a usable token. Sentry `request.url` is now scrubbed too, which closes the earlier unverified claim. Release v2.1491.

## Security wiki step 2 - API Sentry scrub (2026-11-24)

`apps/api/src/sentry-scrub.ts` (used by `instrument.ts` for `beforeSend` and `beforeSendTransaction`) templates plate, VIN, card, ria-check, share and og paths, the SPA plate page, the Referer header, transaction names and breadcrumb URLs; it also drops Cookie and Authorization headers.

## Security wiki step 3 - fail-closed production secrets (2026-11-24)

`assertProductionEnv` (`apps/api/src/env.ts`) now also requires `TURNSTILE_SECRET_KEY` and `ALPR_API_KEY`, so production no longer boots with Turnstile passing every token or the ALPR container open. Both are already written to `api.env` by `deploy-api.yml`. Test: `env.test.ts`. No web change, so no release bump. The ALPR side (exit without a key, hidden docs) is step 4.

## Security wiki step 4 - ALPR fails closed, docs hidden (2026-11-24)

`services/alpr/app.py` exits at import (before the models load) when `ALPR_API_KEY` is unset, unless `ALPR_ALLOW_NO_KEY=1`, which only `infra/docker-compose.alpr.yml` (dev, bound to 127.0.0.1) sets. `FastAPI(docs_url=None, redoc_url=None, openapi_url=None)` removes `/docs`, `/redoc`, `/openapi.json`. Tests: `services/alpr/test_app_config.py`, run by `pnpm alpr:test` (now `python -m unittest test_anonymize test_app_config`). Prod needs nothing new: `alpr.env` already carries the key. No web change, so no release bump.

## Security wiki step 21 - package-config hygiene (2026-11-24)

`minimumReleaseAge: 1440` in `pnpm-workspace.yaml`; key globs (`*.pem`, `*.crt`, `id_*`, `ci_key`) in `.gitignore`; Dependabot `pip` (`services/alpr`), docker (`/scripts`) and docker-compose (`/infra`); `services/alpr/requirements.in` plus a hash-pinned `requirements.txt`, installed with `--require-hashes`. `onnxruntime-web-dev` stays: transformers.js 4.3.2 pins that exact nightly (see CARSUA-2P). Details and the regenerate command: `docs/security-wiki.md` step 21.

## Security wiki step 22 - Actions pinned to commit SHAs (2026-11-25)

Third-party actions (`docker/setup-buildx-action`, `docker/login-action`, `docker/build-push-action`, `pnpm/action-setup`) pinned to SHAs resolved with `git ls-remote` from the official repos; `actions/checkout` and `actions/setup-node` were pinned later (2026-11-25, with step 23). Dependabot `github-actions` has `cooldown: default-days: 3`. Steps 23-24 pin their actions the same way. Details: `docs/security-wiki.md` step 22.

## Security wiki step 23 - security.yml workflow (2026-11-25)

`.github/workflows/security.yml` (per PR, push to `main`, weekly, manual): gitleaks over the full history, `trivy fs` (vuln + secret) and `trivy config` (HIGH/CRITICAL, unfixed ignored), OSV-Scanner on `pnpm-lock.yaml` and the ALPR `requirements.txt`, Opengrep (rules from a pinned `opengrep-rules` commit, SARIF to the Security tab), CodeQL (javascript-typescript, python). Weekly `trivy image` on `carsua-api`, `carsua-alpr`, `carsua-ingest` `:latest`. Scanners are release binaries with a version and SHA-256 pinned in the workflow `env` (no third-party Action holds the token; only `github/codeql-action` is used, pinned to a SHA). `pnpm security:check` (`infra/ci/security-check.mjs`, Docker) runs gitleaks, trivy, OSV and `pnpm audit` locally; versions mirror the workflow. Not yet run on GitHub: first run may need waivers (`.trivyignore`, `.gitleaksignore`, opengrep severity). Step 26 stops pushing `:latest`, so then point `trivy-image` at the commit SHA.

**Step 23 first CI run (2026-11-25, PR #270):** gitleaks, trivy and CodeQL green. Open: OSV-Scanner finds 5 advisories (zod, minimatch, glob, esbuild, serialize-javascript); Opengrep flags 6 accepted `spawn`/`subprocess` calls in dev scripts (to be waived with `nosemgrep` plus a reason); the lint error in `security-check.mjs` is fixed (`eslint.config.mjs`). All PR #270 checks green after the fixes. Fixed afterwards: overrides for the 5 OSV advisories (all dev/build-time, hence invisible to `pnpm audit --prod`), inline `nosemgrep` waivers (suppressed results dropped from the SARIF before upload), a shared severity baseline (fixable High/Critical blocks; `pnpm audit` without `--prod`; OSV via `infra/ci/osv-gate.mjs`), actions/checkout and setup-node pinned to SHAs. Details in `docs/security-wiki.md` step 23.

## Quality workflow - SonarQube Cloud (2026-11-26)

`.github/workflows/quality.yml` (per PR, push to `main`, manual): `pnpm test:coverage` (Vitest v8, lcov to `coverage/lcov.info`, `--coverage.reportOnFailure`), then `SonarSource/sonarqube-scan-action` (v8.5.1, pinned to a commit SHA) with `fetch-depth: 0`. Config in `sonar-project.properties` (organization `carsua-v2`, project key `carsua-v2_carplates-v2`, sources `apps`, `packages`, `scripts`, `services/alpr`; tests, seed data, fixtures and release / i18n files excluded from duplication). The scan is skipped when `SONAR_TOKEN` is empty (fork and Dependabot PRs). New devDependency `@vitest/coverage-v8` pinned to the vitest version (5.1.1). First local run: about 37% line coverage.

Decisions: nothing was moved out of the existing workflows. Lint, type-check and tests stay in `ci.yml` (the `deploy-*.yml` workflows reuse it as a gate); the security scanners (gitleaks, Trivy, OSV, Opengrep, CodeQL) stay in `security.yml`. Sonar's own security rules overlap with CodeQL and Opengrep; harmless. Free alternatives researched and not added: Qlty (free for community open source, overlaps Sonar), Codecov / Coveralls (Sonar already tracks coverage), CodeRabbit and Qodana (terms not confirmed), DeepSource and Codacy (open-source terms not confirmed). `SONAR_TOKEN` is a GitHub Actions repository secret only: never in `apps/api/.env` or `apps/api/src/env.ts` (the API does not use it). Automatic Analysis must stay off in Sonar (it conflicts with the CI scan).

## Security wiki steps 5-6 - recognize upload checks and hostile-input tests (2026-11-26)

`apps/api/src/recognize/read-upload.ts`: the single `image` field is required, the type comes from the magic bytes (`sniffImageMime`: JPEG, PNG, WebP; JPEG/WebP reuse `sniffShareFormat`), the client MIME type and filename are dropped (`UploadedImage` = buffer + mimetype). A rejected file is a 400 naming the format when it is recognisable (HEIC/HEIF, AVIF, GIF, BMP, TIFF). The services keep their own MIME allowlist (`ACCEPTED_MIME`, now exported from `read-upload.ts`) as defence in depth. 502 bodies of local ALPR, VIN OCR, Plate Recognizer, Pixabay and NHTSA (ratings, recalls, complaints, video) are fixed strings; the upstream message is logged with `Logger.warn`. Web: `recognize.badImage` (ua/ru/en) now says HEIC, GIF and AVIF do not work. Tests: `read-upload.test.ts`, hostile-path and escaping cases in `spa.controller.test.ts` and `meta.test.ts`. The `accept="image/*"` on the file inputs is unchanged (an explicit list would make iOS convert HEIC to JPEG, but needs a device check).

## Admin logs - Vector + Loki + B2 archive (2026-11-26 to 2026-11-27)

Redacted VPS container logs in a new `/admin?tab=logs` tab. Plan: `docs/logs-plan.md`; contract, redaction, URL params and live merge: `docs/features-reference.md` "Admin logs"; hardening: `docs/security-checklist.md` §4.

1. **Redaction** (`packages/shared/src/log-redact.ts`, fixture-driven tests, `RedactingLogger` in the api): partial mask of plates, VINs, e-mails, IPs and tokens, idempotent.
2. **Infra** (`infra/vector.yaml`, `infra/loki.yaml`, `vector` + `loki` services, `tag` in `x-logging`, pins): Vector reads the json-file logs without the Docker socket, redacts in VRL (same fixture via `gen-vector-tests.mjs` + `vector test` in CI), pushes to Loki (14 days) and writes `/opt/carsua/logs/YYYY-MM-DD.ndjson.gz`.
3. **API** (`apps/api/src/logs/`): `GET /api/admin/logs` and `/containers`, LogQL built server-side from enums + an escaped literal, window <= 24 h, <= 500 lines, audit line per query, status `ok | disabled | unavailable`.
4. **Web** (`routes/admin/logs/`): filters in URL params, 5 s live polling with merge, expandable lines, `admin.logs.*` keys, release v2.1531.
5. **Deploy + archive** (2026-11-27): `backup.sh logs` (own `logs-archive.env`, `rclone copyto --no-check-dest` of yesterday's and older files to the B2 bucket (write-only key cannot list, so `.sent/` markers track uploads; `--immutable` needs a listing), sent local files older than 3 days deleted, skipped with a warning when the env file is missing, own `HC_PING_LOGS` ping), cron at 03:50 in `bootstrap.sh`; `deploy-api.sh` brings up `loki vector` and `deploy-api.yml` rsyncs `vector.yaml` / `loki.yaml` and writes `LOKI_URL=http://loki:3100`.

**Deployed 2026-11-27** (PR #278, fix #279). Found on the first deploy: `cap_drop: [ALL]` also removes `DAC_OVERRIDE`, so root in the Vector container could not write the deploy-owned `../logs` (archive sink `Permission denied`, the healthcheck stayed green because it only tests the process); fixed with `cap_add: [DAC_OVERRIDE]`. The new lint rule set also needed Node globals for `infra/gen-vector-tests.mjs`. B2 bucket, Write Only key and lifecycle rule were created by the owner, `logs-archive.env` and the cron line added by hand on the VPS. Open: the first real upload (`backup.sh logs`, needs a finished day), key permission checks, a masking check on prod. A Write Only key cannot list files, so `rclone copy` may need `--no-check-dest`.

Decisions: UI only in `/admin` (no Grafana), polling instead of a websocket, B2 not R2 (R2's 10 GB is already used by backups and shared photos), write-only archive key so a compromised VPS cannot read or delete the archive, no Prometheus. Owner steps (bucket, key, env file, deploy, verification) are under "After deploy" in `PLAN.md`.

## Admin Dashboards: Backblaze B2 link, About security text (2026-11-27)

`ADMIN_LINKS` (`apps/api/src/features/admin-links.ts`) gained "Backblaze B2 - logs archive bucket" (`secure.backblaze.com/b2_buckets.htm`; the bucket is `carsua-logs`). The About `about.feature.security` entry (ua/ru/en) now mentions security.txt, private vulnerability reporting and the partial masking of personal data in logs; release v2.1538. No new data source: B2 is infrastructure, not shown under About sources.

## Security wiki steps 7-9: fetchJson, route throttles, redirect allowlist (2026-11-27)

API-only hardening, no user-visible change. `common/fetch-json.ts` is the one helper for reading upstream JSON (timeout over connect and body, byte cap, Zod parse, `FetchJsonError`); VIN decode, photos, safety ratings and Turnstile use it. `/api/photos` and `/api/safety/video` got their own throttles (`PHOTOS_THROTTLE`, `SAFETY_VIDEO_THROTTLE`). `/api/market/go/:id` redirects only to `LISTING_HOSTS` (else 204). Details and the open follow-ups in `docs/security-wiki.md` steps 7-9. Owner check after deploy: open one listing link per market source (the domain list is not verified against live data).

Same day: About page lists Backblaze B2 under sources (log archive; supersedes the earlier "infrastructure, not a source" call) and its security entry mentions the outside-request limits and the listing-link check; release v2.1544; CLAUDE.md trimmed (i18n bullet, workflow lines) and CLAUDE_RULES.md gained the `fetchJson` rule. The About "brief" card (every feature, between the intro and the sources) already existed and needed no new entry: no user-visible feature shipped.

## Security wiki step 18: single source for the Cloudflare IP list (2026-11-28)

Infra only, no user-visible change. `cf-firewall.sh apply` writes the Caddy `trusted_proxies` snippet (`compose/cloudflare-ips.caddy`) from the same ranges as the firewall ipsets and reloads Caddy only on change; the Caddyfile imports it, compose mounts it, and a committed baseline (`infra/cloudflare-ips.caddy`, deployed with `--ignore-existing`) covers the first deploy. Details in `docs/security-wiki.md` step 18; deploy checks in PLAN.md.

## CI shell extraction: infra/ci/sync-env.sh + shellcheck (2026-11-29)

Infra only, no user-visible change. The 67-line "Write env files and origin certificate" `run:` of `deploy-api.yml` is now `infra/ci/sync-env.sh` (same logic, `set -euo pipefail`; the step keeps its `env:` block). `ci.yml` runs `shellcheck --severity=warning` (excluding SC1090, SC1091, SC2164) over `infra/ci/*.sh` and `infra/vps/*.sh`. Rule written down in `CLAUDE_RULES.md`, `docs/checklists.md` "Deploy" and `docs/deploy.md` (shared plumbing): inline `run:` up to ~15 lines of glue, longer or branching or reused logic goes to `infra/ci/`.

## Security wiki step 26 follow-up - verify-release workflow (2026-11-30)

Infra only, no user-visible change. `.github/workflows/verify-release.yml` (Mondays 04:43 UTC + `workflow_dispatch` with an optional full commit SHA) runs `infra/ci/verify-release.sh` per image (`carsua-api`, `carsua-alpr`, `carsua-ingest`): it takes the newest 40-hex-tagged GHCR version (or the given one) and runs `gh attestation verify` for the SLSA provenance and for the SPDX SBOM (`--predicate-type https://spdx.dev/Document/v2.3`), so a missing or forged attestation turns the job red. Read-only (`contents: read`, `packages: read`), runs on GitHub, no VPS. Verified by hand first: `carsua-api:<commit SHA of the main merge of PR #301>` passes both checks (the image tag is the commit SHA of the `main` deploy run, not the `stage` commit; images from before deploy #18 have no attestations). Cadence list in the wiki updated.

## Security wiki steps 27-28: ESLint injection rules + sandboxed embeds (2026-11-30)

Step 27: `no-eval`, `no-implied-eval`, `no-new-func`, `no-script-url` on all TypeScript (`no-script-url` off in `*.test.*`, which feed `javascript:` to the URL sanitizers on purpose) and the local rule `eslint-rules/jsx-no-target-blank.mjs` (`jsx-rules/no-target-blank`, `a`/`area` in `apps/web`; `eslint-plugin-react` has no ESLint 10 support). A dynamic `rel={...}` is trusted, so `ExternalLink` passes. Nothing existing was flagged; planted `eval`, `setTimeout("...")` and `target="_blank"` without `rel` / with `rel="nofollow"` all failed lint. Step 28: `lib/iframe-sandbox.ts` exports `EMBED_SANDBOX` (`allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox`) and `EMBED_REFERRER_POLICY`; applied to YouTubeModal, Model360Modal, Model3dModal, NearbyServices, LiveBackground (stream + map) and RegionMap (keeps `no-referrer`). Walked by hand on localhost: all six embeds work. Release entry 2026-11-30 (`v2.1598`). Closes security-checklist finding #9's guard.

## Security wiki step 29: opt-in "clear this device" on sign-out (2026-11-30)

`ClearDeviceCheckbox` (unchecked by default, with an offline data breakdown and a confirm modal) in `SignOutDialog` and `LogoutRoute`; `signOut.mutate({ clearDevice })` in `use-auth-actions.ts` empties the in-memory query cache, then `lib/clear-device-data.ts` drops the `carplates.history|favorites|compare|offline` IndexedDB databases and the runtime image caches. Databases are **dropped, not tombstoned**: a tombstone would sync as a deletion and erase the account's data on the server; dropped, the next sign-in pulls it back. Keys `auth.logout.clearDevice*` in en/ru/ua (core, `auth` is not a pack). Unit test `clear-device-data.test.ts`. Same day: fix, the road-safety region map showed a raw i18n key for the boundaries attribution.

## Docs + About + releases refresh (2026-11-30)

Review of 2026-11-26..30 (about 70 commits: admin logs, security wiki steps 7-29, deploy chain, CI hardening). User-visible items were already in the releases log; added a 2026-11-30 entry (`v2.1601`) for the About refresh. About `about.feature.account` (clear device on sign-out) and `about.feature.security` (isolated embeds, signed provenance + SBOM, encrypted backups) extended in ua/ru/en. No new data sources since Backblaze B2 (2026-11-27). The About page already has the brief card (all 58 features) between the main card and Sources. CLAUDE.md trimmed (see git history) to cut per-session size.

## Testing plan step 7: deploy smoke + docs (2026-12-01)

Infra and docs only, no user-visible change. `infra/vps/deploy-api.sh` smoke-tests the new colour before stopping the old one (unknown plate API is 200/404, SPA `/<plate>` is 200 with `og:title`), run inside the container as a stdin heredoc because the script itself is piped over SSH. Failure stops the new colour and exits 1; the old one keeps serving. "Testing" section added to `docs/features-reference.md`; `docs/deploy.md` flow line updated. Left open on purpose: Vitest Browser Mode, visual snapshots, synthetic prod monitoring (see `docs/TESTING_PLAN.md` step 7).

## Testing plan steps 1-6 + CI polish, email refresh, deps (2026-12-01)

Review of 2026-11-30..12-01 (about 28 commits). Infra, tests and docs, plus one user-visible item (emails, already in the 2026-12-01 release entry `v2.1616`, About entries for Resend and the digest updated). Playwright scaffold and smoke specs 1-10 run on the prod build with the Caddy CSP injected from the Caddyfile; the unknown-plate spec mirrors the deploy smoke contract; `ci.yml` runs the integration job in parallel with `check` and uploads the Playwright report on every run; pnpm/node setup is a composite action and the deploy-api bash moved to `infra/ci`. GitHub run summaries for build, e2e, deploy and security; the deprecated `attest-sbom` is replaced. Deps: `cross-spawn` override `^7.1.0` (GHSA-ghv9-86vm-4v8m), `glob` override floor `^14.0.6`, minor-and-patch group bump (21 updates). Docs: WCAG 2.2 AA plan (`docs/accessibility-plan.md`), `docs/twelve-factor.md`, README security and testing section, why Playwright and not Cypress. No new data sources, so the About Sources card is unchanged; the brief card (all features) already sits between the main card and Sources. `CLAUDE.md` is 3.4 KB and `CLAUDE_RULES.md` 3.6 KB (already trimmed), nothing further worth cutting.

## WCAG 2.2 AA steps 1-2: baseline audit and guard rails (2026-12-01)

Step 1: axe-core 4.14.1 + Lighthouse on 9 pages x light/dark x 360/1280px, measured table and per-lead verdicts in `docs/accessibility-plan.md` section 3 (no "blue" theme exists; `/settings` needs a login). New level-A leads N1-N3, contrast and target-size promoted to P2. Step 2: `eslint-plugin-jsx-a11y` `recommended` for `apps/web` (0 errors, shrink-only dialog override block until Step 4), `src/test/axe.ts` + 5 `*.a11y.test.tsx`; pins in PLAN.md "Version pins". Optional browser CI job (Step 2b) not built. No user-visible change, so no release-log entry.

## WCAG 2.2 AA N1-N4 quick fixes and step 3: focus, skip link, landmarks (2026-12-01)

N1: `inert` beside every `aria-hidden` collapsed section (13 files). N2: accessible names that start with the visible text (plate links drop their label, price chip, compare chip, race banner). N3: `role="img"` on read-only `AlarmMap` / `StatsMap` shapes. Step 3: `--color-focus` and one global `:focus-visible` ring (9 text-field `outline-none` removed), `scroll-padding`, skip link to `<main id="main">`, nested `<main>` on `/compare` and the catalog routes replaced by `<div>`, named `nav`s and background-credit `<aside>`, `sr-only` `<h1>` on result pages, `VinSection` h2 / `VinEuBaseline` h3. New i18n keys `a11y.*` in ua/ru/en (core). Tests: `CollapsedSection.a11y`, `AlarmMap.a11y`, skip link in `Layout.a11y`. Re-measured in Chrome (axe 4.14.1, light/dark, 1280 and 360 by device emulation): the level-A findings and all landmark findings are gone; contrast, target size, N5/N6 remain for Steps 6, 9, 10. Details and leftovers: `docs/accessibility-plan.md` section 3.2 and Step 3. No release-log entry yet (visible only to keyboard and screen-reader users).

## Photo vs registry check: eval gate passed, wording, release (2026-12-02)

Built 2026-12-01 (ALPR `vehicle.py` + YOLOX-nano, `photoVehicle.ts`, `PHOTO_VEHICLE_CHECK` off by default, `photo-mismatch.ts`, `PhotoWarnings` first row); conventions in `docs/features-reference.md` "Photo vs registry check". Eval run 6 on 147 genuine pairs (`services/alpr/scripts/eval-vehicle.mjs`): **false mismatch 1.4 % (gate < 2 %)**, colour swap recall 8.2 %, class swap recall 17.6 %, so it ships as an "obvious clash" hint only. The fixes that got it there: car band capped at 1 plate width, no colour for motorcycles or under a strong plate cast, trailers pass for car / truck / bus. Leftovers: a two-tone bus and a red car behind a black bonnet deflector. The thresholds were tuned on the same 147 pairs, so 1.4 % is optimistic; on a failure with fresh photos read the FALSE lines first, never widen `PHOTO_COLOR_CONFUSABLE`.

Manual check (dev API with `PHOTO_VEHICLE_CHECK=true`, ALPR :8088, phone width, ru / en, light / dark): the real clash photo (`eval/clash/image (57).webp`, truck vs registry motorcycle) shows the hint as the first `PhotoWarnings` row, a genuine photo (`20201218_091844.jpg`, BE3774AK) shows none. `photo.mismatch.*` reworded in ua/ru/en to "looks different - worth checking" plus "only catches obvious clashes" (the old text said "the plate may belong to another car"); `about.feature.recognition` mentions the hint; release entry 2026-12-02 `v2.1640`. Not deployed: the owner sets `PHOTO_VEHICLE_CHECK=1` on the VPS and redeploys ALPR (PLAN.md "After deploy").

Addendum 2026-12-02: the mismatching car is also outlined in the photo (red rectangle "Looks different", 🔎 show / hide button in the thumbnail and the zoom dialog); see `features-reference.md` "Photo vs registry check", "Outline".

Addendum 2026-12-02 (docs pass): `PHOTO_VEHICLE_CHECK=true` is now set as a GitHub variable (feeds the VPS api env on deploy). About page: new `a11y` entry (`about.brief.a11y` / `about.feature.a11y`, ua/ru/en) for the WCAG work; the photo check (`recognition` feature, `yolox` source) was already listed. Release entry 2026-12-02 gained an "improved" accessibility line; app version v2.1644. Remaining: deploy (api, web, ALPR), then hold the monthly mailing until the flag is confirmed live.

Addendum 2026-12-02 (prod check): the hint was missing on prod because `PHOTO_VEHICLE_CHECK` was set in GitHub variables but not forwarded: `deploy-api.yml` (`env:`) and `infra/ci/sync-env.sh` (`emit`) now carry it (any new api env var needs both, plus the `docs/deploy.md` env table). After the deploy AA0104AC (truck vs motorcycle) and BC0697AA (yellow bus vs black motorcycle) show the hint and the red outline. BC3700AA and BC8444CP are still to be checked by the owner.

## Accessibility Step 4: modals and popovers ✅ DONE (2026-12-02)

One shared native-`<dialog>` modal (`components/ui/Modal.tsx`) replaced 11 hand-rolled overlays and the shrink-only jsx-a11y override; popover and menu pass (`aria-controls`, Escape, focus entry and return, menu arrow keys in `ExportMenuButton`); `SectionHeader` h2, header menu label, N5 (underlined prose links on `/read/*`), N6 (`HistoryTable` focusable region). Details in `docs/accessibility-plan.md` Step 4 "As built".

Modal enter/exit animation (2026-12-02): `.modal-dialog` CSS in `global.css` (panel fade + 0.5rem rise + scale .97, backdrop fade; `@starting-style` in, `data-closing` out; `motion="fade"` for PhotoZoomDialog; 0 duration under `prefers-reduced-motion`). `useDialogActions.requestClose` defers the caller's `onClose` until `transitionend` (400 ms fallback); dismiss buttons use `data-modal-close`. Tests in `Modal.test.tsx`; checked in Chrome (dark, reduced motion).

## Dependabot batch applied by hand on `stage` (2026-12-03) ✅

- Bumped (exact pins kept): `@playwright/test` 1.65.2, `@sentry/nestjs` + `@sentry/react` 11.23.0, nodemailer 10.6.3, posthog-js 1.456.7, vite 8.4.1, `@vitejs/plugin-react` 6.3.1, eslint 10.16.0, globals 17.15.0, concurrently 10.1.0, plus two majors that were not pinned: `@fastify/static` 11.0.0 and `@testing-library/jest-dom` 8.0.0. The matching Dependabot PRs can be closed.
- Not bumped: `i18next` 27 + `react-i18next` 18 (the new `t()` typings break `apps/web` type-check; tests were green, so it is a typing migration, retry later), `uvicorn` 0.55.0 in `services/alpr` (Python tests run in Docker, left to the PR's CI). Pinned held-back majors (typescript 7, NestJS 12, jsdom 31, ioredis 6, bullmq 6, `@types/node` 26) unchanged.
- Checked: `pnpm format:check`, `pnpm lint` (0 errors), `pnpm type-check`, `pnpm build`, `pnpm test` (415 files, 3008 tests). e2e not run.
- No release entry: dependency-only change.

## AI chat Phase A3a: `GET /api/search/semantic` + `app.search_misses` + Cyrillic make names ✅ DONE (2026-12-04)

- **Cyrillic make names (A2c follow-up):** `catalogDocs` takes `brand_pronunciation.respell` (ua, ru; stress mark removed; Latin en respelling ignored) and adds "Кирилицею: Фольксваген Golf" to the ua / ru model docs and "Кирилицею: Фольксваген" to the make docs. `pnpm ai:index` re-embedded 3596 chunks (about 2 min). Before: "Фольксваген Golf" ranked by topic only; after: ua "Фольксваген Гольф" -> Volkswagen Golf 0.12, ru "Шкода Октавия" -> Škoda Octavia 0.12, ua "Шкода Октавія" 0.14. Test `ai-sources.test.ts` (Cyrillic make names).
- **Endpoint:** shared contract `semanticSearch.ts` (+ test), module `apps/api/src/semantic-search/` (embedder service, service, controller, `helpers.ts` + test), `SEMANTIC_CACHE` / `SEMANTIC_SEARCH_THROTTLE`, migration `0108_search_misses.sql` (named table-level FK to `ai_chunks`, `ON DELETE SET NULL` because the indexer deletes chunks), Drizzle `searchMisses`. Details and the pgvector filter pitfall: `docs/features-reference.md` "Semantic search".
- **Cutoff measured (dev index, 6026 chunks):** on-topic ua / ru / en best distance 0.100-0.176, off-topic 0.189-0.215 -> `SEMANTIC_MISS_DISTANCE` = 0.185. Known gap: ru "как проверить автомобиль по VIN" scores 0.173 on catalog noise (no VIN help text yet), and gibberish scores 0.157, so distance alone cannot reject everything.
- **Infra decision: raise the limit + bake the weights, no sidecar.** API `mem_limit` 1g -> 1536m (verified in a read-only, network-less container: 470 MB RSS and 1.1 s for the first query), weights baked into the image at build time, `packages/ai` added to `apps/api/Dockerfile`, the api regex in `infra/ci/detect-changes.sh` and the `deploy.yml` push paths. Image 1.61 GB (130 MB weights, onnxruntime-node 288 MB, onnxruntime-web 140 MB unused).
- Checked: `pnpm format`, eslint on the touched files (0 warnings), `pnpm type-check`, `pnpm test` (421 files, 3076 tests), `docker build -f apps/api/Dockerfile .`, ua / ru / en queries against the running endpoint, a miss row with plate + VIN masked. e2e not run (no UI).
- No release entry: no user-visible change until A3b.

## AI chat Phase A3b: home input fallback (semantic search UI) ✅ DONE (2026-12-04)

- One input: `isFreeTextQuery` (shared plate / VIN checks, nothing re-implemented) routes words to `/?q=`; plates / VINs unchanged. Placeholder "Plate, VIN, car model or topic" (ua / ru / en), hint line + `InfoPopover` on the idle home page, `search.hint` (screen readers) extended.
- `lib/api.ts` `getSemanticSearch` (Zod-parsed, contract in its own shared file), `queries.ts` `semanticSearchQuery`; `components/semantic/` (helpers, actions hook, `SemanticResults`, `SemanticHitCard`) + tests (helpers, results states, axe).
- Checked: tsc, eslint (0 errors), 185 web test files, real browser `/?q=brake recall Golf` (cards link to `?section=recalls`, announced, input keeps focus).
- Release entry v2.1701. Not done: admin tab (A3c), model-page sections (A4); e2e / `a11y.spec.ts` not extended.

## AI chat Phase A3c: admin Vectors tab ✅ DONE (2026-12-08)

- API: `apps/api/src/semantic-search/admin-vectors.{controller,service}.ts` (+ tests), `SemanticSearchService.nearestChunks` made public and returns the row `model`; `escapeLike` helper. Shared contract `packages/shared/src/adminVectors.ts`.
- Web: `routes/admin/vectors/` (`AdminVectorsTab`, `VectorHitsTable`, `IlikeList`, `VectorMissesList`, `use-admin-vectors-actions`, `helpers`), `adminVectorsQuery` / `adminVectorMissesQuery`, `admin.vectors.*` ua / ru / en. Tests: api helpers, service, controller (401 / 403 / 400); web tab incl. axe.
- **Not verified in a real browser as admin:** sign-in is Google / Telegram / email and the dev DB is real, so no admin session was made; only the 401 guard on the running dev API was checked.
- No release entry and no app version bump: admin-only tab, no user-visible change.

## AI chat Phase A4b: "Search recalls" on the model page ✅ DONE (2026-12-08)

- API: migration 0109 `app.ai_chunks.models text[]` (+ GIN), filled by `recallDocs` with every covered `<make>/<model>`; `GET /api/search/semantic?source=recall&forModel=<make>/<model>` (Zod refine: `forModel` needs `source=recall`), no `search_misses` row.
- Web: `recallSearchQuery`, `recallHitTarget`, `id="recall-<market>-<code>"` on the list rows, `useRecallFocus` (open group, expand row, scroll, highlight), `components/RecallSearch.tsx` (debounced, min 3 chars, online-only, hits hidden on `miss`), `modelKey` plumbed `ModelVariants` -> `ModelSections` -> `RdwRecalls`. Keys `vin.recallSearch.*` (vin pack; `RecallSearch.tsx` is an owner).
- Release entry v2.1735. Not done: the 0.152 recall miss cutoff is unchecked on per-model queries; prod check after deploy is the owner's (PLAN "After deploy").

## AI chat Phase A5b: `mot` provider (UK MOT common faults) ✅ DONE (2026-12-09)

- DB: migration 0110 widens `ck_ai_chunks_source` with `mot` (one ALTER, drop + add); `AI_CHUNK_SOURCES` / `SEMANTIC_SOURCES` + `mot`; `models` (0109) holds the one `<make>/<model>`.
- Scripts: `loadMotDocs` + pure `motDocs` / `motBandBody` / `motPercent` / `motBandCaption` in `ai-sources.ts` (unit-tested), wired into `ai-index.ts` `PROVIDERS`. Reason names moved to `packages/shared/src/motReasonLabels.ts` (`motReasonLabel`; web `MotReasons.ts` re-exports it).
- Shared / API: `SEMANTIC_DEFAULT_SOURCES` (no `mot`) is what an unfiltered search and `ai:golden` query, so the all-sources answer and its miss rule did not change; `mot` is 0 in the bonus and in the per-source cutoff (not a real cutoff, see features-reference).
- Not done (A5c / A5e): resolver, `model` / `band` narrowing, UI card. Trim-family models (70 on dev) have no chunks.

## AI chat Phase A5c: `mot` query side ✅ DONE (2026-12-09)

- Shared: `packages/shared/src/motQuery.ts` (pure, unit-tested): `parseMileageKm` ("200 тис", "200 тыс. км", "150k km", "150 000 км", "120000 miles" -> km; a bare number counts from 10 000 up, so "2015", "2.0 TDI", "190 км" are not mileage), `buildMotLexicon`, `resolveMotQuery` -> `{ models, km, band, symptoms }` (band = `motBandOf('car', km)`). Contract: `forModel` now also valid with `source=mot`, new `band` (0-7, needs `source=mot`), response `resolved` (nullable optional).
- API: `MotLexiconService` (names of the models the `mot` chunks cover: catalog make / model names, make slug, ua / ru make respelling; 1 h cache). `SemanticSearchService.searchMot`: model and band are a filter, only the symptom words are embedded; no known model = `miss: true` with no hits; a band without a document for the model is dropped and `resolved.band` is null. `nearestChunks` takes an optional `ChunkScope`; `forModel` uses `arrayOverlaps` (same result for one model). The unfiltered path is untouched (dev: "how do I check a VIN" still returns help/search first).
- Dev check (4283-doc index): "Volkswagen Golf 150k km suspension noise" -> golf / b5; "Ford Focus 120000 miles rust" -> 193 121 km -> focus / b5; "how do I check a VIN" and "brakes worn" -> miss; "Golf 2015 brakes" -> no mileage, 3 bands listed.
- Not done: a Cyrillic **model** name ("Гольф", "Королла") does not resolve (the catalog has Latin model names only; `catalog_alias` holds raw registry spellings like "GOLF ЗНГ"), a Cyrillic make with a Latin model does ("Фольксваген Golf"). Trim-family models still have no chunks. UI is A5e, query translation A5d.

## AI chat Phase A5c2: Cyrillic model names ✅ DONE (2026-12-09)

- Shared: `motSkeleton` (sound-alike key: Cyrillic transliterated, c/k/q, s/z, g/h, sh/ch/zh/kh/ph and double letters merged, a vowel run = `_`) and `MotLexicon.skeletons`; `resolveMotQuery` falls back to it for a Cyrillic word run that is not an exact model name, never for a make name. Tests in `motQuery.test.ts` (pairs Golf/Гольф, Corolla/Королла, Land Cruiser/Ленд Крузер, Qashqai/Кашкай ...; "Ауді А6" is Audi, not Fiat Idea; "гальма скрипять" is no model).
- First draft dropped vowels entirely and read "скрип" as Scorpio, "кермо" as Croma, "мотор" as Materia: the vowel-run marker removed every collision against ~90 ua / ru symptom words on the dev lexicon (664 models, 591 keys).
- Dev check: Гольф, Королла, Пассат, Октавія, Тігуан, Кашкай, Туарег, Фокус, Логан, Поло, Рав4, Сівік, Аккорд, Камрі resolve. Not: "Лачетті", "Джук" (differ in Latin).
- No data change, no reindex: API deploy only. Open: A5c2b (trim families).

## AI chat Phase A5c2b: trim-family `mot` chunks ✅ DONE (2026-12-09)

- `apps/api/src/mot/mot-family.ts` (+ test) moved to `packages/shared/src/motFamily.ts` (`MotCounts` typed locally); `mot.service.ts` imports it from `@carplates/shared`.
- `loadMotDocs`: reads `mot_keys` (car); a catalog model without an exact key gets `motTrimFamily` (prefix family), its issue rows merged and band stats summed. Test in `ai-sources.test.ts`.
- Dev `pnpm ai:index`: +855 chunks, 664 -> 730 models.

## AI chat Phase A5e: "Common faults" on the home results ✅ DONE (2026-12-09)

- Second query `source=mot` beside the unfiltered one (no API change, no reindex, `SEMANTIC_DEFAULT_SOURCES` unchanged, so the main miss rule and `ai:golden` stay as they were). Up to 3 `faults` cards first, with a UK chip and the "UK inspections of this model, not of your car" caveat; deep link `?section=faults&tab=b<i>`.
- A faults hit turns a main `miss` into `found` (the user named a model and a fault); a faults error is silent.
- Admin Vectors needed nothing: the select maps `SEMANTIC_SOURCES`.
- A5d closed without code (measured gap 3.4% of top-3 slots); open: A5f (translate the 235 `mot_reasons`, more sources).
- Deploy: web only. Not tried against the real API in a browser yet.

## AI chat Phase A5g: empty `mot` lexicon is not cached ✅ DONE (2026-12-09)

- `MotLexiconService.get()` caches only a lexicon with entries; an empty one (no `mot` chunks yet) is rebuilt on the next call, so `source=mot` works right after `ai-index` without an API restart. The in-flight `loading` de-dup stays.
- Test: `mot-lexicon.service.test.ts` (empty read not cached, a later non-empty read picked up, non-empty cached, concurrent reads de-duplicated).
- Found on prod: an empty lexicon cached for 1 h kept answering `{models: [], miss: true}`.
- Deploy: API only.

## AI chat Phase A5f-1: translated MOT reasons ✅ DONE (2026-12-09)

- The 235 `mot_reasons` without a hand-written label now have ua / ru names in `packages/shared/src/motReasonLabels.generated.ts` ([en, ua, ru] per code, same shape as `LABELS`). `motReasonLabel` reads hand-written first, generated second, so `untranslatedReasons` (the Google Translate link) and `motBandBody` (`ai-index`) both use them; the 80 hand-written labels are untouched.
- Decision trail: the local NLLB-600M pilot (30 codes, glossary, ru pivot for uk) was too weak (`Drive belt` -> "перевезення", `Footrests` -> "ноги", Russian words leaking into uk), so the owner translated the exported English side externally (`--export-en` -> `scripts/mot-reasons-{en,ru,uk}.tsv`) and `--import` builds the generated file from them. The NLLB mode, the glossary (`mot-reasons-glossary.ts`) and the degenerate-output retry stay for new codes.
- Script `scripts/src/mot-reasons-translate.ts` (`pnpm ingest:mot-reasons:translate`), read-only on the database. Tests: `motReasonLabels.test.ts` (hand-written wins, generated resolves, every entry has 3 non-empty languages, no degenerate output / em dash / trailing period / wrong-script letters), `untranslatedReasons` shrinks for a generated code.
- Dev: `pnpm ai:index` re-embedded the `mot` chunks (294 docs); `source=mot&lang=ru` answers in Russian.
- Deploy: shared change = api + ingest + web.

## i18n missing-key handler ✅ DONE (2026-12-09)

- `apps/web/src/i18n/missing-keys.ts` `createMissingKeyHandler({ isSettling, report })`: reports a key no loaded bundle (nor the `ua` fallback) answers, **once per key**. Wired in `i18n/index.ts` as i18next `saveMissing: true` + `missingKeyHandler`.
- **Not raised by lazy loading:** `index.ts` tracks `loading` (slices and deltas being fetched) and `isSettling` also waits for a deferred `ua` delta of the language (en core / safety / vin) once its own slice is registered. A key skipped that way is reported later if it is still missing.
- **Report:** dev = `console.warn` (key, pack, language); prod = Sentry breadcrumb `i18n` via `addBreadcrumb` in `lib/telemetry.ts` (queued, max 20, until Sentry starts after first paint; no-op with telemetry off). Breadcrumbs ride along with the next Sentry event, they are not events themselves.
- Closes the gap `packs.test.ts` cannot see: a pack key used through a shared / eager importer of an owner file (the prod trace of raw `stats.top.*` / `stats.weight.*` on the home page).
- Tests: `i18n/missing-keys.test.ts` (once per key, slice name, skip while settling then report, real i18n wiring warns once and stays silent for an existing key), `lib/telemetry.test.ts` (`addBreadcrumb` safe before Sentry and when off). Web-only deploy.

## AI chat Phase A: closed items ✅ DONE (2026-12-04 .. 2026-12-09)

Moved verbatim from the `PLAN.md` "AI chat" section on 2026-12-09 (open items and "After deploy" boxes stayed there).

- [x] A1 Infra + DB (2026-12-04): own image `infra/postgres/Dockerfile` = official `postgres:18.7` (digest-pinned) + PGDG `postgresql-18-pgvector=0.8.7`, built locally (no registry): dev compose `build:`, prod compose `build:` on the VPS (`deploy-api.yml` rsyncs `infra/postgres/`, `deploy-api.sh` runs `docker compose build postgres`), CI `infra/ci/start-postgres.sh` (replaces the `services:` container in `ci.yml` / `a11y.yml`), `zap-scan.mjs` builds it too. **Not** `pgvector/pgvector`: its tags were built 2026-05 with Postgres 18.4 (6 months behind 18.7) and the default tag is bookworm (glibc mismatch with the data). Migration `0107_ai_chat.sql` (`0105` / `0106` were taken; `app.ai_chunks` `vector(384)` + HNSW, `source` CHECK help|law|catalog|recall, `app.ai_usage`), Drizzle `aiChunks` / `aiUsage` (built-in `vector` column). The `search_misses` migration (A3a) is now `0108`.
- [x] A2a (2026-12-04): new workspace package `packages/ai` (`@carplates/ai`, `embed(texts, "query"|"passage")`, `Xenova/multilingual-e5-small` q8, `@huggingface/transformers` 4.3.2, lazy singleton, E5 prefixes, L2-normalized, `EMBEDDING_MODEL` stored per row); used by the indexer (scripts depend on it; ingest Dockerfile + `detect-changes.sh` updated). Test `embedder.test.ts` (ua / en / typo). **Measured:** same-language and typo retrieval work, ua query -> en passage does NOT (0.775 = unrelated), so A2c must index translated recall texts. Process RSS ~600 MB with the model, so the API (`mem_limit: 1g`) is tight: **A3a must raise it or use the sidecar**, bake the weights into the image (container is `read_only`, no HF download at runtime) and add `packages/ai` to `apps/api/Dockerfile` + the api regex in `detect-changes.sh`.
- [x] A2b (2026-12-04): pure chunker `scripts/src/ai-chunk.ts` (headings + law article lines, **400 tokens max, 50 overlap**: e5-small truncates at 512, so not the ~800 of the first plan; 3 chars per token estimate), `ai-corpus.ts` (Zod front-matter `title` + in-app `url`, loader that fails when a language lacks a file, plate-region text **generated** from `REGIONS` / `LEGACY_REGIONS` / `PLATE_SERIES` + `localizeRegion`, `planIndex`), `ai-index.ts` (`pnpm ai:index [--dry-run]`, job `ai-index`, manual only: embeds new / other-model hashes, retitles, deletes vanished hashes, only for the sources it has a provider for = `help`). Corpus `scripts/seed-data/ai-corpus/help/{ua,ru,en}/{about,search,plate-format,data-sources}.md` (+ generated `plate-regions`) = 60 chunks, indexed in dev (5 s); `.dockerignore` lets the corpus into the ingest image; `@carplates/db` index now exports `aiChunks` / `aiUsage` / types (A1 had left them out). **Law corpus not done** (needs curated zakon.rada.gov.ua text): add as a `law` provider in `ai-index.ts`. Checked: ua / ru / en questions and a typo land on the right chunk (distance 0.10-0.16). A2c adds its providers next to `help`.
- [x] A2c (2026-12-04): `scripts/src/ai-sources.ts` (pure text building + loaders, `ai-sources.test.ts`) adds providers `catalog` and `recall` to `PROVIDERS` (loaders now get the `db`). **catalog** = 1689 models + 109 makes x ua/ru/en (5394 chunks): name, up to 20 raw `catalog_alias` spellings (Cyrillic too), no counts (stable hashes), url `/cars/:make/:model`. **recall** = 572 chunks, `recall/<rdw|ca>/<id>`, url `/cars/:make/:model?section=recalls` (`LazySection` mounts on that target) of the biggest covered model with a page; a language is indexed only when every present field is translated (stored NLLB texts; CA English original counts for en), never raw nl/en as ua/ru. **Coverage is limited by translations:** only 290 texts are translated (of ~16k), so few of the 5319 RDW / 1595 CA campaigns are indexed; every run of `ingest:*-recalls:translate` + `pnpm ai:index` adds more. **Not indexed:** NHTSA (live API, no table) and `mot_reasons` (313 English-only strings, no ua/ru: needs a translation pass first). Dev index = 6026 chunks (full run 1-2 min). Checked: ua / ru / en model-name queries hit the model (0.15-0.17), recall topics hit recalls; **Cyrillic make names (Фольксваген) are not in the text**, so such queries rank by topic only: add Cyrillic make names (A3a or a catalog_alias pass).
- [x] A2c follow-up (2026-12-04): Cyrillic make names in the `catalog` docs (`brand_pronunciation.respell` ua / ru, "Фольксваген Golf" in the ua / ru model docs, make docs too), `pnpm ai:index` re-run; ua "Фольксваген Гольф" -> Volkswagen Golf 0.12, ru "Шкода Октавия" 0.12, ua "Шкода Октавія" 0.14
- [x] A3a (2026-12-04) `GET /api/search/semantic?q=&lang=[&source=&limit=]` + migration `0108` `app.search_misses`: `packages/shared/src/semanticSearch.ts`, `apps/api/src/semantic-search/`, one hit per document, `miss` flag, `SEMANTIC_MISS_DISTANCE` = 0.185 (measured: on-topic 0.100-0.176, off-topic 0.189-0.215), throttle 20/min, edge cache 1 h, not offline. **Infra: api `mem_limit` 1g -> 1536m, weights baked into the image (`/app/models`), `packages/ai` in the api Dockerfile / `detect-changes.sh` / `deploy.yml` paths; no sidecar.** pgvector pitfall: a `lang` filter over HNSW needs `hnsw.iterative_scan = relaxed_order` (else zero rows; `strict_order` gave wrong rows). Details: `docs/features-reference.md` "Semantic search", write-up in `docs/plan-done.md`
- [x] A3b (2026-12-04) Home input fallback: `components/semantic/` (`helpers.ts` `isFreeTextQuery`, `use-semantic-search-actions.ts`, `SemanticResults`, `SemanticHitCard`), `semanticSearchQuery` (`['semantic', lang, q]`, online-only, not in `offline-cache.ts`), `/?q=` URL state, placeholder + hint + `InfoPopover` (`search.semantic.*`, core keys, ua / ru / en). Details: `docs/features-reference.md` "Semantic search"
- [x] A5a (2026-12-08, spike, dev only, script deleted) "Common faults" vector source. Prototype in memory: top 300 car models, 7941 chunks, ua / ru / en, 10 queries per language + 5 off-topic. **Grain B (one chunk per model x band) wins**: right model first 10/10 ua, 10/10 ru, 9/10 en (grain A, all bands in one chunk, 8 / 7 / 5; the chunk is longer than the 512-token model input). **Band is not picked by the vector** (ua 6/10 on the whole query, ru / en 0-1; symptom words only 3 / 0 / 0): A5c must resolve mileage to a band in code and filter. **No distance cutoff separates miss from hit**: whole query on-topic 0.11-0.17 vs off-topic 0.16-0.23; symptom-only inside a model 0.15-0.24 overlaps fully. Decision for A5b / A5c: the miss rule is "no known model in the query" (distance only orders hits). ua scored best, no sign ua / ru need en translation; the gap is reasons without a label (omitted from ua / ru chunks), so A5d stays open until that gap is measured
- [x] A5c (2026-12-09) Query side: pure `resolveMotQuery` / `parseMileageKm` in `packages/shared/src/motQuery.ts`, `MotLexiconService`, `source=mot` filters on model (`forModel`) + `band`, embeds only the symptom words, miss = no known model, `resolved` in the answer; unfiltered answer unchanged. Gaps: Cyrillic model names do not resolve; the 70 trim-family models still have no chunks (owner chose to keep A5c to the resolver + endpoint). Write-up in `plan-done.md`
- [x] A5c2 Cyrillic model names resolve by sound (`motSkeleton` in `shared/motQuery.ts`, no new data, no reindex; deploy = API only)
- [x] A5c2b (2026-12-09) trim-family models get `mot` chunks: `motFamilyOf` / `mergeIssueRows` / `evKeyOf` / `commonModelName` moved to `packages/shared/src/motFamily.ts`, `loadMotDocs` pools the family (`motTrimFamily`); dev reindexed, 664 -> 730 models
- [x] A5d (2026-12-09, measured, NOT built: the gap is too small; the 235 untranslated reasons are the real fix, see A5f). Dev, `motIssues` kind car, 18480 band rows, 313 reasons of which 78 have a ua / ru label: the top-3 reasons lose a slot in 1522 of 44935 (3.4%, 1355 rows = 7%) and the lost reasons carry 0.2% of the top-3 count mass. 2229 rows (12%) have no labelled reason at all, but they still carry the groups line. Query translation would not recover those reasons (their text is not in the ua / ru chunks); translating `mot_reasons` would. Original plan: Query translation for gaps (decide after A5a): the doc side is already ua / ru / en, so a ua / ru question is searched in its own language. Only if the spike shows gaps (untranslated reasons) add ua / ru -> en query translation: compare the local NLLB / OPUS (as in `ingest:*-recalls:translate`) against Gemini (Phase B, free-tier budget); cache by normalised query; never send plate / VIN text
- [x] A5e (2026-12-09) UI, shipped as: home results fire a second `source=mot` query (`semanticFaultsQuery`), up to 3 "Common faults" cards (UK chip + caveat) go above the other hits; the admin Vectors source select already listed `mot` (it maps `SEMANTIC_SOURCES`). Original plan: a "Common faults" card type in `SemanticResults` (deep link to `?section=faults&tab=b<i>`, UK flag chip, the "UK inspections of this model" caveat), `mot` in the admin Vectors source select, `search.semantic.*` / `admin.vectors.*` keys ua / ru / en
- [x] A5g (2026-12-09) `MotLexiconService.get()` must not cache an empty lexicon (found on prod 2026-12-09: a `source=mot` request before `ai-index` had built the `mot` chunks cached `{models: []}` for 1 h, so every query missed after the index appeared). Cache only a lexicon with entries (or a short TTL when empty), add a unit test; API-only deploy
- [x] A5h (2026-12-09) `parseMileageKm` read "EV6 100k" / "Model 3 120k" as 6 100 / 3 120 thousand (out of range, so no mileage and all bands shown); fixed in `shared/motQuery.ts` + tests, API-only deploy. Also seen on prod: ru "Тойота Камри" does not resolve (Camry vs Камри sound differs), not investigated
- [x] A5i ru / ua model names that sound different from the Latin catalog name: Камри already resolved (the prod miss was the empty cached lexicon, A5g); fixed Лачетті (soft c as ch) and Джук (leading j = дж, silent final e) in `motSkeleton`, tests incl. a symptom-word collision check; API-only deploy. "Солярис" has no UK MOT data (not a bug)
- [x] A5j small fixes after the A5 prod check: "Нісан" (one с) now resolves Nissan (Cyrillic makes match by sound, 4+ skeleton characters) and the main search embeds the query without its mileage phrase (`stripMileage`), so "Нісан Джук 85 тис гальма" no longer ranks "Nissan 100 NX" first; tests in `motQuery.test.ts`; API-only deploy
- [x] After deploy (A5j): home search "Нісан Джук 85 тис гальма" (a new query) lists "Nissan Juke" above "Nissan 100 NX"; "Golf 100 тис гальма" still shows the faults card first - checked on prod 2026-12-09: Juke first, Golf faults card first
- [x] After deploy (A5f-1) (2026-12-09, checked on prod: mot chunks 4575 en / ru / ua, dev 4568 each; Panda b5 chunks list reasons in ru / ua; faults UI in ru / ua has no Translate link): VPS reindex `bash /opt/carsua/compose/run-ingest.sh ai-index`, then `SELECT source, lang, count(*) FROM app.ai_chunks WHERE source = 'mot' GROUP BY 1, 2` (docker compose exec postgres psql, as in the header of this section) and a fresh ru / ua `GET /api/search/semantic?source=mot&lang=ru&q=<a new query, percent-encoded>` whose reasons line is in that language; on a car's faults section in ua / ru the "Translate" link no longer shows for known reasons
- [x] A5f-1 DONE 2026-12-09 (owner translated the exported English labels externally: NLLB-600M was too weak, see plan-done; `pnpm ingest:mot-reasons:translate --import` builds `motReasonLabels.generated.ts`) (decided 2026-12-09, owner: local NLLB, ahead of time, no server-side translation) translate the 235 `mot_reasons` without a ua / ru label with the existing local NLLB-600M tooling (`scripts/src/rdw-recalls-translate.ts` pattern: transformers.js, DirectML GPU, glossary, resumable). Output = a reviewable generated file next to `packages/shared/src/motReasonLabels.ts` (the 80 hand-written labels stay as they are and win), read by `motReasonLabel` so the UI (`untranslatedReasons` link shrinks) and `ai-index` (`motBandBody`) both use it; the owner skims the 235 results before merge (NLLB garbles technical words, use the glossary); update the "never machine-translated" header of `motReasonLabels.ts`; then `pnpm ai:index` on dev and `run-ingest.sh ai-index` on the VPS after the deploy

## AI chat Phase B: assistant drawer + Gemini API ✅ DONE (2026-12-10 .. 2026-12-11)

Plan: `docs/ai-chat-plan.md` sections 3 and 5; conventions: `docs/features-reference.md` "AI chat API" and "AI chat drawer".

- B0 (2026-12-10): model `gemini-3.5-flash-lite` verified in `models.list`, free tier 15 RPM / 500 RPD, `AI_DAILY_BUDGET` 400. Free tier means the chat is **off in the EEA, UK and Switzerland** (Cloudflare WAF block + `isChatRegionBlocked`; the launcher hides on `reason: region`).
- B1 (2026-12-10): `POST /api/chat` streams SSE (route name fixed because of the WAF rule), `GET /api/chat/status`; `GeminiChatProvider` with retrieval (semantic search top 4 + UK MOT faults), tools `lookup_plate` / `plate_history` / `decode_vin` / `stats_top` / `auction_top` (owner type, address, department never sent), daily budget table `app.ai_usage` (migration 0111). Dev uses a fake provider (`AI_CHAT_FAKE`). Prerequisite fix: unknown `/api/*` paths return a JSON 404 instead of the SPA HTML.
- B2 (2026-12-10 / 11): right-side drawer on `ui/Modal`, reducer-driven states, Stop / Retry, tool rows, source chips, `?chat=1` deep link, resizable width, "Ask the assistant" entry points, privacy section. 2026-12-11: autosaved history (up to 20 conversations in `localStorage`), history slide view, chip kinds told apart, chat kept on link click, personal-data guard before send (`detectPersonalData`, FE only).
- Side fixes: semantic search 429 shows "wait about 30 s", throttle 20 -> 40/min; recall "Show in list" first click; alarms poll every 40 s (Stfalcon allows 2 requests a minute; `ALARM_POLL_SECONDS` default 40, min 30).
- B3b step 1 (2026-12-11): `app.chat_traces` (migration 0113), one row per answer, ids and counters only, 90-day purge, `done.answerId`.
- B3b step 2 (2026-12-11): thumbs + reason picker under each answer, `PATCH /api/chat/answers/:id` (Zod enums, 204 / 404, throttled), citation click as `cited_click`, rating kept in the local history, privacy and About text updated (ua / ru / en); details in `features-reference.md` "AI chat answer feedback".
- B2 leftovers (2026-12-11, not deployed): `AskAssistantLink` on the catalog model / make not-found cards and the empty search history (ua / ru / en questions, link renders only when the chat is enabled); release item and day version `v2.1809` in `releases/2026-12.ts`.
- Admin "AI usage" (2026-12-11, not deployed, no migration): `GET /api/admin/ai-usage?days=` over `app.ai_usage` and a "Gemini usage" section at the top of the Chat quality tab (today's calls against `AI_DAILY_BUDGET`, window totals, input / output tokens, errors by code, by-day table); counters only. Google's own page shows no tokens on the free tier, so this is the only token view. Details in `features-reference.md` "AI chat answer feedback".
- B3b step 3 (2026-12-11): admin "Chat quality" tab (`/admin?tab=quality`) over `app.chat_traces`: ratings by day, p50 / p95 first token and done, tool error rate, source click-through, errors by day, down-voted list (ids and counters only); `GET /api/admin/chat-quality?days=` with a 7 / 30 / 90 day window, ua / ru / en strings.
- Docs 2026-12-11: About page gets the assistant feature and the Google Gemini source; release days 2026-12-10 and 2026-12-11.

## Fun cards `/fun-cards` ✅ DONE (2026-12-11)

Steps 1-10 of `docs/fun-cards-plan.md`: pure helpers and renderer, hub + editor route, photo picker (IndexedDB, crop, levels), drunk mode, PNG / PDF / scan export, saving (guest localStorage, account `funCards` in `userSettingsSchema`), guide `/read/driver-docs`, prefill via `?plate=` / `?vin=` and the "🪪 Fun docs" chip, docs. The watermark is always burned in; the photo never leaves the device (privacy page updated). Conventions: `features-reference.md` "Fun cards".

Later the same day (v2.1834 / v2.1835): a random placeholder avatar until a photo is uploaded, quieter watermark styles (the mark itself stays on every render), a hideable "FUN CARD" title, the sticky card clears the header, the drunk tilt cut from 18 to 12 deg so the card stays in its column, `/read/driver-docs` facts re-checked; About gets the brief entry and the jsPDF / react-easy-crop sources.

Open after the build: the account sync was not browser-checked with a real sign-in; the guide banner is a placeholder (replace, then `pnpm build:read-images`); chip offline hiding is only unit-tested; Backlog: international licence, green card, temporary permit, power of attorney, form 083/o; MediaPipe face crop; background removal.

## MCP server for AI agents ✅ DONE (phase 1, 2026-12-11)

Plan: `docs/mcp-plan.md`; conventions: `features-reference.md` and `checklists.md` "new endpoint".

- `POST /api/mcp` (Streamable HTTP, stateless, anonymous, per-IP `MCP_THROTTLE`, `MCP_ENABLED`) with 7 tools: `search_knowledge`, `similar_models`, `registry_stats` (capped at 50 brands / bodies, `MAX_RESULT_CHARS` guard), `wanted_stats` (aggregates only), `auction_stats`, `catalog_makes`, `catalog_model`. No plate / VIN tools (owner decision on phase 2 still open).
- Discovery: `ard.json`, `ai-catalog.json` (`application/mcp-server-card+json`), `llms.txt`, About note.
- Published in the official MCP Registry as `app.carsua/carsua@1.0.0` (DNS TXT proof on Cloudflare; re-publish with a bumped `version` when the tool list changes, `infra/mcp/server.json`). Checked as a custom connector in Claude.ai.
- Guide page `/mcp` (Claude, Claude Code, ChatGPT, Cursor, VS Code, curl snippets), in the sidebar, sitemap, footer and About.
- Docs 2026-12-11: About gets the Model Context Protocol source.

## Photo search: car model guess + live progress (2026-12-12)

Built in S1-S8 (plan: [photo-model-guess-plan.md](photo-model-guess-plan.md); conventions: features-reference.md). **The S3 gate FAILED** (held out by plate: SigLIP 2 probe make top-1 39.6 % / model top-3 43.8 %, kNN 51.0 % / 36.5 %, CLIP probe 39.6 % / 42.7 %; needed 70 % / 50 %); the owner shipped the model-guess cards as an experiment behind `PHOTO_MODEL_GUESS` (score floor 0.35) and may remove them after trying them on prod. The live progress part (S6 client steps, S7 NDJSON server steps) does not depend on the guess and is a plain feature.

- S8 manual check (2026-12-12, dev, real Chrome): a plate-less Ford Focus photo streams the steps (prepare, upload, server, detect, document, cars) and ends with the card "Ford Focus" linking to `/cars/ford/focus` (a Wikimedia photo, i.e. a training photo, so this is not an accuracy test); a second Focus photo gave no card (below the floor, nothing shown). A Ukrainian plate photo (AI1920JA) streams the steps with a registry step and makes no `/model` call. Phone width (no overflow), light theme and ua / ru strings checked. Not checked: a VIN photo (none at hand; the hook never calls the guess in VIN mode, covered by tests), the Challenger photo (not on this machine), proxy buffering on prod.
- Docs: features-reference section, About credit (`siglip2` source, Wikimedia note), release entry v2.1848.
- Prod check + polish (2026-12-13, after deploy of PR #357): steps update step by step on prod (no Cloudflare / nginx buffering seen); a Mustang (Shelby GT350) photo got "Ford Mustang" (right). Only a handful of photos tried, so no hit rate yet; the S3 gate stays FAILED and keep / remove is still the owner's call. Overlay left-aligned; "Plate / Car shape recognized in N s" lines added (shown only with a result). Release entry v2.1852.

## Data insights: holding time, theft rate, VIN flags, auction prices ✅ DONE (2026-12-13 .. 2026-12-14)

Plan and per-step notes: `docs/data-insights-plan.md`; conventions: `features-reference.md` "Data insights".

- Steps 0-5: shared `dataInsights.ts` (gates, age bands, VIN year / WMI decoders); rollups `stats_ownership`, `stats_theft`, `vin_flags` (migrations 0114-0116); `GET /api/stats/ownership`, `/api/wanted/theft`, `/api/stats/vin-flags`, `/api/auctions/prices`; model-page blocks, `/stats` Ownership tab, `/wanted` ranking, `/auctions` panel, "Attention" chip, owner / theft lines on the result card.
- Step 6 (2026-12-14): public doc prefixes, MCP tools `ownership_stats` / `theft_stats` / `auction_prices`, Cloudflare rule text + purge list, offline-cache decision (online-only), no `sections` ids. Calibration of auction prices against C4 recorded in the plan.
- Step 7: docs, About feature `insights`, release entry v2.1910. Deploy and VPS spot-checks: PLAN.md "After deploy".

## ALPR model files: one pinned, hash-verified fetch (2026-12-14)

Problem: models loaded three ways (committed YuNet / YOLOX, the vision towers via `fetch_car_models.py`, fast-alpr's detector + OCR via `warmup.py` into `~/.cache` with no hash check) and the Dockerfile had two RUN steps for it.

- `car_models.lock.json` gained an `alpr` entry (URL, `$HOME`-relative path, sha256, package pin) for the detector, OCR model and OCR config. `fetch_car_models.py` fetches towers + these files in one step, fails on a mismatch, checks the installed packages still use the lock's URLs / cache paths, and ends with a smoke load of the service's ALPR. `--text` (`pnpm alpr:labels`) skips the fast-alpr part. `warmup.py` deleted.
- New `alpr_weights.py` (`make_alpr()`), used by `app.py` and the fetch script. Read from the installed packages (fast-alpr 0.4.0, open-image-models 0.6.0, fast-plate-ocr 1.1.0): the **OCR** accepts `ocr_model_path` / `ocr_config_path`, so it loads from the pinned files; the **detector** does not (a local file needs `backend` + `class_labels`, which `LicensePlateDetector` never forwards), so it loads by name from the cache and is only verified.
- Checks (local): a fresh download matched the hashes of the image then in prod; a flipped digit in the lock failed the build (`sha256 mismatch ...`); `pnpm alpr:test` 42 tests OK; offline load as uid 10001, read-only root, `HOME=/opt/alpr-home`. Deploy checks: PLAN.md "After deploy".

## Racer multiplayer ✅ DONE (2026-12-13, deployed)

Online lobby with random names and Fooocus avatars, challenge / accept, versus car-select screen and a race on a shared seeded road. Plan and per-step results: `docs/race-multiplayer-plan.md`; checklist: PLAN.md "Racer multiplayer".

- Step 1: seeded RNG and equal physics (`lib/racer/rng.ts`, `Racer.setMatch(seed)`). Steps 2a / 2b: shared Zod messages, nicknames, lobby / room / challenge services on an injectable store; Nest WebSocket gateway `apps/api/src/race/` (`/api/race/ws`, ping 25 s, 30 msg/s cap, per-IP cap), Redis store + bus for blue/green, `RACE_*` limits in `env.ts`, metrics.
- Steps 3 / 4: versus screen, online player list, racing with the opponent (extrapolated car, bump rules, standings, damage and progress of both players, rejoin within 30 s, end reasons, invite link). Practice races against a bot (3 levels), 8-bit looping music with its own switch, connection-quality hint, pause in the single drive.
- Checks: two-browser Playwright spec (`e2e/tests/race-multiplayer.spec.ts`), 300-socket load test (RSS 244 MB, ping p95 20 ms), lag contact fix (constant-acceleration extrapolation), `ws` bumped to 8.23.1. Open: a small `race:load-test` against prod (PLAN.md).

## Small UI and mail polish (2026-12-14 .. 2026-12-15)

- PWA: a low-key cue while a new version downloads (`use-pwa-actions.ts`).
- Auctions: `AuctionPricesPanelSkeleton` + a smooth fade for the sold-lot price panel (`global.css`).
- Mail: the OTP label reads "Your verification code:" (en/ua/ru, `mail-text.ts`) so mail clients offer a copy-code action.
- Racer: a traffic car counts as a bump only when in contact along the road.
- Open data round 3 (OBFCM + Traficom): R0 done 2026-12-15, both sources verified (CC BY 4.0), findings in `docs/REAL_WORLD_DATA_PLAN.md` (owner approves each stage).

## freeCodeCamp deploy article vs our stack, ALPR Zod, host tooling (2026-12-15)

- Compared the article's stack (Ubuntu, SSH keys, UFW, Fail2Ban, swap, Nginx, Let's Encrypt, Cloudflare, GitHub Actions, SCA/SAST/DAST, btop, GoAccess) with ours: everything is already covered or exceeded; GoAccess, Bandit (CodeQL + Opengrep already scan Python) and Supervisor/Gunicorn are not needed.
- ALPR container JSON is Zod-parsed in the api (`recognize.types.ts`, `local-recognize.service.ts`, `vin-recognize.service.ts`; `fetchJson` is not usable for the internal http `ALPR_LOCAL_URL`). `cloud-recognize.service.ts` still casts.
- Host: live SSH check (root and password login off, fail2ban sshd jail active), fail2ban `jail.d/carsua.conf` (1 h ban, up to 1 w, 3 tries) and `btop` applied on the VPS and added to `bootstrap.sh`; `host-audit.sh` snapshots both monthly and flags a weaker setting.

## Open data round 3, R1 Traficom ingest (2026-12-15)

- New `registry.fi_vehicle_stats` (migration 0117): Finnish passenger cars (M1/M1G) aggregated per make/model/first-use year/fuel (n, odometer p25/p50/p75 as km at the last inspection, median kW/cc/mass/size/seats/CO2, colour/body/gearbox shares as jsonb codes). No FKs.
- `scripts/src/traficom.ts` + `traficom-parse.ts`: stream the 956 MB latin1 ";" file in about 30 s, skip rows with a wrong column count, bounds (odometer 0 < km <= 1,000,000), make = text before the first comma, leading make token stripped from the trade name, PHEV = `sahkohybridinluokka` 01; `--dry-run`, `--match-rate`, `--from-csv`, `--export-csv`. Seed `seed-data/fi-vehicle-stats.csv.gz` (21,373 rows).
- `packages/shared/src/fiMatch.ts`: thresholds (display n >= 10, percentiles n >= 30) and `matchFiModel`. UA registry match rate 77.9 % of passenger cars at n >= 10 (79.0 % at n >= 3). Details and decisions: `docs/REAL_WORLD_DATA_PLAN.md` "R1 results". No API/UI yet (R3+).

## Open data round 3, R2 OBFCM ingest (2026-12-15)

- New `registry.fuel_real_world` (migration 0118): EU OBFCM real-world fuel (JRC, CC BY 4.0) for cars first registered 2021-2023, aggregated per make/model/registration year/fuel/powertrain (ice/hev/phev): n >= 10, real l/100 km p25/p50/p75, kWh/100 km and electric driving share (PHEV), CO2, the official WLTP figures and the real-vs-official gap p25/p50/p75 (not for PHEV). No FKs.
- `scripts/src/obfcm.ts` + `obfcm-parse.ts`: stream the 2.2 GB file in about 3 minutes with csv-parse, explicit `EEA_Mh` -> brand map (57 spellings) with name rules for the shared manufacturers, bounds, name cleaning; `--dry-run`, `--match-rate`, `--from-csv`, `--export-csv`. Seed `seed-data/fuel-real-world.csv.gz` (3,569 rows).
- `packages/shared/src/fuelRealMatch.ts`: thresholds and `selectFuelRealWorld` (reuses `matchModelRows`, +/-3 year window, model roll-up for older cars). UA registry coverage 49.0 % of passenger cars (56.2 % of make_year 2019-2024). Details and decisions: `docs/REAL_WORLD_DATA_PLAN.md` "R2 results". No API/UI yet (R3+).

## Open data round 3, R3 API (2026-12-15)

- `GET /api/fuel` returns an optional `realWorld` block (OBFCM via `selectFuelRealWorld`: own-year or model roll-up, PHEV electric share and kWh/100 km instead of a gap, null on a miss). New `GET /api/fi-stats` (`apps/api/src/fi-stats/`): Traficom mileage by age (km at last inspection), cars still registered by first-use year, colour/body/gearbox shares, spec fallback medians; matching `matchFiModel` + `selectFiRows`.
- Contracts in `packages/shared/src/fuelReal.ts` and `fi.ts` (all new fields `.nullable().optional()`, `schemas.ts` untouched); web: `getFiStats`, `fiStatsQuery`, offline group `fi-stats`, `getFuelEconomy` parses the extended schema. No UI yet (R4). Tests: shared unit, API integration (`fi-stats.int.test.ts`), offline cache. Details: `docs/REAL_WORLD_DATA_PLAN.md` "R3 results".

## Open data round 3, R4 result card (2026-12-15)

- **Fuel block** (`components/RealWorldFuel.tsx`, inside the emissions section `FuelEconomy`): real l/100 km (PHEV: l/100 km + kWh/100 km + electric share, no gap), "+X % vs official", n cars, "small sample" flag; scope `model` says "registered 2021-2023" and that the roll-up is an n-weighted mean. Hidden on a miss. **Cost calculator** (`FuelCostCalculator.tsx`, `use-fuel-cost-actions.ts`, `RealWorldFuel.helpers.ts`): real consumption x km/year x price; inputs (km, petrol, diesel, other, kWh prices) in localStorage `carplates.fuelCost`, Zod-parsed; the default prices are editable placeholders (the site has no price feed). `CO2Badge` popover gets a real-world gap line (`realGapPct`).
- **Mileage block** (`components/FiMileage.tsx` + `.helpers.ts`, own `LazySection` without a share id, no share button): km at the last inspection (median, p25-p75; always worded "at last inspection"), mileage-by-age chart (`ColumnChart`, only `kmReliable` years) and cars-still-registered per first-use year (counts, never a survival rate), colour / body shares translated from Traficom codes (`fi.colour.*`, `fi.body.*`), gearbox shares shown as "type N" with a note (no official labels). Hidden on a miss.
- **Specs fallback:** `RdwSpecs` queries `fiStatsQuery` only when RDW has no match and renders the Traficom medians through `fiMatchToRdwSpecs` (min = median = max, so no spread row) with Finland-specific badge, footnote and info text.
- i18n in core (ua/ru/en, no gaps, so no DELTAS entry): `fuelReal.*`, `fi.*`, `co2.infoRealGap*`, `rdw.*Fi`, `about.source.traficom|obfcm`; About SOURCES and the fuel feature text; release entry on 2026-12-15, app version v2.1919.
- Tests: `RealWorldFuel.helpers.test.ts`, `FiMileage.helpers.test.ts`. Browser (dev, mobile width, dark and light): petrol Corolla 2015 (model scope, +14 %, 120,000 km), PHEV BMW 330e (year scope, kWh, 26 % electric), diesel Golf 2005 (+17 %, model scope). The Finnish spec fallback was not seen live (RDW matches every checked plate; a mocked miss was masked by the offline query cache), only unit-tested.

## Open data round 3, R5 catalog, compare, rankings, /fuel, /stats (2026-12-15)

- **API (all new, read-only):** `GET /api/fuel/real-world?make&model` (per registration year rows of a model, `CATALOG_THROTTLE` + `LOOKUP_CACHE`), `GET /api/fuel/real-world/overview` (gap by fuel / brand, thirsty and frugal boards per fuel, PHEV electric share; `ROLLUP_CACHE`, 1 h in-process memo), `GET /api/fi-stats/overview` (age buckets, fuel by first-use year, longest-living board; `ROLLUP_CACHE`, empty = `cars: 0`). Contracts appended to `fuelReal.ts` / `fi.ts`; pure builders in `packages/shared/src/fuelRealOverview.ts` and `fiOverview.ts` (tests). Not in `PUBLIC_API_PATH_PREFIXES` / MCP yet (R6). Queries `fuel-real-years`, `fuel-real-overview`, `fi-overview` are online-only (no offline group).
- **Longevity metric (`fiOldShare`):** of a model's still-registered cars first used 5-24 years ago, the share aged 15-24. Gates: at least 16 of those 20 first-use years with 20+ cars (the model was sold all along; a first version without it ranked discontinued models at 100 %) and 2,000 cars in the window for the board (300 for a compare row). Counts of what is on the road, never a survival rate; worded so in the info popovers. 43 models pass.
- **Web:** catalog `RealWorldYears` + `FiMileage` (`defaultOpen`, follows the picked year chip) as `LazySection`s in `ModelSections` (no share id: both hide on a miss); compare gets 4 OBFCM rows in "economy" (litres and gap for combustion cars, kWh and electric share for a PHEV, never a litre ranking against a PHEV) and a new "In Finland" group (typical km, cars of the year, old-age share; all neutral), sources `obfcm` / `traficom`; /stats rankings `RealWorldBoardsPanel` + `LongevityPanel`, overview `FinlandFleetPanel` (paired bars vs Ukraine, hybrids together); /fuel `FiFuelMixPanel` + `RealWorldFuelPanel`. All below-the-fold panels are `LazySection`s. Keys: core `fuelReal.*`, `fuel.rw.*`, `fuel.fi.*`, compare pack `compare.*`, stats pack `stats.rw.*`, `stats.longevity.*`, `stats.fi.*` (ua/ru/en, no DELTAS needed).
- **R4 follow-up:** gearbox chip colon ("тип 1: 56 %", via `fi.gearboxType`). `DEFAULT_PRICES` updated 2026-12-15 to Ukraine averages (petrol 78, diesel 91, LPG 58, kWh 15; minfin.com.ua, hand-refreshed, no scraper because the data is A-95 licensed).
- Browser (dev): Corolla catalog (per-year table, Finnish mileage chart), compare Corolla vs Octavia 2022, /fuel and /stats desktop dark + mobile light (no horizontal overflow), plate СЕ8752ЕК with no console errors. v2.1920.

## Open data round 3, prod rollout (2026-12-15)

Deployed to the VPS (the VPS has no pnpm, so `pnpm ingest:ratings:csv` / `pnpm ai:index` do not work there). New manual jobs `traficom-seed` and `obfcm-seed` (`scripts/src/jobs.ts`; the two seed CSVs are allowed into the image by `.dockerignore`) loaded 21,373 + 3,569 rows; `ai-index` re-embedded 1,119 chunks. Cloudflare: "Cache API rollups" gained `/api/fuel/real-world/overview` and `/api/fi-stats/overview`, "Cache model lookups" gained `/api/fuel/real-world` and `/api/fi-stats` (exact paths, not a `/api/fuel/` prefix: `/api/fuel` stays private). Verified MISS then HIT. Block titles now carry the source country (Specs (Netherlands), Real-world consumption (EU), Common faults (UK), like Typical mileage (Finland)); `DEFAULT_PRICES` refreshed. A per-model URL requested before the seed load kept its empty answer for up to 24 h (`s-maxage=86400`): purge those by URL after a first load. Chat check: Corolla and Yaris hybrid answered from OBFCM.

## Open data round 3, R6 extras: data-status, public API, MCP, chat, knowledge chunks, stat cards (2026-12-15)

- **R6 (first part):** `/data-status` rows `fuelRealWorld` (yearly) and `traficom` (quarterly); `docs/SCHEDULE.md` rows (manual, seed re-export after review); `PUBLIC_API_PATH_PREFIXES` gained `/api/fuel/real-world` and `/api/fi-stats` (`/api/fuel` itself stays private); MCP `catalog_model` returns `realWorldFuel` (per-year OBFCM rows, left out on a miss; the tool list is unchanged, so no Registry republish); AI chat tool `real_world_fuel` (`chat.tool.real_world_fuel`).
- **R6b, knowledge chunks (`scripts/src/ai-sources.ts`):** `catalogDocs(..., facts?)` takes `CatalogFacts` from `loadCatalogFacts` (reads `fuel_real_world` + `fi_vehicle_stats`, reuses `fuelRealYearRows`, `fiOldShare`, `buildFuelRealOverview`, `matchModelRows`, `matchFiModel`). A model doc gets `realWorldFacts` (real l/100 km per fuel with the rounded gap to the label, PHEV electric share, Finnish old-age share; samples under 30 cars left out, figures rounded so a re-ingest rarely re-embeds) and a make doc gets `brandFuelFact` (brand gap from the overview). ua / ru / en, `ai-sources.test.ts`. `pnpm ai:index` on the dev DB embedded 1,119 chunks (the rest unchanged); `pnpm ai:golden` 34/34, cutoffs untouched (catalog correct up to 0.1454, off-topic from 0.1607).
- **Stat cards (owner chose "shareable stat cards", not `/fun-cards` tiles):** `components/stat-card/` (`helpers.ts` pure specs `realVsLabelSpec` / `typicalKmSpec`, `draw.ts` 1200x630 canvas with the carsua.app mark, lazy `StatCardButton` "Save as image" -> PNG download, nothing uploaded). Mounted in `RealWorldFuel` (needs `name`, hidden for a small sample; PHEV shows kWh and the electric share, never a gap) and `FiMileage` ("typical km per year" = median reading / age, hidden under 1 year or on a small sample). Keys `statCard.*` (core, ua/ru/en). Tests `stat-card/helpers.test.ts`.
- **Wording:** `mcp.tool.catalog_model` and `about.ai` mention real-world fuel; release note on 2026-12-15 (v2.1924).
- **Owner-only, still open:** Cloudflare Cache Rule for `/api/fi-stats*` and `/api/fuel/real-world*`; run `pnpm ai:index` against prod after deploy (see PLAN.md "After deploy").

## CI Docker Hub pulls (2026-12-16)

- CI failed on Docker Hub 401/429: `DOCKERHUB_*` secrets existed only in the `production` environment, so CI jobs logged in with empty credentials. Fixed by repository secrets plus: `start-postgres.sh` builds from the ECR public mirror (fallback Docker Hub with retries), `start-redis.sh` and the new `vector-test.sh` use `pull_image` (`infra/ci/retry.sh`: mirror, Docker Hub, anonymous after `docker logout`). See `docs/deploy.md` (infra/ci).
- Deploy #77 `build-alpr` failed on a Docker Hub 429 pulling `moby/buildkit` in `setup-buildx` (anonymous, before any login). Re-run passed; `build-image` now logs in to Docker Hub first (optional inputs from `deploy-{api,ingest,alpr}.yml`).

## Mail and code idempotency (2026-12-16)

- **Audit:** code verification (`verifyCode`/`verifyLink`) and the digest claim (`app.digest_sends`) were already idempotent. The gaps were provider-side retries, the Redis fallback and repeated code starts.
- **Mail:** `MailService.send` always has a key (given, or `<kind>-<uuid>`). It is the BullMQ job id (as before), is reused by the direct fallback, and is sent to Resend as `Idempotency-Key` (24 h dedupe), so a worker retry after a lost response or a fallback after an enqueue that landed delivers once. `MailHandler` now receives the job's key. The digest passes `digest-<period>-<userId>`. SMTP has no equivalent header. Notices and contact mails keep a random per-call key on purpose (a repeat "new sign-in" notice is legitimate).
- **Code starts:** `EmailChallengeService.start` runs in one transaction per (purpose, address) under `pg_advisory_xact_lock`; a repeat start inside `EMAIL_RESEND_SECONDS` returns the open challenge (original expiry, remaining cooldown) instead of superseding it and mailing again. The send caps are counted after the previous request committed.
- **Tests:** `mail.service.test.ts` (shared key, `Idempotency-Key` header), `auth/email-challenge.int.test.ts` (Postgres: repeat start, 4 parallel starts, start after the cooldown). Conventions in `docs/features-reference.md` (digest section).

## Upfitter base models, step 4: web cards (2026-12-17)

- `specOf` (`apps/web/src/lib/spec-identity.ts`) feeds every model-level section and chip of `ResultCard` / `VinResult` with the base car of an upfitter code; registry-keyed items keep the raw pair.
- `UpfitterBaseChip` ("на базі HYUNDAI I30", link when the base has a catalog page, tooltip with ТОВ «Спец-Ком-Сервіс» and its site); `upfitter.*` i18n ua/ru/en.
- Tests: `spec-identity.test.ts`, `UpfitterBaseChip.test.tsx`, `VinResult.test.tsx` (new), `ResultCard.test.tsx` (SKS card). Next: step 5 in [upfitters-plan.md](upfitters-plan.md).

## Upfitter base models, step 5: catalog page, docs, deploy notes (2026-12-17)

- `CatalogBaseLine` ("на базі <Base>" from `model.base`: link, plain text when null) on `CatalogModelRoute`; photo strip, generations and `ModelSections` take `specOf(topBrand, topModel)` (`ModelVariants`). `СКС` has no logo file: `BrandLogo` falls back (test added).
- Docs: features-reference "Upfitter base models" + "Model catalog" line, release entry v2.1970, PLAN.md "After deploy" boxes. Tests: `CatalogBaseLine.test.tsx`, `BrandLogo.test.tsx`.

## Upfitter base models: prod check and title logo (2026-12-18)

- **Checked on prod after deploy #82** (19m 15s, all four components): `/KA8072HH` (chip, i30 photos with the "Фото іншого авто цієї моделі" credit, specs, raw text kept), `/cars/sks/rds` ("на базі Renault Duster", Duster photo, 5 291 cars, stats) and the `/cars/sks` hub (10 140 cars, 17 models) all render.
- **Title logo:** the grey square before the `/cars/sks/rds` title was `BrandLogo`'s placeholder (СКС has no logo file). `CatalogModelRoute` now passes `spec.brand ?? topBrand`, so an upfitter page shows its base car's logo; other models are unchanged (`specOf` returns the raw pair). Release v2.2002.
- **Open:** Data status shows the `catalog` job as `timeout` (run #831, 60 min limit, last ok 2026-10-30) although the СКС pages render (the base mapping is in `upfitters.ts`, not the catalog tables): re-run `run-ingest.sh catalog` on the VPS and note the duration (PLAN.md).

## Angular admin: first prod check (2026-12-18)

- Deploy #82 (api, web, ingest, ALPR) is green. Confirmed on prod: the admin loads, Data status and Ingest runs fill, API playground connects (28 types, `{ makes { name } }`), the new `/admin` link works, anonymous visitors get the sign-in link and `FORBIDDEN` on `ingestRuns` / `refreshDerived` (checked with curl), public GraphQL queries still work. The one console error is Cloudflare's injected `__CF$cv$params` inline script blocked by the CSP, present on every page (not an admin-ng bug). Caddy's `health_checker.active` log lines are the stopped blue/green colour.
- **Found on the way (web, all pages):** Sentry warns `beforeSendTransaction` is ignored with `traceLifecycle: 'stream'` (default since the 11.27.0 bump), so the plate scrubber may not run on transactions: tracked in PLAN.md ("Sentry `traceLifecycle`"). Still open for the admin: Run refresh round trip, crontab line, Sentry CSP reports.

## About page and release notes catch-up (2026-12-18)

- **Audit of 2026-12-13..18 (131 commits):** user-visible changes missing from `/releases` were added to `2026-12.ts` (2026-12-15: VIN page fills and PL/CZ register link-outs, registry-learned VIN decoder, "New sources" card, source country in titles, "Copy all info" with real-world fuel, fuel prices, plain-text chat; new day 2026-12-16: recall countries in the title, `/alternatives` rows, hero depth on WebGPU, no double emails; 2026-12-17: model photo fallback, touch-draggable compare divider; 2026-12-18: stable one-line photo strip, chat sheet with the phone keyboard). Versions re-set to `v2.<commit count at end of day>`: v2.1934, v2.1953, v2.1979, v2.2003. Admin-only work (Angular admin, GraphQL, GraphiQL, CI) is not release-note material.
- **About page:** `about.brief.insights` was missing (the short list lacked the data insights entry); `stats` was in `FEATURES` twice and both `about.feature.stats` / `about.brief.stats` existed twice in each dictionary (the later copy silently won, so the statistics hub text was never shown and the registry text rendered twice). The hub entry is now `statsHub`. `about.feature.vin` mentions the registry-learned decoder and the PL/CZ register link-outs.
- **New sources:** Minfin (fuel price defaults), dataovozidlech.cz (Czech register link-out), and the already written but never listed multilingual-e5-small, Meta NLLB-200 and pgvector (semantic search / recall translation credits).
- **CLAUDE.md** kept lean (see the commit): rules that already live in `.claude/rules` or skills are not repeated.

## Rules / skills compliance audit (2026-12-18)

Audit of the code against `.claude/rules`, the vendored skills and CLAUDE.md; plan, sub-tasks and handoff notes in `docs/rules-audit-plan.md`. No critical findings.

- **P1 bugs:** OPUS-MT pipelines are disposed after use; the Telegram first-login race takes a `pg_advisory_xact_lock` (no more 23505 → 500, int test); `vite:preloadError` reloads once (sessionStorage guard) so tabs left open across a deploy recover; cloud plate recognition validates the upstream JSON.
- **P2:** `deploy-api.sh` requires `healthz db` up on the new colour before the old one stops; every upstream JSON call (ALPR, alarms, fx, losses, NHTSA, RIA, stocks, market, Cloudflare, PostHog, Loki) goes through `fetchJson` (new `allowInternal`, `acceptStatus`, `FetchJsonError.status/headers`); migration 0121 indexes three FK columns; `react-hooks/set-state-in-effect` and `refs` are now lint errors (three justified disables remain).
- **P3:** all 73 `vi.mock('…')` string paths became `vi.mock(import('…'))` (Node codemod; partial fakes cast `as never`), guarded by a `no-restricted-syntax` rule for test files in `eslint.config.mjs` (the `forwardRef` ban is shared as `forwardRefBan` because the rule replaces per file); `interface` → `type` everywhere (the two web stores plus the 15 in `apps/api` and `scripts`; `@typescript-eslint/consistent-type-definitions` guards it, `.d.ts` files and the two `declare global { interface Window }` files excepted); `react-hooks/purity` is now an error (0 hits); unused lint directives and a duplicate import removed; stale Angular note fixed; three backlog lines in PLAN.md.
- **Verified:** format, lint (0 errors), lint:types, type-check, 4352 unit + 81 api int tests, lint:sh (P2).

## Strapi CMS hardening before the first deploy, 3.8b code part (2026-12-19)

- **Config** (`apps/cms/src/utils/hardening-config.ts`, pure functions, 12 tests in `hardening-config.test.ts` that also load the real `config/*.ts`): `strapi::cors` with an explicit origin list (prod `https://carsua.app`, plus the Vite and Angular dev ports outside production; no credentials; GET / HEAD / OPTIONS), `strapi::poweredBy` dropped, `server.transfer.remote.enabled=false`, explicit `admin.auth.sessions` lifespans (access 15 min, idle session 2 h, max session 12 h, idle refresh 2 d, max refresh 7 d), admin flags nps / promoteEE / docLinks off in production, upload limit 25 MB on `strapi::body` `formidable.maxFileSize` (413 before the tmpfs; checked with a 30 MB multipart) and the upload plugin `sizeLimit`. Every key was read from the installed `@strapi/*` 5.67.0 sources (data-transfer middleware, session-auth, bootstrap, upload config and size-limit warning, cors, security); read back from a booted app in the rebuilt dev container.
- **Infra:** compose `cms` `/tmp` tmpfs `size=64m`; Caddy `cms.carsua.app` comment corrected (Strapi's `strapi::security` turns COOP / CORP / COEP / Origin-Agent-Cluster off) and COOP `same-origin`, CORP `same-site`, `Origin-Agent-Cluster ?1` added, `-X-Powered-By` removed; `caddyfile-headers.test.ts` (site COOP test scoped to the site vhosts, new CMS isolation-header test) and `cms-deploy.test.ts` (tmpfs size).
- **CI / dependency monitoring:** Dependabot `npm` entry for `/apps/cms` (`@strapi/*` group, root cooldown), `-L apps/cms/package-lock.json` in the osv-scanner step, `npm audit` step in the `apps.yml` cms job through `infra/ci/npm-audit-gate.mjs`. A plain `npm audit --audit-level=high` fails on two unfixable transitive Highs (react-router 6.x, zod 3.25 under koa-body / koa-session), so they are accepted in `apps/cms/osv-scanner.toml` with `ignoreUntil = 2027-02-28`; the gate and osv-scanner share that file.
- **Accepted advisories re-checked (2026-12-19), unchanged:** Strapi 5.67.0 is still the latest, so no upgrade; react-router 6 -> 7 is a Strapi major (`@strapi/admin` peers `react-router-dom ^6.30.3`); the zod id stays because `koa-session` 7.0.2 (latest) still ships zod 3 and uses its removed `z.function().args().returns()` API, so a `koa-body` 8 override alone does not clear it and a zod 4 override on `koa-session` would break at load. `osv-scanner.toml` untouched; next trigger is a Strapi release (Dependabot `@strapi/*` group PR), re-check before 2027-02-28.
- **Left for the owner (not done here):** widen Cloudflare Access to the whole `cms.carsua.app` host with public path overrides for `/api/*` and `/_health` **before the merge** (done 2026-12-19 on the `CMS admin` app, Google login; untested until the host is live); the `media.carsua.app` nosniff / CSP transform rule and the host-only cookie check.
- **Verified:** `npm test` (79) and `npm run check:api` in `apps/cms`, `tsc --noEmit`, `caddyfile-headers` + `cms-deploy` tests (66), `pnpm format`, `pnpm lint:sh`, `pnpm cms:up` + probes (CORS echo / deny, preflight, no `X-Powered-By`, 413 on 30 MB). Not run: osv-scanner (not installed locally), GitHub Actions.

## Strapi CMS deployed to production, 3.8 + 3.8b (2026-12-19)

- **Deploy:** `main` run #86 (merge of PR #390) green in 25 min 6 s: `ci`, all builds, `deploy-api`, `deploy-ingest`, `deploy-alpr`, `deploy-web` and `deploy-cms` (1 min 43 s, last in the chain as designed). The first-deploy GHCR "package is private" failure from the runbook did not occur.
- **Probed from outside (curl, read-only):** `cms.carsua.app/_health` 204, `/api/articles` 200, `/api/articles?status=draft` 403, `/admin` and `/content-manager/init` 302 to the Cloudflare Access login (Access now covers the whole host; `/api/*` and `/_health` are the public path overrides), `POST /api/auth/local/register` 404.
- **Not verified yet:** the VPS-side checks, the R2 lock rule on `strapi/`, the first nightly `strapi` dump and restore drill, the edge rate-limit rule, owner step 8 (super admin, `builds` token, test upload). They stay as boxes in PLAN.md "After deploy (Phase 3, owner)".
- **VPS and admin checked by the owner (2026-12-19):** `docker compose ps cms` healthy, `public/uploads` empty, 0 `strapi` connections; the admin opens behind Access with the super admin created, Strapi v5.67.0 on Node v24.24.0, branding live.

## Admin cross-links, Phase 3 step 3.10 (2026-12-19)

- **apps/web `/admin`:** the Angular-admin anchor became a two-item list; the second anchor goes to `CMS_ADMIN_URL` (`https://cms.carsua.app/admin`, new constant in `apps/web/src/lib/api.ts`), same tab, label `admin.cmsLink` in the en / ua / ru dictionaries (inside the existing `admin` pack, no pack or SEO change; the page is admin-only). No new route, so no `new-public-route` checklist.
- **Strapi menu (`apps/cms/src/admin/app.tsx`):** `register(app)` calls `app.addMenuLink` with `to: https://carsua.app/admin`, label "Site admin" (en / uk / ru in `translations`), `permissions: []`. **The absolute `to` does leave the SPA:** `MainNav/NavLink.mjs` (5.67.0) renders an `http(s)` `to` as a plain `<a href>`, and `addMenuLink` registers a route only when a `Component` is given, so the `window.location.assign` fallback was not needed. Checked on the rebuilt local image with a throwaway local admin (DB `strapi`, email `local-dev@example.test`): the link is in the main nav between Content-Type Builder and Marketplace, and a click on it is not `defaultPrevented` by the router while a click on Content Manager is. Icon: an inline SVG (arrow), because `@strapi/icons` is not a declared dependency of `apps/cms`.
- **apps/admin-ng:** sidebar footer link "CMS (Strapi)" next to "Classic admin" (`CMS_ADMIN_URL` in `core/urls.ts`); a spec asserts both links.
- **Checks:** `apps/cms` `npm test` 79 passed + `npm run build`, `apps/web` `tsc` + the i18n and admin Vitest files (82), `apps/admin-ng` `ng test` (19).
- **After deploy:** the first click from `carsua.app/admin` to the CMS asks for the Cloudflare Access login (expected); in the CMS the "Site admin" item opens `https://carsua.app/admin` (the site session cookie is separate).

## CMS publish webhooks (stub), Strapi MCP (dev only) and CMS pentest probes, 3.7 + 3.9 + Phase 8 (2026-12-19)

- **3.7 publish webhooks:** `apps/cms/src/utils/publish-hooks.ts` (pure: config reader + debounced dispatcher over an injected `fetch` / log) wired in `src/index.ts` to `strapi.eventHub` `entry.publish` / `entry.unpublish` (event names and payload `{ model, uid, entry }` read from `@strapi/core` 5.67.0). Off unless `CMS_PUBLISH_HOOKS=true`; targets: Cloudflare Pages deploy hook (`CMS_HOOK_PAGES_URL`, never logged) and a Next revalidate endpoint (`CMS_HOOK_NEXT_URL` + `CMS_HOOK_NEXT_SECRET`, body `{"tags":["cms-article"]}`, Bearer). 5 s debounce, one call per target, a failing target is logged by status / error name only. 17 Vitest tests with a fake `fetch` and fake timers (CMS suite 96). Not run against a real Pages hook or Next endpoint (phases 5 / 6); not wired into the prod compose, `sync-cms-env.sh` or the owner secrets, and `apps/cms/.env.example` was not touched (env files are off limits to the agent: add the four names there by hand).
- **3.9 Strapi MCP, dev only:** `config/server.ts` `mcp: buildMcpConfig(...)`; `CMS_MCP_ENABLED=true` enables it, with `PUBLIC_URL` set (only prod) the boot fails (`NODE_ENV` cannot tell dev from prod: the image sets `production` for the local container too); `infra/docker-compose.yml` passes `CMS_MCP_ENABLED` (default `false`). Read from the installed code: `/mcp` is a `POST` route with `auth: false` that checks an **admin token** (`admin::api-token-admin`, Settings > Admin Tokens, lifespans 7 / 30 / 90 days) itself. Verified on the local container with a throwaway admin and token: no token -> `Authentication required`, token -> `initialize` and `tools/list` (`list_article` ...); the token was revoked and the flag turned off afterwards (`/mcp` is then not served). Recipe incl. `claude mcp add --scope local`: `docs/deploy.md` "Strapi MCP (dev only)". The throwaway local admin `local-dev@example.test` stays in the dev DB `strapi` (own DB, empty content; delete it in Settings > Administration panel > Users if unwanted).
- **Phase 8 CMS probes:** `infra/ci/pentest-cms-probes.mjs` (8 probes, refusal only, localhost only), `pnpm pentest:cms`, hooked into `pnpm pentest` when a CMS answers on :1337 (`assertLocal` is now exported from `pentest-probes.mjs`). Checked: 8/8 pass on the local container; with `CMS_MCP_ENABLED=true` the MCP probe fails (401, "the MCP server answers"). A local `register` answers 400 (Strapi's "disabled" text), production 404 behind Access; both count as refused. Not run in CI (needs the CMS container); `pnpm pentest` itself was not re-run end to end (builds the repo and a throwaway DB).

## Astro landing `apps/landing`, Phase 5 steps 5.0-5.7 + 5.7a (built 2026-12-19, deployed 2026-12-20, verified on prod 2026-12-21; 5.8 (d) done 2026-12-22)

A static Astro 7.5.2 site for Cloudflare Pages: data stories and brand / region pages in uk (`/`), `/ru/`, `/en/`, built from Strapi (published only) and our public API. Settings and owner steps: `docs/deploy.md` "Astro landing on Cloudflare Pages"; conventions: `docs/features-reference.md` "Landing (apps/landing)".

- **Tooling check (`new-technology`):** the Astro docs MCP (`https://mcp.docs.astro.build/mcp`) answers `initialize` with 200 and no auth: added to `.mcp.json` and "Dev MCP servers". No Astro skill exists (`withastro/skills` is an empty repo; `.agents/skills` in `withastro/astro` are maintainer workflows; the npm package ships no `skills/`, no `llms.txt`): recorded under "Deliberately not vendored". The MCP was queried over plain HTTP in this session (the client had not loaded it yet) for the Content Layer, the React integration and `security.csp`.
- **Scaffold by hand** (no `create astro`): exact pins `astro` 7.5.2, `@astrojs/react` 7.1.10, `@astrojs/sitemap` 3.7.8, `@astrojs/check` 0.9.12, `eslint-plugin-astro` 3.2.3; the rest from the catalog. Own `eslint.config.mjs` (root ESLint ignores `apps/landing`), listed in the root Vitest projects, `.astro/` ignored. `.astro` files are not prettier-formatted (no plugin; the `.ts` / `.tsx` / css files are).
- **Loaders** (`src/content.config.ts`, helpers in `src/lib/`): `fetchPublished` always sends `status=published` (the `builds` token can read drafts) and requires `publishedAt`, so a leaked draft fails the build; the token is optional (the public role reads published content). `fetchJson` retries 429 / 5xx / network with back-off and honours `Retry-After`. Brands: the 30 biggest indexable makes, one catalog call each, 1.1 s apart; regions: `region-brands` + `region-facets` merged on the Ukrainian name, slug from `REGION_IDS`, names from `localizeRegion` (nothing re-implemented). Checked live: CMS empty in all four types, 27 regions, 30 brands.
- **Pages:** one `[...lang]` route tree (home, stories, articles, brands, regions, list + detail), `404`; stories / articles list pages and nav links only for locales with content, so an empty CMS gives empty states on the home page and no thin or noindex pages (181 pages built). Rich text: `src/lib/blocks.ts` validates Strapi blocks with Zod and renders escaped HTML (links limited to http(s), mailto, site-relative).
- **Island:** `BrandChart.tsx` (`client:visible`), a bar chart with a "how many" select; checked hydrated and interactive.
- **SEO and security:** canonical, hreflang + `x-default` (alternates only for locales a page exists in, linked by `documentId` for stories), OG / Twitter, JSON-LD, sitemap with alternates, `<meta>` CSP with hashes + `public/_headers`. The CSP found two inline `style` attributes at the first real page load (bar widths, a margin): bars are now an SVG `rect`, the margin a class. Lighthouse on the local build: Accessibility / Best Practices / SEO 100 on mobile and desktop; trace LCP 82 ms, CLS 0.00 (lab, localhost: re-check on the live URL).
- **Publish hook (5.7a):** `deploy-cms.yml` + `sync-cms-env.sh` carry the optional Environment secret `CMS_HOOK_PAGES_URL` into `env/cms.env` together with `CMS_PUBLISH_HOOKS=true`; unset = off. Tests: 46 in `apps/landing` (blocks, Strapi reader, API client, retry, locales, groups, SEO, env) and one more in `apps/api/src/csp/cms-deploy.test.ts`. Shellcheck passes; `sync-cms-env.sh` was not run end-to-end (a local run needs a stand-in for `ssh`, which the permission check refused).
- **Deployed (2026-12-20, 5.6 + 5.7):** Cloudflare Pages project `carsua-landing`, domain `data.carsua.app` (Active, SSL), first build green (pnpm 12 + Node 24 install works on the Pages image), watch paths `apps/landing/*` + `packages/shared/*` + `pnpm-lock.yaml`, preview branch None. Deploy #91 (PR #402) shipped everything, then a `components = cms` run wrote `CMS_HOOK_PAGES_URL` to `cms.env` (`/_health` 204, `/api/articles` 5 published). Publishing the first data story (`toyota-camry-kyivshchyna`, uk) started a Pages build by itself in seconds, and its page answers 200 with SEO title, cover, canonical and hreflang. Gotchas: the dashboard no longer offers Pages in Create application (direct URL in `docs/deploy.md`); a wrong `regionSlug` (`kyivska-oblast` instead of `kyivska`) silently shows the story nowhere.
- **Images + CSP (2026-12-20, from the prod Lighthouse run):** every cover used the 3.4 MB original. `mediaRefSchema` now carries optional `formats` / `mime`; `responsiveImage` (`src/lib/images.ts`, 8 tests, fixture `fixtures/cover-with-formats.json` copied from the live API) gives `src` / `srcset` / `sizes` / width / height, used by `ContentCard` and the story / article pages. Built HTML: story cover `src` = `large` (1000 w) + 4-width `srcset`, home cards the same with `loading="lazy"`, no page references the original file. The CSP allows the Cloudflare Web Analytics beacon (`scriptDirective.resources`); the Bot Fight Mode inline script is an accepted limit (`docs/deploy.md`).
- **Verified on prod (2026-12-21, PR #404 -> `main`, Pages build green in 1m 47s):**
  - **First story:** `regionSlug` set to `kyivska` (`/regions/kyivska/` 200, the story links to it; `/regions/kyivska-oblast/` stays 404); a Rich text and a Stat block added and published, both render, so `populate[blocks]=true` and `storyBlockSchema` match the real Strapi v5 response; the cover has alt text (still a placeholder Unsplash photo).
  - **Images:** story cover `srcset` 234 / 500 / 750 / 1000 w; `small` 49 KB, `medium` 99 KB, `large` 156 KB (the 3.4 MB original is no longer requested); home cards request `small` / `medium`.
  - **Beacon CSP bug:** the exact-path source `https://static.cloudflareinsights.com/beacon.min.js` did not work on prod. The injected tag loads `beacon.min.js/v<hash>`, and a CSP source path without a trailing slash matches only that exact path, so the beacon was still blocked. Fixed with the host source `https://static.cloudflareinsights.com` (`astro.config.ts`); the beacon now answers 200.
  - **Lighthouse (mobile, home and story):** 100 / 100 / 100, Best Practices 92. The remaining console error is the Bot Fight Mode inline script (accepted limit).
- **5.8 (d) done 2026-12-22:** the owner pasted the key names of `/opt/carsua/env/cms.env` (written by `sync-cms-env.sh`): all 14 keys present, including `CMS_PUBLISH_HOOKS` and `CMS_HOOK_PAGES_URL`. Phase 5 is closed.

## Library refresh, CMS overrides, CI offline content, admin Pages link (2026-12-19 to 2026-12-21)

- **Libraries (0287af2c, 2026-12-19):** all workspace libraries bumped in `apps/web`, `apps/api`, `apps/admin-ng`, `apps/cms`, `e2e`, `scripts`, the pnpm catalog and `services/alpr/requirements.txt`; Vector `0.63.0` -> `0.64.0-alpine` (`infra/vector.yaml`, both compose files, `infra/ci/vector-test.sh`, PLAN.md pin line). Exact pins kept. The admin-ng sidebar test reads `CMS_ADMIN_URL` instead of a literal.
- **CMS audit overrides (`apps/cms/package.json`):** `@hono/node-server` 2.1.11, `semver@^7` 7.8.6, `glob@^13` 15.0.9 and `rimraf@^6` 6.1.5 pin patched transitive versions; the two Highs without a fix stay accepted in `apps/cms/osv-scanner.toml` (see the hardening section above). **Update 2026-12-21:** react-router and css-what are overridden too (next bullet), so only the zod id stays accepted.
- **CMS react-router 7 + css-what 8 overrides (2026-12-21, Dependabot alerts #9 #10 #16 #17 #19 #20 #21):** `apps/cms/package.json` has `react-router-dom` `7.18.8` as a direct dependency plus `overrides` `react-router` `7.18.8`, `react-router-dom` `$react-router-dom` and `css-what` `8.1.0`. This reverses the 2026-12-19 call that the fix "needs a Strapi major": `@strapi/admin` still declares the `^6` peer (`npm ls` prints `invalid`, `npm ci` accepts it) but the admin SPA runs on router 7. css-what 8 is ESM-only and css-select 4 `require()`s it (Node >= 22.12 handles that); it is build-time tooling only (html-webpack-plugin > pretty-error > renderkid). Verified: `npm test` 96, `npm run build`, `npm run check:api`, `npm ci`, the Docker image builds and boots (health 204, admin 200, `/api/articles` 200, `?status=draft` 403), and an admin walk in the browser on a throwaway Postgres schema (login, dashboard, content manager list / create / save, unsaved-changes blocker, media library, content-type builder, settings pages, 15 deep links, unknown route). `npm audit` gate: 0 blocking, 1 accepted. `osv-scanner.toml` lost the react-router entry; zod (`GHSA-mrhx-c7xc-m3w5`, `koa-session` needs zod 3) stays until 2027-02-28. Watch: after every `@strapi/*` bump repeat the admin walk, and drop the overrides once Strapi ships on react-router 7.
- **CMS seed script:** `npm run seed:articles` (`apps/cms/scripts/seed-articles.mjs`) boots Strapi in-process and writes a few published car articles (uk + en) through the document service into the local dev CMS. Idempotent (skips an existing uk slug), no covers, refuses to run unless the database is `strapi` on localhost, never touches `apps/cms/.env`.
- **Landing CI without the network (1bcc02ca):** `CONTENT_SOURCE=offline` (`apps/landing/src/env.ts`, default `live`) makes every loader return an empty collection with no request; GitHub CI sets it for `astro check` and the landing build because Cloudflare Bot Fight Mode answers 403 to runner IPs. Cloudflare Pages and local builds stay `live`.
- **ESLint:** `tsconfigRootDir` is pinned per app config (root and `apps/landing`) so the editor can load several app configs at once.
- **Admin Links tab:** a "Cloudflare - Pages project (carsua-landing)" link in `ADMIN_LINKS`.

## Docs sync, release notes and About (2026-12-21)

- **Audit of 2026-12-14..21 (163 commits):** the docs were already written commit by commit; the gaps were the items above (no plan-done entry), the stale `CLAUDE.md` layout (no `apps/cms`, `apps/landing`) and the public mentions of the new landing site.
- **Release notes (`2026-12.ts`):** 2026-12-20 (v2.2061) "Data stories site data.carsua.app" (articles on registry figures, brand pages with a chart, region pages, uk / ru / en, static, cookie-free, responsive covers); 2026-12-21 (v2.2065) the About update. Not listed on purpose: Strapi CMS, GraphQL, the Angular admin, cross-links between the admins, hardening, CI and dependency work (admin / internal only).
- **About page:** `FEATURES` gained `dataStories` (`about.brief.dataStories` + `about.feature.dataStories`, ua / ru / en); `SOURCES` gained Astro and Strapi (plain tiles, no logo cleared); `about.source.cloudflare` now names Pages (hosting of the landing) and R2 (CMS images, backups). Card order unchanged: intro, short list, full list, sources.
- **`CLAUDE.md` trimmed (3.27 -> 2.97 KB):** dropped what lint enforces (`type` over `interface`, `vi.mock(import(...))`), the skill descriptions that the skill list already shows, and wording repeated in `.claude/rules/web-react.md`; layout lists `apps/cms` and `apps/landing`. The larger per-session cost is the skill list: five Vue skills (`vue-*`, `create-adaptable-composable`) are vendored for a Vue app that does not exist yet (Phase 4), see `docs/vendored-skills.md`.
- **Verified:** `pnpm --filter @carplates/shared build`, web Vitest for `src/i18n` + About (33), shared releases tests (2), web `latest-release` (5), Prettier on the changed files.

## Upload size limits, one named range per solution (2026-12-21)

- **`packages/shared/src/uploadLimits.ts`:** `UPLOAD_LIMITS` = `{ minBytes, maxBytes }` for `recognizePhoto` (1 KiB to 4 MiB), `sharePhoto` (1 KiB to 3 MiB) and `funCardPhoto` (1 KiB to 20 MiB), `API_MULTIPART_MAX_BYTES` (the `@fastify/multipart` cap in `main.ts`), `PHOTO_ENCODE_TARGET_BYTES` (browser encoder, ~2.5 MB) and `checkUploadSize`. Replaces the literals in `main.ts`, `shares.ts` (`SHARE_MAX_UPLOAD_BYTES` removed), `image-encode.ts` and `fun-cards/photo.ts`. Floor 1 KiB chosen by the owner (before: only an empty file was refused).
- **API:** `readUpload(req, range)` checks size after the multipart read (413 over, 400 under) for the recognize routes and `/api/shares`; the share service keeps its own empty / max check for direct callers.
- **Web:** `shrinkImage(file, range?)` rejects with the status the server would answer (413 / 400, so the existing `recognize.tooLarge` / `recognize.badImage` and share error texts apply) before the upload; fun cards use `checkUploadSize`.
- **Outer walls:** `apps/api/src/csp/upload-walls.test.ts` reads `infra/Caddyfile` (api cap >= `API_MULTIPART_MAX_BYTES` + 64 KiB; cms cap >= `UPLOAD_SIZE_LIMIT_BYTES` and <= Cloudflare 100 MB) and `services/alpr/settings.py` (`MAX_UPLOAD_BYTES` >= the recognize max). The CMS (own npm project) and ALPR (Python) keep their own constants; the test ties them in. The bare `max_size 5MB` regex test was dropped.
- **Checked: no other uploads.** `apps/admin-ng` and `apps/landing` have none; CMS media was already capped (25 MiB, formidable + plugin).
- **Rules / skills / docs:** `new-endpoint` skill "File uploads", one line each in `api-nest`, `web-react`, `cms-strapi`, `ci-infra`, `alpr-python` rules, `features-reference.md` "Upload size limits" table.
- **Verified:** shared 1145, api 1035, web 1585 Vitest tests, `pnpm type-check`, `pnpm lint` (0 errors).

## Property-based fuzz tests, "immune memory" (2026-12-21)

- **Idea:** V(D)J recombination (lymphocytes splicing random gene segments into antibodies against unseen threats) maps to _testing_, not to production: generate input combinations nobody wrote by hand, and keep every failure as a permanent seed. Production code stays deterministic. Scope chosen by the owner: fuzzing + memory only (a V x D x J pentest payload generator, a real-data tolerance corpus and scraper decoys were left out).
- **Library:** `fast-check` 5.0.1 (`pnpm-workspace.yaml` catalog, exact pin), devDependency of `packages/shared` and `apps/api` only; no runtime code imports it, no VPS / env / CI-workflow change. v5 notes: `import * as fc` (no default export), `fc.assert` returns a promise and must be awaited, `fc.property` takes sync and async predicates. No `@fast-check/vitest`.
- **Files (colocated, added next to the example tests, none replaced):** `shared/src/plate.fuzz.test.ts` (`normalizePlate`, `denormalizePlate`, `repairOcrPlate`, `isUaPlate`: never throws, idempotent, no whitespace or slash, every Latin / Cyrillic / mixed / spaced / invisible-character spelling of a valid plate folds to one key), `vin-read.fuzz.test.ts` (`isVin`, `vinCheckDigitOk`: exactly one check digit fits; `extractVins` on arbitrary OCR lines returns only real VINs, once each, and recovers a clean one), `apps/api/src/spa/meta.fuzz.test.ts` (`renderMetaTags` / `injectMeta`: user text never adds a `<`, `>`, `"` or `'` beyond a harmless reference render, JSON-LD stays in its own script, the block is inserted verbatim even with `$&` patterns), `apps/api/src/csp/csp.fuzz.test.ts` (report schema never throws, accepted reports become bounded violations and `CspService.record` never throws, `sanitizeUri` never forwards a query, hash or token segment).
- **Settings:** `packages/shared/src/fuzz.ts` `readFuzzSettings(process.env)` (api imports `@carplates/shared/fuzz`, a new subpath export): `FUZZ_RUNS` (default 1000; **`0` skips every fuzz suite**, the bypass), `FUZZ_SEED` (default pinned `20261221`, so CI cannot flake). CI needs no change: `*.fuzz.test.ts` matches the existing `src/**/*.test.ts` globs, so `pnpm test` runs them on every PR and deploy.
- **First real finding (fixed):** `normalizePlate` kept invisible format characters (zero-width space / joiner, direction marks, soft hyphen): JS `\s` does not match them, so a plate pasted from a chat or web page got a key no registry row has. `stripped()` in `plate.ts` now also removes `\p{Cf}`; pinned as `examples` in the fuzz test and as a plain case in `plate.test.ts`. Release note added (2026-12-21).
- **Not a bug (kept as a note):** `extractVins` swaps a look-alike letter (U/V, M/N...) when the manufacturer prefix is unknown but one swap gives a known one; the fuzz generator uses known prefixes. An empty `imageType` is falsy and takes the "no imageType" branch in `renderMetaTags`; the generator keeps it non-empty.
- **Proof the tests bite:** dropping the `'` replace in `meta.ts` `esc()` and the `/` + `\p{Cf}` from `stripped()` each failed the matching property with a shrunk counterexample (both reverted). A 50,000-run hunt on a random seed found nothing more.
- **Docs / rules:** `features-reference.md` "Testing", `pentest-lab.md` "After a change", `security-checklist.md` section 6, `commands-reference.md` "Quality / coverage" (the long hunt), `TESTING_PLAN.md` step 7, `vendored-skills.md` ("Deliberately not vendored": fast-check's own skill); rules `shared.md` and `api-nest.md` (one line each).
- **Verified:** shared 1166 and api 1042 Vitest tests (shared `dist/` rebuilt for the new subpath), `tsc` for both, `prettier --check`, `eslint` on the new files.

## Import convention for every JS app (2026-12-21)

- **Decision:** one order everywhere: external packages (incl. `@carplates/*`) -> one blank line -> internal -> styles / position-sensitive side-effect imports. Internal code goes through `@/` (= `src`) in web, admin-ng, api and landing (a future `apps/admin-vue` keeps create-vue's). `apps/cms` (Strapi's server build never rewrites an alias), `packages/*` and `scripts/` (consumed as source by other apps, where `@/` would resolve to the consumer's `src`) stay relative with grouping only. Migration is file by file ("edit a file, fix its import block"), no bulk rewrite: api has ~536 `../` imports in 260 files, landing ~100 in 15.
- **Lint:** `eslint-rules/import-order.mjs` (`no-external-after-internal`) also warns when the external block is not followed by exactly one blank line, with an autofix. Chosen over `import-x/order`, whose dry run gave ~220 false "blank line inside a group" reports (workspace imports misclassified). admin-ng keeps `import-x/order`. `no-restricted-imports` `../*` warns in `apps/api` (root config) and `apps/landing`; web (error) and admin-ng (error) unchanged.
- **api alias:** `paths` `@/*` in `tsconfig.json`; `tsx` and Vitest (`resolve.alias`, both configs) resolve it; `build` = `tsc -p tsconfig.build.json && tsc-alias -p tsconfig.build.json` (`tsc-alias` 1.9.12, exact pin) because `dist/` runs under plain `node`. Files `e2e/` imports (`src/test/e2e-session.ts`, `int-setup.ts`) must not use `@/`. Proof file: `alarm/events.controller.ts`.
- **landing alias:** `paths` in `tsconfig.json` (Astro / Vite read it), Vitest alias, shared rule imported from `../../eslint-rules/import-order.mjs`. Proof file: `lib/content.ts`.
- **Rules / docs:** new `.claude/rules/imports.md` (paths `apps/**`, `packages/**`, `scripts/**`, `e2e/**`); one-line pointers in `web-react`, `api-nest`, `admin-ng-angular`, `cms-strapi`; `docs/stack-expansion-plan.md` Phase 4 step 1 (Vue admin copies admin-ng's import lint). No release notes or About change (not user-visible).
- **Verified:** api type-check + build (`dist/` has no `@/`), api 1035 / web 1585 / landing 72 Vitest tests, landing build (189 pages), `pnpm lint` 0 errors. Not run: the Docker image build (the PLAN.md "After deploy" box covers it).

## One-command local setup, sync and smoke (2026-12-22)

- **Why:** a new machine needed ~8 manual steps and four env sources (README table, `deploy.md`, workflows, `.env.example`). Asked: with one or a few clicks run every instance / image, with dummy data or the full real data (no scraping), then a sync add-on (ingest more, re-scrape if needed, external datasets); list every env file and GitHub secret with scope and defaults; nothing may crash without keys.
- **Commands** (Node/tsx in `scripts/src/`, library in `scripts/src/local/`): `setup:demo` (case 1), `setup:real` (case 2: seed CSVs first so the app is useful in minutes, then `ingest:full`, resumable), `sync:real` (groups `registry`, `feeds`, `external`, opt-in `scrape`; the manifest `sources.ts` reuses `JOBS` commands and limits), `smoke:local`, `dev:all`, `local:down`.
- **Safety rules built in:** `registry-guard.ts` classifies the registry (`empty` / `synthetic` = at most 5000 rows and no `ingested_resources` row / `real`); the demo seed runs only on `empty`, real data loads no seed CSV (`--reload-csv`), `setup:real` truncates only a provable demo table (re-counted inside the same call). Existing `.env*` files are never read or changed; missing ones are created from the examples plus a local-services block. Only Docker core, migrations, the demo seed and the registry ingest are fatal; every other step warns and goes on.
- **Found and fixed on the way:** (1) `createDb` had no pool `error` listener, so a Postgres restart / recreate killed any running API (node-postgres emits `error` for a broken idle client; no listener = uncaught). Now logged, the pool reconnects; proved by dropping the API's backends with `pg_terminate_backend` (8 dropped, next request 200) and by a unit test. (2) `ingest:ratings:csv` never loaded `ingest:wanted-history:csv`, although the README said `ingest:all` fills it. (3) the README env table was behind `env.ts` (DB limits, MCP, RACE_*, plate-recognizer URL / budget); the new docs test lists every key.
- **Docs:** `docs/local-setup.md` (commands, services, env inventory, GitHub scope matrix, behaviour without keys, troubleshooting; the README env reference moved there), `commands-reference.md`, README Quick start, `deploy.md` pointers; skills `deploy-change` and `new-endpoint`; rules `scripts-ingest`, `ci-infra`; CLAUDE.md doc list. Tests: `local-setup-doc.test.ts` (workflow secrets / vars, API and landing env keys, VITE_*, sync sources all appear in the page), `sources.test.ts` (every root `ingest:*` script is in the manifest or `NOT_SYNCED`), plus unit tests for flags, steps, env files, preflight, registry guard, plan selection and the smoke helpers.
- **Verified:** keyless API smoke 133 / 133 (0 failed); landing dev server against the local CMS + API served 200 with empty collections; `setup:demo --no-live --no-ai` on the real-data machine changed no rows. Not run: a fresh-machine setup, `pnpm dev:all` as a whole, a real `setup:real` / `sync:real` execution (hours).

## Vue content admin `apps/admin-vue`, Phase 4 steps 4.1-4.8 (2026-12-22)

- **What:** an admin-only static SPA at `/admin-vue/` (Vue 3.5.48, Vue Router 5.7.6, Pinia 4.1.1, TanStack Vue Query 5.108.9, `vue-tsc`, Vite from the catalog; exact pins), written by hand (no `create vue`, a remote install script), served by Caddy like `admin-ng`. Plan: `docs/stack-expansion-plan.md` Phase 4; conventions and decisions: `.claude/rules/admin-vue.md`; deploy: `docs/deploy.md` "Vue admin"; feature summary: `docs/features-reference.md` "Vue content admin".
- **Steps:** 4.1 scaffold (`@/` alias, own ESLint with `import-x/order`, dev proxies `/api` and `/cms`) · 4.2 auth shell (`GET /api/auth/me`, Pinia store, 4 app states, no router guard) · 4.3 Vue Query + typed Strapi client + the admin-only drafts route · 4.4 drafts and publish queue · 4.5 content gaps with GraphQL codegen (`TypedDocumentNode`, committed `generated.ts`) · 4.6 quick-create a data story draft · 4.7 router, layout, sign-in and urls tests (116 -> 130), codegen drift check in CI · 4.8 deploy wiring (`deploy-web.yml` artifact `admin-vue-dist`, `deploy-admin-vue.sh`, Caddy `handle_path /admin-vue/*` with the history-router fallback, compose bind mount) and cross-links (React `/admin` card, Strapi menu, Angular sidebar).
- **Decision: the browser never talks to Strapi.** Drafts are served only to a content API token, the CMS CORS allows only `https://carsua.app` and the whole host is behind Cloudflare Access. The api holds the tokens: `GET /api/admin/cms/:type` (`AdminGuard`, read-only `CMS_DRAFTS_TOKEN`, `no-store`) and the single write `POST /api/admin/cms/data-stories` (`CMS_STORY_CREATE_TOKEN`, a Custom token with only `create` on Data stories). The Strapi admin API behind Access was rejected (no CORS or cookie path, a proxy would bypass Access, an admin JWT in the browser).
- **CMS side of the write (`300e92af`, `eaee4b68`):** only `create` is exposed on `data-story`, guarded by the new `global::draft-create-only` policy: a Strapi 5 create without `status` publishes, so the policy refuses anything but an explicit `status=draft`. `apps/cms/scripts/api-check.mjs` creates a throwaway create-only token, checks draft creation, publish refusal and least privilege, then revokes it. Deploy the CMS before creating the production token.
- **Verified on prod (2026-12-22):** both tokens created and set as Environment `production` secrets; `/admin-vue/content-gaps` lists makes (107 of 110 without a story); "Create draft for Škoda" made an unpublished `uk` draft in Strapi (the make left the list, 107 -> 106); anonymous `GET /api/admin/cms/articles` and `POST /api/admin/cms/data-stories` answer 401.
- **Still open (PLAN.md Phase 4, "After deploy" boxes):** the second create for the same make answers the slug 422 text; the token shows only `create` in Strapi; the 4.7 CI check on the next PR; the 4.8 checks (`/opt/carsua/admin-vue/current` owned by `deploy`, a non-admin gets 403, deep-link reload, console without CSP violations, the 4 cards on `/admin`, the Strapi and Angular menu links). The Phase 4 line is ticked after them.
- **Not user-facing:** no release note; the About page lists Vue (with Pinia, Vue Router, TanStack Query) as a source.

## Dependency override, About sources and docs sync (2026-12-21 to 2026-12-22)

- **`parse5` 7 -> 8.1.1 override (`1cb03a2c`, 2026-12-21):** the osv-scanner gate flagged parse5 7 (cheerio 1.2.0 in `scripts`, build-time, pins 7.3.0; GHSA-wp8c-jm64-5g84); overridden to `^8.1.1` in `pnpm-workspace.yaml`. `cron-parser` and the koa alerts are deliberately **not** overridden (reasons recorded in PLAN.md, `2e8c214c`).
- **About page (2026-12-22):** `SOURCES` gained `vue` (Vue, Pinia, Vue Router, TanStack Query: the internal content admin) and `fastCheck` (property-based tests), plain tiles, `about.source.vue|fastCheck` in ua / ru / en. `FEATURES` (the short list between the intro and the sources) already covers every user-facing feature (72 keys incl. `dataStories`); nothing user-visible was added since, so no new key.
- **Release notes:** `2026-12.ts` day 2026-12-22 (v2.2088, `improved`): the About sources. Not listed on purpose: the Vue admin, local setup scripts, fuzz tests, import convention, dependency work (internal).
- **`CLAUDE.md` trimmed again (3.1 -> 2.9 KB):** the Layout app list is one brace group, the doc list drops the `setup:*` command names (they live in `local-setup.md`), the skill paragraph is one sentence. The five Vue skills are now used (Phase 4 exists), so the "vendored for an app that does not exist" note no longer applies; the biggest per-session cost is still the skill list, not this file.

## Console curation queue, Phase 6 step 5 (2026-12-22)

- **Decisions (owner):** review kept in a **separate table** (`registry.wiki_image_candidate_review`, migration 0122), because `scripts/src/wiki-candidates.ts` replaces a model's candidate rows on every rescan and a `review` column would reset to pending; **pending stays shown, reject hides**; the queue lists only `status = ok` candidates without a review row; **GraphQL** for the read and the write; the 6.3 acting-email follow-up included.
- **API:** `readActingEmail` (`common/acting-email.ts`, `x-acting-email` only when the service token matched, Zod email) into `GraphqlContext.actingEmail`; `auditLabel(ctx)` = session email, else acting email, else `service-token` (also used by `refreshDerived`). `wikiCandidateQueue` and `reviewWikiCandidate` (admin scope, `NOT_FOUND`, audit log line). `findWikiCandidates` skips rejected photos. Int tests prove: no token or a wrong token = `FORBIDDEN` (also with an acting-email header), a decision survives a rescan, an unknown or `skip` key stores nothing.
- **Console:** `/curation` (session first, then the `use cache` queue tagged `curation`), Server Action `reviewCandidate` (session, fresh `/api/admin/check`, Zod, `gqlMutate` with `actingEmail`, `updateTag`), `runMutation`, `ReviewForm` (`useActionState`), `ConsoleHeader` with page links. No new dependency.
- **Checked locally:** see PLAN.md 6.5. Not checked: the action end to end with a real Google session.

## Multiplayer race: phantom damage and manual-only driving (2026-12-22)

- **Bug:** `touchOpponent` (`engine.ts`) had no upper bound for the rear-end case, so a faster car behind the opponent in the same lane (anywhere within the draw distance, ~167 m) took a bump every 0.7 s without touching it; 20 bumps = wreck = `forfeit` = a lost race. The old `ramFromBehind` test passed only because of it.
- **Fix:** `REAR_Z` window + a swept gap check, `HIT_CLOSE_Z` 1500 -> `REAR_Z * 3`; damage between cars is kept (decided by the owner), only real contact counts. A race (and bot practice) ignores auto drive (`autoDrive()`), the stage hides the C key / auto button there.
- **Tests:** `engine.match.test.ts` (trailing 3000 units behind for 12 s = 0 bumps / hits / forfeit, no bump until the car arrives, a reported hit 800 units away ignored, auto config off in a match and back after). They fail when `REAR_Z` is made unbounded.
- **Not checked:** two real browsers / the e2e (see PLAN.md "After deploy").

## Console moved from Vercel to the VPS, Phase 6.9 (2026-12-25 to 2026-12-26)

- **Why:** Cloudflare Bot Fight Mode challenged the console's server calls from Vercel, and the Free plan cannot skip it per host.
- **Done:** standalone Docker image, internal Caddy listener `:8081`, `console.carsua.app` vhost, `deploy-console.yml`; DNS is a proxied `A` record and Vercel's Git link is off. Cross-links between `/admin` and the console, the site's icons and per-page titles.
- **Checked:** anonymous requests on prod, and the owner's admin sign-in with the curation queue. **Not checked:** see PLAN.md 6.8.

## Cross-links between /admin and the WordPress demo (2026-12-28)

- **Done:** a WordPress card on `carsua.app/admin` and a "Site admin ↗" item in the demo's admin bar (`infra/wp-mu-plugins/`, not part of the partner plugin), copied and planned by the deploy.
- **Checked:** web and CSP tests, type checks, shellcheck, `php -l` in the WordPress image. **Not checked:** the admin bar item on a running site (see PLAN.md 7.4 "After deploy").

## Chat reply time and chat mode deploy tests (2026-12-28)

- Each finished chat answer shows how long it took (browser-side, kept with the saved chat).
- Tests for `AI_CHAT_MODE` on the VPS: `scripts/src/deploy-llm.test.ts` runs the local model step of `deploy-api.sh` in bash with stubbed docker / curl and checks that workflow, env sync, compose and speed-check script agree; `chat.module.test.ts`, `chat-fixed-reply.test.ts` and more routing cases.

## Logos on the /admin app cards (2026-12-28)

- The six cards on `carsua.app/admin` show the Angular, Vue, Next.js, Strapi, Astro and WordPress marks (`apps/web/public/icons/apps/`, taken from each project's own site or repo) instead of emojis.

## Chat refusals written as a sentence (2026-12-28)

- Production, `local_first`: the local model answered "Немає інформації про відкликання авто у наданих документах." instead of `NO_ANSWER`, so Gemini was not asked.
- `isNoAnswer` (`packages/ai`) now also matches refusals in the first sentence (opens with "no information", or speaks of the documents); the first sentence, up to 200 characters, is held back until it is checked. Local answers therefore appear one sentence later.
- Help corpus `data-sources` (ua, en) got a short "what a vehicle recall is" section; needs `ai-index`.

## Race car picker without identical tiles (2026-12-23)

- Tiles with the same body and paint (taxi, police) are hidden; the Ford Transit is red so it differs from the other white van.

## WordPress plugin and demo site, Phase 7 steps 7.0-7.4a (2026-12-23 to 2026-12-28)

- **Plugin `apps/wp-carsua`:** `carsua/check` block + `[carsua_check]` shortcode, `carsua/region-stats` block (server-side `/api/stats/region-brands`, cached), settings page, uk / ru / en; PHPUnit, WPCS, PHPStan, Playground e2e and a `carsua.zip` artifact in CI.
- **Demo `wp.carsua.app`:** WordPress + MariaDB containers, Caddy vhost, `deploy-wp.yml`; `wp-admin` behind Cloudflare Access; favicon and link preview from a demo-only must-use plugin; `pnpm local:wp` runs it locally.
- **Fix:** `deploy-wp.yml` passes an argument to `bash -s`, which the VPS CI key gate requires.
- **Checked 2026-12-28:** the site answers 200, `/wp-admin/` redirects. The other "After deploy" boxes of PLAN.md 7.4 are still open.

## Local chat model, sessions 1-6 (2026-12-28)

- Plan and results: `docs/local-llm-plan.md`. Gemma 4 E2B (QAT) on llama.cpp as the `llm` compose service; `AI_CHAT_MODE` routes between it and Gemini.
- Tool calling failed the local test (12/20, pass 18), so live data stays on Gemini.
- The chat shows a Local / Cloud chip, a second assistant on handover and the reply time; `app.chat_traces` records provider, model and fallback reason (migration 0123).

## Admin page width, dependency and CI fixes (2026-12-27 to 2026-12-28)

- `/admin` no longer scrolls sideways on phones. Vulnerable transitive deps overridden (`apps/cms`, `apps/wp-carsua`), Strapi 5.68.0 (security release), image scan passes for api, ingest and cms.

## Docs sync, release notes and About (2026-12-28)

- **About:** new feature `wordpress` (brief + detail), sources `gemma`, `llamaCpp`, `nextjs`, `wordpress` (plain tiles); the assistant and Gemini texts mention the local model. ua / ru / en.
- **Release notes:** 2026-12-28 (v2.2153): local chat model and colleague handover, WordPress plugin, About.
- **`CLAUDE.md`:** TypeScript-only conventions moved to `.claude/rules/ts-code.md` (loads with `apps/`, `packages/`, `scripts/`, `e2e/`).

## Partner API keys, stack expansion 11.8 (2026-12-29)

- Migration `0124`: `app.partner_api_keys` and `app.api_key_usage` (both cascade with the account).
- `GET / POST / DELETE /api/partners/keys` for a signed-in user; the key is shown once, only its hash is stored; 5 active keys per user, 10 000 requests a day default (not enforced until 11.9).
- Unit and Postgres integration tests. No web UI and no release entry: the portal is 11.10-11.13.

## Partner key tier, stack expansion 11.9a (2026-12-29)

An `x-api-key` now raises the limits on the public API and MCP (30 / s, 300 / min, 3 000 / h per key and route) within the key's daily quota
(10 000, UTC day, Redis counter); unknown, revoked and deletion-scheduled owners' keys get 401. The key is masked in logs, dropped from
Caddy's logs and Sentry, and the public OpenAPI document declares it. Conventions: `docs/features-reference.md` "Partner key tier";
choices: `docs/stack-expansion-plan.md` 11.9a. Usage flush and `GET /api/partners/usage` are 11.9b. No release entry: users reach keys at 11.13.

## Partner portal usage page, stack expansion 11.12 (2026-12-29)

`/partners/usage`: per-key totals and a day-by-day table of the last 30 UTC days (streamed), and an SVG bar chart as an interactive-server
island. Choices and handoff: `docs/stack-expansion-plan.md` 11.12. No release entry: users reach the portal at 11.13.

## Partner portal on prod, stack expansion 11.13 (2026-12-29)

Compose service `partners`, Caddy `/partners*` with its own CSP, the `:8081` listener passing the visitor's IP for the portal's two
routes, `deploy-partners.yml` (last in the order), image in the weekly scan and release check, `/admin` card, portal link in the public
API doc, privacy texts (key data, `carsua_lang`, `carsua_af`), release entry and About. Choices and handoff:
`docs/stack-expansion-plan.md` 11.13.

## Chat notice and model "?" after a handover (2026-12-29)

`GET /api/chat/status` adds `localModel`, so mixed modes show a notice naming our model and Gemini (it showed Gemini only). The first assistant's chip keeps its "?" after a handover, worded as "which model was asked".

## Container statuses in admin, email alerts, `/readyz` (2026-12-31)

Host cron `infra/vps/container-status.sh` writes `status/containers.json` (no Docker socket in any container); the classic admin's Server tab
lists every container and the healthchecks.io check `containers` mails after 3 bad runs or when the pings stop. `GET /readyz` answers 503 with
Postgres down, `/healthz` is unchanged. Details: `docs/features-reference.md` "Container statuses", `docs/deploy.md`. `/partners/usage` stays a
page-load snapshot (owner decision). No auto-restart of unhealthy containers. No release entry: admin-only.

## Container details, catalog and request path (2026-12-31)

The containers block moved to the end of the admin Server tab. Rows open with a description, stack, connections, first-added date and live `docker inspect` / `stats` facts;
images without a container are listed too (local only, on demand); group and date views; a request-path list from the browser through Cloudflare (mTLS) and Caddy. The app cards of `/admin` open a description with the images each app depends on; a chip opens that container on the Server tab. No release entry: admin-only.

## Microphone in search (voice plan session 8, 2026-12-31)

The search field has a microphone button (hidden unless the speech service is enabled), `Permissions-Policy` allows the microphone on the main
site, `/privacy` and About describe it (ua/ru/en), e2e `voice.spec.ts`. Details: `docs/features-reference.md` "Voice input".

## Microphone in the chat (voice plan session 9, 2026-12-31)

The assistant drawer has a microphone beside Send; dictated speech is added to the draft and sent after the usual personal-data check.
A plate heard in the speech is added in brackets, so the question is kept and the lookup tool gets the plate. Release item and About
updated (ua/ru/en). Details: `docs/features-reference.md` "Voice input".

## Listen button for chat replies (voice plan session 10, 2026-12-31)

Listen / Stop under each finished assistant reply, read by the browser's voices; the brand pronunciation button uses the same hook.
Release item and About updated (ua/ru/en). Details: `docs/features-reference.md` "Voice input".

## Plate guesses for dictated searches (2026-12-31)

A query that finds nothing now offers the plate it may stand for ("Так, ААА 1234 ВВ." -> АА1234ВВ, "AA 1111C." -> АА1111СС), and dictated
search text loses its closing period. Details: `docs/features-reference.md` "Voice input".

## Microphone loading ring (2026-12-31)

A ring spins over the microphone button while the recorder loads, permission is asked or speech is recognised. Drawn over the button: no layout shift.

## Fun cards: face picker and auto colour (2026-12-31)

The browser `FaceDetector` is missing almost everywhere, so "Auto crop" mostly cut the centre. The YuNet model that
`services/alpr` uses for the share blur now also runs in the browser (`onnxruntime-web`, as the plate detector does):
no API, ALPR, dependency or env change, and the photo still never leaves the device. Colour is maths on the cropped
pixels, not a model: little to gain on a 360x480 photo, and the result stays on visible sliders.

Checked: web tests, type-check, build; in Chrome on the dev and preview servers (group, off-centre and no-face photos,
picking a face, auto colour, reset, reload). Not checked: the production CSP (Caddy) and a real phone.

## AI and models page (`/ai`, 2026-12-31)

One public page lists every AI / neural model and AI service with the features that use it, readable both ways. Data:
`apps/web/src/routes/ai/models.ts`. Kept current by `.claude/rules/ai-models.md` and by `models.test.ts`, which scans the
pinned model files (it found SegFormer, missed in the first hand-made list). About, sidebar, sitemap, SEO text, release entry.

## Fun cards: photo background (2026-12-31)

- The licence photo background can be replaced with white, grey or light blue. MODNet int8 (6.6 MB, self-hosted) in a worker; the photo stays on the device, no API / VPS / CSP change.
- Model check on the nine bundled avatars: clean on people (hair, glasses) and the dog; fails on the cartoon and the monster. About 160 ms per run in native ONNX Runtime.
- Browser (built app, dev machine): first run about 1.5 s with a local model load; later run about 0.9 s including the 300 ms wait with 4x CPU slowdown set (the worker may not be throttled). Choice survives a reload; grayscale works.
- Not checked: a real phone, a group photo, offline without a cached model (unit-tested only).

## Docs sync, release notes and About (2026-12-31)

Covers everything since the previous sync (`2e2e7b56`, 2026-12-28): partner keys and portal, voice input and Listen,
container monitoring, the `/ai` page and the fun card photo tools. Per-feature write-ups were already in place.

- About: sources TinyASR, Silero VAD, SegFormer B0, Healthchecks.io, UptimeRobot; feature "MCP server"; the "At a glance"
  lines for voice and fun cards say what they do now.
- Releases (2026-12-31): partner avatar, containers on `/admin`, the About update.
- README: partner portal, `/ai`, fun cards, container monitoring, `services/asr` and `services/dotnet`.
- `CLAUDE.md`: layout lists all three services; the file-naming convention moved to the `new-technology` skill.

## Chat: topic page links (2026-12-31)

A question about crash test statistics got "no information" with links to unrelated help pages. `chat/chat-topics.ts` now maps
such subjects to the site's own pages (no corpus change, no re-index). Unit-tested; not tried against a real model.

## Admin dashboards: what each service is for (2026-12-31)

- Dashboards tab rows expand: where and why the app uses the service (ua/ru/en, served by `GET /api/admin/links`) and the related images, which open in the Server tab.
- Server tab container details list the external services related to the container.

## Compare: mirrored two-car layout (2026-12-31)

The range tracks (min-max segments on a shared axis, plus "zoom" rows) did not read as a comparison. Every `/compare` block now
reads car A left, measure in the middle, car B right: full table, parking and garages, safety and CO2, fleet shares, ranges,
highlights, curve and radar value tables, size list. Ranges are a median, a "from - to" line and a bar from the middle;
`buildDumbbells` became `buildRanges` without the axis and zoom logic.

## Fun cards: photo preview on phones (2026-12-31)

- Choosing a background on a phone showed no result: the card preview is far above the buttons. `fun-cards/PhotoThumb.tsx` copies the processed photo next to them (`lg:hidden`; the desktop preview is sticky). Key `funCards.photo.background.preview` (ua/ru/en). A spinner on the chosen button and over the thumbnail marks the matte being computed.

## Ukrainian plural forms and compare labels on phones (2027-01-01)

Found while checking /compare at 390px in Ukrainian. The app language code `ua` is not a locale, so i18next's
`Intl.PluralRules('ua')` used the browser's default one; `i18n/index.ts` now maps the code (`plurals.test.ts`). Long labels
overflowed the middle column of the compare table. `CustomsRoute.test.tsx` now pins the date: excise depends on the car's age,
so the test failed from 1 January.

Follow-up the same day: the alarm map's update time, news export dates, the operation filter counts and the admin user dates
passed the raw `ua` code to `Intl`; they now use `toIntlLocale` (`export-news.test.ts`).

## Koleya 67 in "Play elsewhere" (2027-01-01) ✅

https://koleya67.space-home.website/ added as a new-tab tile on `/play`: its CSP has `frame-ancestors 'none'`, so it cannot be embedded.

## Blank page after a deploy (2027-01-01)

`lib/export-verify.ts` became its own `export-verify-*` chunk, which the precache skips (`assets/export-*.js`) although the app entry imports it (through `WantedCheck`). Once a deploy removed the old file, a browser still on the old service worker got `index.html` for it: a blank page with no "Update" button. Found on the NHTSA prod check. Renamed to `lib/verify-sections.ts`; the build now fails (`noEagerExportChunks` in `apps/web/vite.config.ts`) if the entry statically imports an `export-*` chunk. A browser already stuck recovers once all tabs of the site are closed.

## Bus families БАЗ / Еталон: wiki photos, article text, family names (2027-01-01)

Plan and per-step notes: [bus-families-plan.md](bus-families-plan.md). Started from `АІ4852ОО` (БАЗ А079.14), a card with no photo or text.

- Wiki aliases for БАЗ, Богдан, Ataman, Рута 25 and МАЗ-4370; photos re-scraped for those brands and seeded on prod. ЕТАЛОН has no article, so no alias.
- Family-name chip from a curated table (features-reference "Bus family names").
- Found in the browser check: the article intro never appeared, because the text lookup used the alias only for BMW. Fixed for every aliased brand.
- Ingest fixes on the way: a model repeated in the brand or a cut-down engine size counted as an alias, the response cache ignored the query, and a photo of a maker's data plate could win.
- The family name is also in the plate and VIN link-preview description (D4); the hide-a-repeated-brand rule is shared with the chip (`shownModelNickname`).
- After the prod check: external-link markup is stripped from Wikipedia engine lines (6 seed strings repaired), and a wiki heading followed by a single newline is formatted.
- C3 (specs): added generation rows for Рута 25, МАЗ-4370, Ataman A093 and Богдан A093 (uk pins; the parser now reads the uk year fields and open ends), МАЗ-4370 specs, and a Богдан `093…` matcher rule. New manual VPS jobs `generations-seed` / `wikispecs-seed`: the two seed CSVs had no VPS loader. Extra photos are left to the nightly `wiki-candidates` job.

## "What's next" refresh (2027-01-01)

- `/features` list: removed the two built items (AI chat, model photos) and reworded five partly built ones to what is left; 12 rows.
- Ordered plan for the rest: `docs/whats-next-plan.md`.

## Seller's mileage check (2027-01-01)

- `FiMileage.tsx`: a "seller says N km" field under the median (result card and catalog model pages) says below, within or above the middle half (p25-p75) of Finnish inspection readings; hidden without p25 / p75.
- Pure helpers `parseKm` / `kmVerdict` in `FiMileage.helpers.ts`, tested. No API change; the number stays in component state. `mileage_check` left the `/features` list.

## Home page counters (2027-01-01)

- `components/HomeCounters.tsx`: one lazy line on the home page (registry records, number of sources, month the data runs up to), linking to `/data-status`. From `GET /api/data-status`; no API change. Tested.
- The slot has a fixed minimum height, so nothing moves while loading or after a failed request (it stays empty). `trust_counters` left the `/features` list.

## Recalls in the car's timeline (2027-01-01)

- `RegistrationTimeline` (plate history and the VIN page's registry history) now places dated recall campaigns of RDW, NHTSA and Transport Canada among the operations, worded "recall for this model". Up to 3 campaigns are separate steps; more are grouped into one expandable step per calendar year.
- Pure helpers `timelineRecalls` / `groupRecalls` / `mergeMarkers` in `RegistrationTimeline.helpers.ts`, tested. Undated campaigns are left out. No API change. `car_timeline` left the `/features` list.

## City / highway consumption chip (2027-01-01)

Header chip from the EPA `city08` / `highway08` columns, previously dropped (migration 0126, `selectFuelCityHighway`, `FuelSplitChip`). EEA and the RDW open data publish only the combined figure, so there is no split for cars without a close US twin. Strict matching (fuel, powertrain, engine size) gives 3.48M of 13.37M passenger cars (26.1 %).

## Docs sync, release notes and About (2027-01-01)

Covers everything since the previous sync (`5c9d7b43`, 2026-12-31). Per-feature write-ups were already in place.

- About: features "home counters", "recalls in the history", "city / highway consumption", "mileage check", "bus family names" (brief + detail); the compare text matches the mirrored layout; NHTSA, EPA and Traficom source texts updated. No new data source since the last sync (Koleya 67 was added with its feature).
- Releases (2027-01-01, v2.2262): bus and truck photos, the About update; MAZ-4370 specs is now `data` and the bus link preview `improved`, so they are not mailed as new features.
- README: history checks, NHTSA bulk files, bus families, Atom feed.
- `CLAUDE.md`: two pointers that load on their own were removed.

## AI model pins and update check (2027-01-02)

Nothing watched model weights, the vendored tinyasr or llama.cpp.

- `pnpm ai:check` compares every pin with upstream and prints what changed with the new revision and sha256. Pins are read from the
  files that hold them. A failed or rate-limited lookup is "unknown". `ai-models.yml` runs it on Mondays and keeps one issue.
- e5, OPUS-MT (3 pairs), Depth Anything, NLLB and SegFormer are pinned to a revision. Each repo's last change was before this
  project first used it (e5: 2025-07-22), so the pin is what was already served.
- Checked: e5 vectors from the old unpinned load and from the pinned one are byte-identical, also offline, so stored search
  embeddings stay valid (the production cache itself was not read).
- `pipeline({ revision })` in transformers.js 4.3.2 still discovers files on `main`: models are now assembled from their parts.
- Browser: files and flags saved before the pin are adopted, so nobody downloads twice. Checked in Chrome for OPUS (no request to
  Hugging Face after adoption); depth loads from its pinned URLs.
- `/ai`: TinyASR and Silero VAD said "ONNX Runtime"; both run in tinyasr's own Rust code.

## Follow the feed from the site (2027-01-02)

The Atom feed had no visible link. Added the `FeedFollow` block on `/releases` and links to it from the footer, the bell panel and `/features`.

## Weekly fuzz, architecture check, mutation testing (2027-01-02)

Full plan and per-step notes: `docs/testing-extras-plan.md`.

- `security.yml` job `fuzz`: 50000 cases, random seed, weekly and manual.
- `dependency-cruiser` 18.9.1: `pnpm lint:arch` in the required `check` job. The code was already clean (0 cycles), so no source change.
- Stryker 10.3.0 in `packages/shared`: `pnpm test:mutation`, local only. New tests took `plate.ts` to 97% and `vin-read.ts` from 61% to 84%. No bug found.
- No OPA, no mandatory admin approval (solo admin), no mutation score gate in CI.
