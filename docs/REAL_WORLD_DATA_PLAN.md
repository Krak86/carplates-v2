# Open data round 3 - OBFCM (real-world fuel) + Traficom (Finland registry)

> **Resume here: next step = R1 (R0 done 2026-12-15, findings below).** Rules are the round-2 rules from `docs/DATASETS_PLAN.md`: own table, ingest script + `--from-csv` seed,
> removable card block, About credit, i18n packs, a miss hides the block. The owner approves each stage before it starts.
> Researched 2026-12-13. R0 facts are in "R0 findings"; older "_verify_" marks below are resolved there.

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

## R0 findings (2026-12-15, measured on the real files)

### Traficom (`scripts/.data/traficom/`, git-ignored; zip 206 MB, csv 956 MB)

- **Format:** `tieliikenteen_avoindata_30_09_2026.csv` (material date 2026-09-30, file name carries it, so a quarterly refresh keys on the name). **Encoding ISO-8859-1** (read as `latin1`),
  **separator `;`**, no quoting, header row, 41 columns, LF. 5,260,993 rows; **29 rows have a wrong column count -> skip them**. Dates are `dd.mm.yyyy` (`ensirekisterointipvm`) and `yyyymmdd`
  (`kayttoonottopvm`, month/day may be `0000`: use year only). Variable list: `Ajoneuvotiedot_avoin_data_luokitukset_24.03.2026.xlsx` (fi/sv/en, one sheet per code list; sheet names are partly misaligned with content).
- **Header (in order):** ajoneuvoluokka, ensirekisterointipvm, ajoneuvoryhma, ajoneuvonkaytto, variantti, versio, kayttoonottopvm, vari, ovienLukumaara, korityyppi, ohjaamotyyppi, istumapaikkojenLkm,
  omamassa, teknSuurSallKokmassa, tieliikSuurSallKokmassa, ajonKokPituus, ajonLeveys, ajonKorkeus, kayttovoima, iskutilavuus, suurinNettoteho, sylintereidenLkm, ahdin, sahkohybridi, sahkohybridinluokka,
  merkkiSelvakielinen, mallimerkinta, vaihteisto, vaihteidenLkm, kaupallinenNimi, voimanvalJaTehostamistapa, tyyppihyvaksyntanro, yksittaisKayttovoima, kunta, NEDC_Co2, NEDC2_Co2, WLTP_Co2, WLTP2_Co2,
  **matkamittarilukema**, valmistenumero2, jarnro. (Real names: `NEDC_Co2`, `WLTP_Co2`, not `Co2`.) Mapping stays header-name-driven.
- **Passenger cars = `ajoneuvoluokka` M1: 2,632,274 rows** (+119,882 M1G off-road, 281,932 N1 vans). R1 scope: M1 + M1G (+ N1 later). Other classes (O1 trailers, L motorbikes, T tractors, MUU) are skipped.
- **Odometer exists** (`matkamittarilukema`, **km at the last inspection**, fill rate in M1 **89.6 %**). It is a _last inspection_ reading, so a car younger than the first inspection (3-4 years) has none or a tiny one:
  by first-use year the median is 2026: 54 km, 2025: 10k, 2024: 18k, 2023: 33k, 2022: 63k, 2021: 66k, 2020: 86k, 2018: 113k, 2015: 169k, 2010: 231k, 2005: 256k, 2000: 274k
  (p25-p75 e.g. 2015: 121k-224k). Plausible (about 15-17k km/year). **Outliers are real garbage** (max 1.28 billion; 845 rows above 1.5 M km): bound at 0 < km <= 1,000,000 and drop the rest; use
  "km at last inspection" wording, never "current mileage". Use cars from 2022 and older for the age chart (newer ones are biased low); show the year of the reading as "at last inspection".
- **M1 fill rates:** make 100 %, `kaupallinenNimi` (trade name) 97.6 %, `mallimerkinta` 100 % (technical string, e.g. `4D ACCORD SEDAN 2.0-CL75/268`, unusable as a model), first registration 99.5 %, colour `vari` 99.6 %,
  body 95.1 %, doors 78.9 %, seats 100 %, mass 100 %, length 99.0 %, width 99.9 %, height 94.4 %, cc 92.0 %, kW 90.7 %, cylinders 88.9 %, turbo 75.4 %, gearbox `vaihteisto` 76.7 %, municipality 100 %,
  NEDC CO2 73.3 %, **WLTP CO2 only 16.7 %**, hybrid flag 61.7 %.
