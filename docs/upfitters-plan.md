# Upfitter base models (СКС, АП) - session plan

Design approved 2026-12-17, self-contained below. Summary: `СКС HI30-ПС` (plate KA8072HH, VIN `Y69SKS…`) is a Hyundai i30 converted by ТОВ «Спец-Ком-Сервіс».
A hand-curated table (`packages/shared/src/upfitters.ts`) maps `brand + model-code prefix` to the base make/model; the catalog gets a
`/cars/sks/<code>` make, cards and pages say "на базі Hyundai i30" and feed model-level sections with the base car.

Facts (local real DB, 2026-12-17): 16,358 `СКС` cars (12,043 passenger, 818 raw pairs), `Y69SKS` WMI; `АП` (`Y69APC`) ~800 passenger cars.
No official code list exists (SKS site has categories only; no public type-approval register), so every row is evidenced by code + cc/weights + press.

Each step is one session (aim < 150k tokens). Start a session with: "continue docs/upfitters-plan.md step N". Tick a step when done.

- [x] **1. Shared table + tests** - `upfitters.ts` (`UPFITTERS`, `UPFITTER_MODELS`, `upfitterBase`, `specIdentity`), `upfitters.test.ts`, export in
      `index.ts`, `pnpm --filter @carplates/shared test` + `build`. Only rows verified by cc/weights/VIN/press (drop unsure codes).
- [x] **2. Catalog taxonomy + report** - `catalogKey.ts` (`'upfitter'` how), `catalog-taxonomy.ts` (make/model names), `scripts/src/upfitter-report.ts`
      (`pnpm report:upfitters`, add to `docs/commands-reference.md`), tests. Run the report: mapped >= 85% of СКС passenger cars; extend the table.
      Done: 86.2% of СКС passenger cars mapped (TR4 RAV4, TPR Prado, TLC78, PG301, RLN Logan, RSD Sandero added by cc / kW evidence). `catalogSlugs` only returns
      an upfitter hit for all-Latin codes (the АП code `РДСАП` stays unpaged: no Latin slug).
- [x] **3. API + SPA** - `catalog.ts` contract `base` (`.nullable().optional()`), `catalog.service.ts`, `catalog-text.ts` / `spa.controller.ts` seo block +
      JSON-LD sentence, `spa-text.ts` plate description. Tests. Read `new-endpoint` skill only if a route changes (none planned).
- [x] **4. Web cards** - `specIdentity` in `ResultCard.tsx` / `VinResult.tsx` model-level sections, `UpfitterBaseChip.tsx`, i18n ua/ru/en (no em dash), tests.
- [x] **5. Catalog page, docs, deploy notes** - `CatalogModelRoute` / `ModelSections` base line, logo fallback for `sks`, `docs/features-reference.md` section,
      release entry + app version (`docs-after-feature`), PLAN.md "After deploy" boxes (`deploy-change`: ingest image, `run-ingest.sh catalog`, purge `/cars` + `/api/catalog/`).
      Local `pnpm db:refresh-catalog` (15-25 min) and browser check of `/KA8072HH`, `/cars/sks/rds`.
      Code and docs done; the local refresh + browser check is NOT yet run (see PLAN.md "Upfitter base models" box).

## Design (read before any step)

- **Decisions:** the catalog gets its own `sks` make (`/cars/sks/<code>`, pages follow the normal thresholds, `CATALOG_KEEP_MIN_CARS` = 50, so about 15-20 codes) with a
  "на базі <Base>" line linking the base model page; one generic table for any upfitter, filled for СКС and АП. `HI30` (24 cars) gets no page, only the card chip.
- **Table (step 1, done):** `packages/shared/src/upfitters.ts`. `upfitterBase(brand, model)` returns `{ upfitter, code, base: { brand, model }, evidence }`; `specIdentity(brand, model)`
  returns the base or the raw pair. Base spelling is registry style (`HYUNDAI` + `I30`). To add a code: a `row(...)` in `UPFITTER_MODELS` plus a test line; unproven codes stay unmapped.
  Deliberately unmapped: KIS, HDT, HDE, RMN, SK, FD*, FTF*, VWGL3, IVAT720, М4371, САП-*.
- **Rule of use:** every **model-level** consumer (specs, VdbChips, generations, ratings, recalls, MOT faults, wiki, photos, videos, reviews, 3D/360/tuning, size, value, news, stock,
  new cars) takes `specIdentity(...)`; **registry-keyed** things (BrandLogo, TopStatBadges, TheftChip, OwnershipLine, CatalogModelLink) keep the raw pair.
