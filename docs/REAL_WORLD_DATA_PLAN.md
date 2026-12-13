# Open data round 3 - OBFCM (real-world fuel) + Traficom (Finland registry)

> **Resume here: next step = R0.** Rules are the round-2 rules from `docs/DATASETS_PLAN.md`: own table, ingest script + `--from-csv` seed,
> removable card block, About credit, i18n packs, a miss hides the block. The owner approves each stage before it starts.
> Researched 2026-12-13. Facts marked _verify_ are from memory or a blocked page and must be confirmed in R0.

## Why these two

- **Traficom Finland** (CC BY 4.0, 5.26M vehicles): a second EU registry besides RDW, with a possible **odometer** field. That gives "typical mileage at this age"
  and "how many still on the road", which no current source offers.
- **OBFCM real-world fuel** (EU, CC BY 4.0 _verify_): official label vs real consumption per model; fits next to the existing CO2 badge / `registry.fuel_economy`.

## Research facts

### Traficom open vehicle data - [tieto.traficom.fi/en/open-data](https://tieto.traficom.fi/en/open-data)

- Licence **CC BY 4.0** (read on the page). About credit: "Traficom, open vehicle data".
- Download `https://opendata.traficom.fi/Content/Ajoneuvorekisteri.zip`: ZIP-packed CSV, 201 MB zipped / 934 MB raw, **5,260,994 vehicles in use**, material date 2026-09-30,
  quarterly (_verify_ the cadence). Field list: `Ajoneuvotiedot_avoin_data_luokitukset_24.03.2026.xlsx` (linked on the same page).
- Expected fields (_verify in R0_): `merkkiSelvakielinen`, `kaupallinenNimi`, `mallimerkinta`, `ensirekisterointipvm`, `kayttoonottopvm`, `kayttovoima`, `iskutilavuus`,
  `suurinNettoteho`, `omamassa`, length/width/height, `Co2`, `vari`, `korityyppi`, `istumapaikkojenLkm`, `vaihteisto`, `kunta`, **`matkamittarilukema` (odometer at last inspection)**.
- Caveats: make/model are free text (typos, zero for letter O); old rows carry only the year; outliers (cc > 4000 etc.) need bounds; only vehicles in road use are
  present, so "survival" means "still on the road", not a true scrappage rate.
- **Store aggregates only** (per make/model/year/fuel). Never the raw file; the seed CSV stays small.

### EU real-world fuel consumption (OBFCM)

- JRC "OBFCM M1 2021-2023": `https://data.jrc.ec.europa.eu/dataset/9528c82b-37fa-4da3-9b6b-b54eaf0ba4ac`. Catalogue listing says CC BY 4.0, XLSX, one row per vehicle.
  **The page rejected automated fetch (2026-12-13)**, so open it in a browser in R0 and read the licence and columns.
- EEA side: "Real-world emissions for cars and vans" metadata on sdi.eea.europa.eu (its table-definition XLSX returned 503 once, retry). EEA data policy = ODC-By unless stated.
  Check whether the EEA tables already queried by `scripts/src/fuel-economy-eea.ts` (DiscoData SQL) or a separate OBFCM table carry per make/model real-world fuel / electric
  fields. If yes, reuse that path (no XLSX).
- **Fallback** if no per-model data is public: manufacturer/fuel-level gap only (one "real-world gap" line instead of a per-model row).

## Where each source is used (every block optional, hidden on a miss)

| Place                                         | OBFCM (real-world fuel)                                                  | Traficom (Finland)                                                            |
| --------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Plate / VIN result card                       | Fuel block row: real l/100 km (kWh) and "+X % vs official", n cars       | **Mileage block**: typical km at this car's age (median, p25-p75)             |
| Fuel cost (new, inside the fuel block)        | yearly cost = real l/100 km x km/year x fuel price (inputs kept locally) | -                                                                             |
| `CO2Badge` popover                            | real-world gap line                                                      | -                                                                             |
| `/fuel` + Powertrains panel                   | gap by fuel type and brand; **PHEV real electric share**                 | Finnish fuel mix by year (context)                                            |
| Specs / Size & parking                        | -                                                                        | second EU spec source where RDW misses (mass, size, kW, cc, CO2, seats)       |
| Model catalog `/cars/:make/:model`            | real-world consumption per year                                          | mileage-by-age chart, "still on the road by age", colours, body/gearbox share |
| `/compare`                                    | real-world consumption row                                               | typical mileage + longevity rows                                              |
| Spec / weight rankings                        | "most / least thirsty in real use"                                       | "longest-living models" ranking                                               |
| `/stats`                                      | -                                                                        | Finland vs Ukraine fleet age / fuel mix                                       |
| Value estimate (`rdwValue.ts`)                | -                                                                        | later: mileage note next to the estimate (no formula change in v1)            |
| AI chat, semantic search, MCP `catalog_model` | facts added to the model knowledge                                       | facts added to the model knowledge                                            |
| Fun cards                                     | "real vs label" card                                                     | "km a typical owner drives" card                                              |