- **Codes:** `kayttovoima` 01 petrol (1.84 M), 02 diesel (0.56 M), 04 electric (0.21 M), 13 CNG, 38 petrol/CNG, 39 petrol/electric, 40 petrol/ethanol, 05 hydrogen; `sahkohybridi` true + `sahkohybridinluokka`
  **01 = plug-in (PHEV)**, 02 = non-plug (HEV/MHEV).
- **Make/model quality:** 1,097 distinct make strings (mixed case: `Volkswagen, VW` 155k and `Volkswagen` 127k are the same make: take the text before the first comma, then `makeKey`); 26.5k raw (make, trade name) pairs, 20.6k after
  `makeKey`/`modelKey`; 62k rows (2.4 %) have no trade name -> skipped; **15 % of trade names carry the make as a prefix** (`NISSAN QASHQAI`, `Nissan Qashqai`, `Toyota Corolla`...) -> the ingest must strip a leading make token
  (`Toyota/TOYOTA COROLLA` does not match otherwise; Nissan Juke is `NISSAN JUKE`). Trims and body text appear in some names (`Leaf 40kWh`, `QASHQAI+2`): rely on the existing model-family/series matching.
- **Match rate on the UA registry** (read-only, `registry.current_registration`, passenger cars, 13.37 M cars in 12k brand/model pairs with n>=3, the shared `matchRdwModel` matcher, **before** the prefix strip):
  **88.6 %** of UA cars match some Traficom model; only 77.1 % when the Traficom model needs n>=10 (72.3 % at n>=30). Baseline for comparison: RDW specs match 84.4 %. Still unmatched: Soviet/Ukrainian
  (VAZ, ZAZ, Daewoo Lanos/Nexia/Sens, Chery Amulet) and US-market (Nissan Rogue). So Finland adds **no** model that RDW lacks except Finnish-only imports; its value is the **odometer, longevity, colour/gearbox
  shares and a second spec source**, not catalogue breadth. Plan R1 with n>=10 per model/year for display and n>=30 for the mileage percentiles.
- **Licence/credit:** CC BY 4.0 (unchanged). Aggregates only; the 5.26 M-row raw file is never stored in the repo.

### OBFCM (`scripts/.data/obfcm/`, git-ignored; csv 2.23 GB)

- **Source found without the blocked API.** The JRC page opens in the browser (chrome-devtools). Dataset "OBFCM real-world data from M1 vehicles" (DOI 10.2905/JRC.HYDCCWG, issued 2025-09-15, modified 2026-04-24,
  update frequency irregular). **Licence: Creative Commons Attribution 4.0 (both distributions, "No limitations").** Files are served by code.europa.eu and plain `curl` works (no login):
  `https://code.europa.eu/jrc-legent/legent-data/-/raw/main/OBFCM/light_duty_vehicles/obfcm_M1_2021_2023_concatenated_unique_vehicles.csv?inline=false` (2,228,355,136 bytes) and
  `.../obfcm_M1_2021_2023_table_description.xlsx?inline=false` (9 KB, field list). Credit: "European Commission, Joint Research Centre (JRC), OBFCM real-world data from M1 vehicles, 2025, doi:10.2905/JRC.HYDCCWG".
  EEA DiscoData is **not needed** (no OBFCM table checked; the JRC file already carries the EEA fields).
- **Format:** UTF-8, `,` separator, header row, one row per **vehicle** (**7,728,711 rows**; 3,609 lines have a wrong column count because of commas inside text -> need a real CSV parser, or skip). All rows are from the
  manufacturer (OEM) source, reporting year 2021 (0.11 M), 2022 (1.1 M), **2023 (6.5 M)**; registration year `EEA_year` 2021 (3.8 M), 2022 (2.7 M), 2023 (1.2 M).