- **Step 2:** `catalogSlugs` (`packages/shared/src/catalogKey.ts`): add `'upfitter'` to `CATALOG_HOWS`; before `modelFamily`, an `upfitterBase` hit returns
  `{ make: upfitter.id, model: modelKey(code), how: 'upfitter' }` (`RDS-02РП` / `RDS_ПС` become `sks/rds`); an unmapped СКС code stays null. `scripts/src/catalog-taxonomy.ts`:
  make name from `UPFITTERS` (`СКС`), model name = the code; the known-model fold must not touch `sks` codes. Report script follows `scripts/src/model-families.ts`: per upfitter, codes by
  car count, mapped vs unmapped, coverage % (target >= 85% of СКС passenger cars; extend the table from the top unmapped codes). Local real DB: container `carplates-v2-postgres-1`,
  user and db `carplates` (24.7M rows; read-only queries only, never `db:seed`).
- **Step 3 (done):** `catalog.ts` contract (not `schemas.ts`): `base: { make, model, name } | null` as `.nullable().optional()`; `CatalogService` computes it from `upfitterBase(topBrand, topModel)` +
  `catalogSlugs(base)`. SPA: `catalogSeoBlock` gets the same "на базі" line with a plain link (facts identical to the page); `catalogCarJsonLd` keeps brand = СКС and adds the sentence to its
  description only; `spa-text.ts` plate description appends "на базі <Base>" when mapped. No new route, so no `new-endpoint` / `new-public-route` skill.
- **Step 4:** `const spec = specIdentity(c.brand, c.model)` once in `ResultCard.tsx` (and `VinResult.tsx`); `UpfitterBaseChip.tsx` next to the make/model line ("на базі Hyundai i30", link via
  `useCatalogPath(base)`, plain text when no page; tooltip names ТОВ «Спец-Ком-Сервіс» + site). i18n ua/ru/en, "-" not em dash in UI text. Check `VinResult` for `Y69SKS` VINs.
- **Step 5:** `CatalogModelRoute` + `ModelSections` feed sections with `specOf(topBrand, topModel)` (`apps/web/src/lib/spec-identity.ts`, the null-safe `specIdentity` from step 4) and show the base line; `BrandLogo` / make hub must fall back to text for `sks` (no logo
  file). Docs: new "Upfitter base models" section in `docs/features-reference.md`, one line in "Model catalog"; `docs/commands-reference.md` for the report. Deploy: a catalog change reaches prod
  only via a new ingest image + `run-ingest.sh catalog`, then the api hourly reload and a prefix purge of `/cars` + `/api/catalog/` (`docs/deploy.md` "Changing catalog names or taxonomy later").
- **Built in step 2 (facts for steps 3-5):** `catalogSlugs('СКС','RDS-02РП')` = `{ make: 'sks', model: 'rds', how: 'upfitter' }`; the model slug is the lower-cased code head (`upfitterBase().code`, so `mntgl10`, `rmsl2`: prefix families give one page per head). The `sks` make is named `СКС` and a model page by its code (`RDS`) in `catalog-taxonomy.ts`. The base car's page comes from `catalogSlugs(base.brand, base.model, known)` (registry spelling, e.g. `TOYOTA` + `LAND CRUISER PRADO`). `АП` (`РДСАП`, Cyrillic code) gets no catalog page; its card chip still works via `upfitterBase`. Coverage today: СКС passenger 86.2%; `pnpm report:upfitters`.
- **Built in step 3:** `catalogModelSchema.base` (`catalogBaseSchema`, `CatalogBase`) is set by `attachBases` in `catalog.service.ts` (null when the base has no page, absent on other models); `baseLine` / `basedOnHtml` in `catalog-text.ts`; `vehiclePageText` takes `base?` (`baseName()` in `preview.service.ts`). Step 5 web reads `model.base`. Run api tests with `NODE_ENV=test` (a shell with `NODE_ENV=production` fails 150 unrelated tests on env validation).
- **Built in step 4:** `specOf(brand, model)` (`apps/web/src/lib/spec-identity.ts`, null-safe `specIdentity`) gives `spec` in `ResultCard` / `VinResult`; chips, sections and hooks for specs, generations, size, ratings, value, recalls, MOT, fuel, wiki, photos, videos, reviews, news, stock, tuning, 3D/360, new cars take `spec`; `ResultSummary`, `OriginChip` / `OriginSection`, `BrandLogo`, `TopStatBadges`, `TheftChip`, `OwnershipLine`, `CatalogModelLink` / `CatalogModelChip`, `PlateCardButton`, compare / copy labels keep the raw pair. `UpfitterBaseChip` (keys `upfitter.basedOn` / `upfitter.hint`, core i18n) sits under the title row and in the `VinResult` chip row. Step 5 reuses `UpfitterBaseChip` ideas but reads `model.base`.
- **Verify (each step):** `pnpm --filter @carplates/shared test` and `build` after shared edits, `pnpm lint`, typecheck, the touched package's tests. End to end in step 5: local
  `pnpm db:refresh-catalog` (15-25 min), `pnpm dev`, open `/KA8072HH` (chip, i30 specs and photos, raw text still `СКС HI30-ПС`) and `/cars/sks/rds`.