## Working notes for the next session

- Read first: `docs/DATASETS_PLAN.md` ("Round 2", "Refresh cadence", "Method notes"), `docs/features-reference.md` sections "RDW specs" and the fuel / CO2 badge one, `docs/checklists.md`.
- Reuse: `scripts/src/fuel-economy-eea.ts` (DiscoData SQL, yearly slices), `scripts/src/rdw.ts` (aggregate + `--from-csv`), `packages/shared/src/fuelMatch.ts`, `rdwMatch.ts`, `vdbMatch.ts`.
- Downloads are untrusted data: put the Traficom zip (~1 GB raw) in its own empty folder outside the repo (e.g. `scripts/.data/traficom/`, git-ignored), never commit it; write throwaway scripts elsewhere.
  No Python on this machine: use Node/`tsx`. Stream the CSV, do not load it whole.
- The JRC site blocks automated fetch; if the browser route also fails, use the EEA DiscoData route or fall back to the manufacturer-level gap (see Research facts).
- Before any `TRUNCATE` / seed on a real-data DB run `SELECT count(*) FROM registry.registrations` (CLAUDE.md rule). New tables are additive, so R1/R2 need no truncation.

## Steps (each is one session-sized stage)

- [ ] **R0 verify (no code).** Download the Traficom zip + xlsx; read the CSV header, encoding, separator; confirm the odometer field and its fill rate. Open the JRC page in a
      browser, get the file and licence; check EEA DiscoData for OBFCM columns. Record findings in this file and decide the OBFCM table shape (new `registry.fuel_real_world`
      vs extra columns next to `registry.fuel_economy`).
- [ ] **R1 Traficom ingest.** Migration `NNNN_fi_vehicle_stats.sql` (aggregate per make/model/year/fuel: n, km p25/p50/p75, median kW/cc/mass/size/CO2, colour/body/gearbox
      shares as jsonb); `scripts/src/traficom.ts` (stream the CSV, header-driven, bounds, `--from-csv`, `--export-csv`, `--dry-run`); matching through the `vdbMatch.ts` /
      `rdwMatch.ts` keys + aliases; measure the match rate on the UA registry (read-only SQL) and record it here.
- [ ] **R2 OBFCM ingest.** Table per R0; ingest script like `scripts/src/fuel-economy-eea.ts`; matching via `packages/shared/src/fuelMatch.ts`; measure coverage (today's
      EEA+EPA coverage is 66 % of registered passenger cars).
- [ ] **R3 API.** Fields in their own contract files (`fi.ts`, fuel contract extension) as `.nullable().optional()` (offline-safe); extend `apps/api/src/fuel/fuel.service.ts`;
      new `apps/api/src/fi-stats/` module (`@Inject` on every constructor dependency, Zod inputs, no logic in controllers); offline-cache entry.
- [ ] **R4 Result card.** Fuel row + cost calculator, Mileage block, Specs fallback; i18n keys in the owning packs; About credits.
- [ ] **R5 Catalog, compare, rankings, `/fuel`, `/stats`.**
- [ ] **R6 Extras.** AI chat / semantic search knowledge, MCP tool fields, fun cards, `/data-status` rows, refresh cadence in `docs/SCHEDULE.md` (Traficom quarterly, OBFCM
      yearly), docs per `docs/checklists.md`.

## Verification (per stage)

Dry-run ingest with row counts; match-rate SQL saved in this file; colocated unit tests (matcher, aggregation bounds); API integration test; browser check on a petrol, a
diesel, a PHEV and an old (2005) plate, light/dark, mobile.

## Not chosen this round (found while researching)

- Harvard Dataverse: no useful car dataset. DVM-CAR (UK model/price/images) is CC BY-NC, non-commercial only.
- Norway Statens vegvesen vehicle stats: no licence stated. EAFO charger data: proprietary.
- Ukrainian fuel prices: no official open dataset. MVS service-centre list: only on hsc.gov.ua.
- Ideas for later: data.gov.ua passenger-route vehicles (plate-level hit, CC BY), OpenStreetMap chargers / fuel stations / service centres (ODbL).