- **Columns that matter:** `EEA_Mh` (manufacturer legal name, e.g. `FORD WERKE GMBH`, `BMW AG`; **not the brand**), `EEA_Mp` (pool; mostly empty), `EEA_Cn` (commercial name, 99.7 % filled), `EEA_Fm`
  (M = ICE 4.44 M, H = hybrid 2.29 M, P = PHEV 1.0 M), `EEA_Ft` (PETROL 4.5 M, DIESEL 2.2 M, PETROL/ELECTRIC 0.9 M, DIESEL/ELECTRIC 0.09 M), `EEA_year`, `EEA_MS` (country, 29 states; DE, FR, IT, ES, PL lead; FI 62k),
  `EEA_Ewltp` (official CO2 g/km), `EEA_Fc` (official l/100 km), `EEA_Ec` cc, `EEA_Ep` kW, `EEA_M`/`EEA_Mt` mass, `EEA_Z`/`EEA_Zr` (PHEV official Wh/km and electric range),
  `vdb_gear_box_type`, size fields, and the **derived real-world columns `RW_FC` (l/100 km), `RW_CO2` (g/km), `RW_EC` (kWh/100 km; 0.98 M rows = PHEV/EV-capable), `RW_eds` (real electric driving share %, PHEV, 2.25 M rows), `gap`, `gap_percentage`**
  (gap vs the official WLTP value; median **+20 %**, p25 +10.5 %, p75 +33.9 %, p1 -9 %, **p99 +630 %**, so aggregate with medians/percentiles and drop gaps outside about -30..+150 %).
- **Granularity: per vehicle with commercial name + fuel + year + country: per-model aggregation is possible.** 12.8k groups (manufacturer-pool, model, fuel type, fuel mode, registration year); **7.4k models, 2,353
  with n>=30 vehicles**; 4.8k make/model/fuel/year groups have n>=30.
- **Gaps for the app:** (1) **no brand column**: the make must be derived from `EEA_Mh` + `EEA_Cn` (e.g. via the EEA rows already in `registry.fuel_economy`, which carry brand + commercial name). A first try (model key
  looked up in `fuel_economy` EEA 2020-24, make chosen by the `Mh` name) still left most models ambiguous, so R2 must build an explicit `Mh` -> brand map (about 60 manufacturers) and use `Cn` to split groups
  (VW group, Stellantis, JLR, Hyundai-Kia, Renault-Nissan-Mitsubishi, Mazda-Subaru-Suzuki-Toyota). (2) **Only cars first registered 2021-2023** (3-5 years old now), so older fleet cars have no row.
- **Coverage on the UA registry (upper bound, ambiguous makes counted as candidates):** about **47 % of all UA passenger cars** and **55 % of UA cars with make_year 2019-2024** match some OBFCM model. After a proper make
  map this will fall a little (today's EEA+EPA label coverage is 66 %). Cars outside 2021-2023 show "model-level" real-world value (any year of that model) with a small "registered 2021-2023" note.
- **Decision (table shape):** new table **`registry.fuel_real_world`**, not extra columns on `registry.fuel_economy`. Reasons: `fuel_economy` is one row per official label value (source/cycle/id, EEA + EPA) while OBFCM is a
  **distribution with n** at its own grain; the two have different refresh cadences (OBFCM irregular) and removal should be a single `DROP TABLE`. Grain: (`make_key`, `model_key`, `model_year`, `fuel_category`, `powertrain`
  = ice/hev/phev). Columns: `n`, `countries` (jsonb top shares, optional), `rw_l100_p25/p50/p75`, `rw_kwh100_p50` (PHEV), `rw_co2_p50`, `official_l100_p50`, `official_co2_p50`, `gap_pct_p25/p50/p75`, `eds_pct_p50` (PHEV
  electric driving share), `cc_median`, `kw_median`. Keep groups with n>=10 (display "small sample" below 30, as for RDW). A model-level roll-up (all years) is computed at query time. R2 matching: `fuelMatch.ts` (EEA rows
  supply brand and spelling) with the +/-3 year window.
- **Where used / table update:** nothing is missing for OBFCM (the PHEV electric share is in the data). One note added below: the OBFCM block and the PHEV share only exist for cars first registered 2021-2023 or via
  their model-level roll-up.

## Where each source is used (every block optional, hidden on a miss)

| Place                                         | OBFCM (real-world fuel)                                                                                     | Traficom (Finland)                                                            |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Plate / VIN result card                       | Fuel block row (model-level for cars outside 2021-2023): real l/100 km (kWh) and "+X % vs official", n cars | **Mileage block**: typical km at this car's age (median, p25-p75)             |
| Fuel cost (new, inside the fuel block)        | yearly cost = real l/100 km x km/year x fuel price (inputs kept locally)                                    | -                                                                             |
| `CO2Badge` popover                            | real-world gap line                                                                                         | -                                                                             |
| `/fuel` + Powertrains panel                   | gap by fuel type and brand; **PHEV real electric share**                                                    | Finnish fuel mix by year (context)                                            |
| Specs / Size & parking                        | -                                                                                                           | second EU spec source where RDW misses (mass, size, kW, cc, CO2, seats)       |
| Model catalog `/cars/:make/:model`            | real-world consumption per year                                                                             | mileage-by-age chart, "still on the road by age", colours, body/gearbox share |
| `/compare`                                    | real-world consumption row                                                                                  | typical mileage + longevity rows                                              |
| Spec / weight rankings                        | "most / least thirsty in real use"                                                                          | "longest-living models" ranking                                               |
| `/stats`                                      | -                                                                                                           | Finland vs Ukraine fleet age / fuel mix                                       |
| Value estimate (`rdwValue.ts`)                | -                                                                                                           | later: mileage note next to the estimate (no formula change in v1)            |
| AI chat, semantic search, MCP `catalog_model` | facts added to the model knowledge                                                                          | facts added to the model knowledge                                            |
| Fun cards                                     | "real vs label" card                                                                                        | "km a typical owner drives" card                                              |

## Working notes for the next session

- Read first: `docs/DATASETS_PLAN.md` ("Round 2", "Refresh cadence", "Method notes"), `docs/features-reference.md` sections "RDW specs" and the fuel / CO2 badge one, `docs/checklists.md`.
- Reuse: `scripts/src/fuel-economy-eea.ts` (DiscoData SQL, yearly slices), `scripts/src/rdw.ts` (aggregate + `--from-csv`), `packages/shared/src/fuelMatch.ts`, `rdwMatch.ts`, `vdbMatch.ts`.
- Downloads are untrusted data: put the Traficom zip (~1 GB raw) in its own empty folder outside the repo (e.g. `scripts/.data/traficom/`, git-ignored), never commit it; write throwaway scripts elsewhere.
  No Python on this machine: use Node/`tsx`. Stream the CSV, do not load it whole.
- The JRC site blocks automated fetch; if the browser route also fails, use the EEA DiscoData route or fall back to the manufacturer-level gap (see Research facts).
- **Files already downloaded (R0):** `scripts/.data/traficom/raw/tieliikenteen_avoindata_30_09_2026.csv` + `luokitukset.xlsx`; `scripts/.data/obfcm/data.csv` + `desc.xlsx` (git-ignored, re-download links in "R0 findings"). The R0 profiling scripts were throwaway (not kept); stream with `readline` + `latin1` (Traficom) / a real CSV parser (OBFCM).
- **R1 must-dos from R0:** latin1 + `;`, skip rows with a wrong column count, scope M1/M1G, make = text before the first comma, strip a leading make token from `kaupallinenNimi`, odometer bound 0 < km <= 1,000,000, first-use year from `kayttoonottopvm`, PHEV = `sahkohybridinluokka` 01.
- Before any `TRUNCATE` / seed on a real-data DB run `SELECT count(*) FROM registry.registrations` (CLAUDE.md rule). New tables are additive, so R1/R2 need no truncation.

## Steps (each is one session-sized stage)

- [x] **R0 verify (no code), done 2026-12-15.** See "R0 findings".
      Original brief: Download the Traficom zip + xlsx; read the CSV header, encoding, separator; confirm the odometer field and its fill rate. Open the JRC page in a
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
