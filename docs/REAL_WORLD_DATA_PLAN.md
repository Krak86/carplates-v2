# Open data round 3 - OBFCM (real-world fuel) + Traficom (Finland registry)

> **Resume here: next step = R5 (catalog, compare, rankings, `/fuel`, `/stats`; R0-R4 done 2026-12-15, findings below). Ask the owner before starting R5.** Rules are the round-2 rules from `docs/DATASETS_PLAN.md`: own table, ingest script + `--from-csv` seed,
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

## R1 results (2026-12-15)

- **Files:** migration `0117_fi_vehicle_stats.sql` (new table `registry.fi_vehicle_stats`, no FKs, PK `kind, make_key, model_key, first_use_year, fuel`); schema `fiVehicleStats` (`packages/db`);
  `packages/shared/src/fiMatch.ts` (`FI_MIN_N` 3, `FI_MIN_DISPLAY_N` 10, `FI_MIN_KM_N` 30, `FI_MAX_KM`, `matchFiModel` = the VehiclesDB matcher over `car` rows, `isSmallFiSample`);
  `scripts/src/traficom-parse.ts` (pure: header index, bounds, make/model cleaning, fuel, `FiAggregator`) + `traficom.ts` (CLI); seed `scripts/seed-data/fi-vehicle-stats.csv.gz` (1.05 MB, 21,373 rows),
  added to `ingest:ratings:csv`. Commands: `pnpm ingest:traficom [--input f] [--dry-run] [--match-rate]`, `ingest:traficom:csv`, `export:traficom:csv`. A full pass over the 956 MB file takes about 30 s.
  For R3 reuse `pickRdwYear` (generic over `{year, n}`) with the `first_use_year` rows.
- **Run on the real file (material date 2026-09-30):** 5,260,993 rows, 29 skipped (wrong column count), 2,752,150 M1/M1G, **2,687,234 kept** (about 65k have no trade name or year) -> **21,373 groups of >= 3 cars**,
  3,777 distinct make/model pairs. Fuel split of groups (cars): petrol 1.43 M, diesel 0.58 M, hev 0.22 M, electric 0.21 M, phev 0.19 M, gas 16k, other/hydrogen < 100.
- **Decisions:** table grain is the R0 one (make, model, first-use year, fuel). Fuel classes: `petrol` (01, 40 flex-fuel), `diesel` (02), `electric` (04), `phev` (hybrid flag + class 01),
  `hev` (hybrid flag with class 02 or none, plus code 39), `gas` (13, 38), `hydrogen` (05, hybrid class 03/04), `other`. Lengths are stored in cm (the file has mm), CO2 = WLTP else NEDC.
  Year = year of `kayttoonottopvm`, first registration only when that is missing. Make prefix is stripped from the trade name for every spelling in the comma list; "DS 3" keeps its "DS".
  Groups < 3 cars are not stored. Odometer percentiles are stored only from 30 readings (`km_n` is always stored, so a group of 20 still tells how many had a reading). Unknown/other `ajoneuvoluokka` skipped.
- **Codes are stored, not labels.** Colour: 0 black, 1 brown/beige, 2 red, 3 orange, 4 yellow, 5 green, 6 blue, 7 violet, 8 grey, 9 white, X multi, Y silver, Z turquoise. Body: AA sedan, AB hatchback,
  AC estate, AD coupe, AE convertible, AF MPV, AG goods estate (Traficom's list). **Gearbox codes have no labels in Traficom's own list** (1-9, X, Y; the sheet is empty): by the data 1 = manual
  and 2 = automatic are likely, **3 = CVT/e-CVT** (the 2022 Corolla hybrid is 99.98 % "3"), but this is an inference: verify before R4 shows a word for it, or show the share without a name.
- **Match rate on the UA registry** (`pnpm ingest:traficom --match-rate`, read-only; `registry.current_registration`, passenger cars, 12,039 brand/model groups with >= 3 cars = 13,366,132 cars, `matchFiModel`):

  | Traficom model needs (all years and fuels) | UA cars matched         |
  | ------------------------------------------ | ----------------------- |
  | >= 3 cars                                  | 10,557,067 = **79.0 %** |
  | >= 10 cars (display threshold)             | 10,411,825 = **77.9 %** |
  | >= 30 cars                                 | 10,142,428 = **75.9 %** |

  R0 measured 88.6 % for "any Traficom model" and 77.1 % at n >= 10, before the make-prefix strip: the n >= 10 figure rose by 0.8 points, the lower 79.0 % is only the stricter n >= 3 per year/fuel group cut (R0's number had no cut).
  RDW specs match 84.4 % for comparison. Same misses as R0 (VAZ, ZAZ, Daewoo, Chery, US-market models).

- **Tests:** `scripts/src/traficom-parse.test.ts` (24: bounds, make/model cleaning, first-use year, fuel codes, aggregation cuts and percentiles), `packages/shared/src/fiMatch.test.ts` (5). DB: new table only, `registry.registrations` (24,721,694 rows) untouched.
- **Not done (R3+):** API contract (`fi.ts`), offline cache, UI, About credit ("Traficom, open vehicle data", CC BY 4.0), `/data-status` row and `SCHEDULE.md` cadence (quarterly), i18n.

## R2 results (2026-12-15)

- **Files:** migration `0118_fuel_real_world.sql` (new table `registry.fuel_real_world`, no FKs, PK `make_key, model_key, model_year, fuel_category, powertrain`); schema `fuelRealWorld` (`packages/db`);
  `packages/shared/src/fuelRealMatch.ts` (`FUEL_REAL_MIN_N` 10, `FUEL_REAL_SMALL_N` 30, gap window -30..+150, `isPlausibleFuelRealGap`, `selectFuelRealWorld` = the `fuelMatch.ts` model rule
  (`matchModelRows`, now generic over `{ modelKey }`) + `MAX_YEAR_GAP` 3 + capacity tolerance); `scripts/src/obfcm-parse.ts` (pure: header index, bounds, `MH_MAP`, `resolveMake`, `cleanModelName`, `ObfcmAggregator`)
  - `obfcm.ts` (CLI); seed `scripts/seed-data/fuel-real-world.csv.gz` (about 96 KB, 3,569 rows), added to `ingest:ratings:csv`. Commands: `pnpm ingest:obfcm [--input f] [--dry-run] [--match-rate]`,
    `ingest:obfcm:csv`, `export:obfcm:csv`. A full pass over the 2.2 GB file takes about 3 minutes (csv-parse stream, node heap raised to 6 GB in the script).
- **Run on the real file:** 7,732,320 rows, **0 with a wrong column count** (the 3,609 in R0 came from a naive split; csv-parse with `relax_quotes` reads them), **7,708,415 vehicles kept** (23,884 have no usable model name,
  15 are trucks of unmapped manufacturers) -> **3,569 groups of >= 10 vehicles** (7.70 M vehicles in them, 596 groups are "small sample" below 30). Groups by powertrain/fuel: ice petrol 1,270, ice diesel 852,
  hev petrol 624, phev petrol 500, hev diesel 304, phev diesel 19. Only 1,220 vehicles carried a gap outside -30..+150 %.
- **Decisions:**
  - Make map = `MH_MAP` in `obfcm-parse.ts`: 57 `EEA_Mh` spellings -> default brand; `rules` (regex on the start of `EEA_Cn`, first hit wins) split the shared entities: Renault (Dacia Duster/Sandero/Jogger, Mitsubishi ASX,
    Alpine), BMW AG (Mini), Mercedes (Smart), Toyota (Lexus), Seat (Cupra), Volvo (Polestar), JLR (Jaguar), Fiat Group / Stellantis Europe (Jeep, Lancia, Abarth), and Stellantis Auto / PSA / Peugeot / Citroen / Opel
    (Peugeot, Citroen, Opel, DS by model name). `EEA_Mp` (pool) is ignored. A manufacturer not in the map is skipped and listed in the log. Spot checks (Puma, Golf, Octavia, Corolla) look right.
  - Model text = `cleanModelName`: first segment before " / ", "/", ","; repeated make word, Spanish "NUEVO", engine/trim tails and powertrain words ("E-TECH PLUG-IN HYBRID") stripped; Mercedes/BMW/Audi trim codes are kept
    as the EEA rows already in `fuel_economy` have them, so the prefix rule of `matchModelRows` rolls trims up (registry "GLC 300" finds "GLC 300 DE 4MATIC"). DS models drop "DS" (registry: "7 CROSSBACK").
  - **Gap rule changed from the plan's wording:** a gap outside -30..+150 % is left out of the gap percentiles **only for that vehicle** (its fuel figures stay, they have their own bounds). **PHEV rows store no gap at all**
    (`gap_pct_*` null): their official WLTP value assumes a utility factor, +200 % is normal, and a trimmed window would bias the percentile (a first run that dropped such vehicles removed 10.6 % of all rows, nearly all PHEV).
    The PHEV card shows real l/100 km, kWh/100 km and the electric share (`eds_pct_p50`, PHEV only) next to the official l/100 km instead. `rw_kwh100_p50` and `eds_pct_p50` exist for PHEV only.
  - `fuel_category` = the combustion fuel (petrol, diesel, other), `powertrain` ice (M) / hev (H) / phev (P); electric-only cars are not in OBFCM. A percentile needs >= 10 readings of its own measure, `n` counts all vehicles of the group.
  - Table kept to the R0 columns minus `countries` (optional, left out to keep the seed small).
- **Coverage on the UA registry** (`pnpm ingest:obfcm --match-rate`, read-only; `registry.current_registration`, passenger cars, 157,213 brand/model/year/fuel groups = 13,371,190 cars, `selectFuelRealWorld`, so ±3-year window then model roll-up;
  a pure electric car never matches):

  | Cars                | matched                | own-year scope (first registered 2018-2026 window) | model roll-up (all years of the model) |
  | ------------------- | ---------------------- | -------------------------------------------------- | -------------------------------------- |
  | all passenger cars  | 6,557,738 = **49.0 %** | 795,211                                            | 5,762,527                              |
  | make_year 2019-2024 | 562,973 = **56.2 %**   | 561,871                                            | 1,102                                  |

  R0's upper bound was about 47 % / 55 % with ambiguous makes counted as candidates; the real figure is a little higher because the prefix model rule and the 3-year window are more generous than that estimate. For comparison
  today's EEA + EPA label coverage is 66 %. Own-year scope means a row of the model exists within 3 years of the car's year (so 2018-2026 cars); everything older gets the model-level roll-up and must say "registered 2021-2023".

- **Tests:** `scripts/src/obfcm-parse.test.ts` (31: header, make map and splits, name cleaning, fuel/powertrain codes, bounds, gap rules, aggregation cuts and percentiles), `packages/shared/src/fuelRealMatch.test.ts` (13).
  DB: new table only, `registry.registrations` (24,721,694 rows, counted before `db:migrate`) untouched.
- **Not done (R3+):** API contract (`fuelReal.ts` or a fuel contract extension, `.nullable().optional()`), `fuel.service.ts` extension, offline cache, UI, About credit ("European Commission, Joint Research Centre (JRC), OBFCM real-world data from M1 vehicles, 2025,
  doi:10.2905/JRC.HYDCCWG", CC BY 4.0), `/data-status` row and `SCHEDULE.md` cadence (irregular, check yearly), i18n. The roll-up in `selectFuelRealWorld` is an n-weighted mean of the group medians (an approximation, say so in the UI).

## R3 results (2026-12-15)

- **Contracts (own files, not `schemas.ts`, every field `.nullable().optional()`):** `packages/shared/src/fuelReal.ts` (`fuelRealWorldSchema`, `fuelEconomyWithRealResponseSchema` = the old fuel response + `realWorld`) and `fi.ts` (`fiStatsResponseSchema`: `match` with `byYear`, `mileage`, `colours`, `bodyTypes`, `gearboxes`, `specs`). `fiMatch.ts` gained `wantedFiFuels`, `selectFiRows` (registry fuel -> Traficom fuel class, then `pickRdwYear`) and `isFiKmReliable` (`FI_KM_MIN_AGE` 4).
- **`GET /api/fuel`** now also returns `realWorld` (`selectFuelRealWorld`: own-year scope within 3 years, else the model roll-up; PHEV: no gap, `rwKwh100P50` + `edsPctP50`; pure electric or a miss = `null`). Same endpoint and query, one extra `fuel_real_world` read per call (all years of the make).
- **`GET /api/fi-stats?brand&model&year[&fuel][&kind]`** (new `apps/api/src/fi-stats/`, `LOOKUP_CACHE`, not in `PUBLIC_API_PATH_PREFIXES`/MCP yet: R6): matches with `matchFiModel` (well-sampled spelling first), picks the Traficom fuel class from the registry fuel (else the best-sampled one), the year via `pickRdwYear`. Returns `mileage` (km at last inspection p25/p50/p75 of the picked year; null under 30 readings or when the year is under 4 years old), `byYear` (every first-use year: still-registered cars `n`, km percentiles, `kmReliable`), colour / body / gearbox shares (codes, hidden under 10 cars), `specs` medians (the spec fallback; partial measures hidden under 10 cars). `kind` other than a passenger car = miss. "Still on the road" is the count of cars per first-use year; there is no production baseline, so the UI must show counts or a relative curve, never a survival rate.
- **Web (no UI):** `getFuelEconomy` now parses `fuelEconomyWithRealResponseSchema` (the old schema would strip `realWorld`); `getFiStats` + `fiStatsQuery` (`['fi-stats', brand, model, year, fuel, kind]`); `OFFLINE_LIMITS['fi-stats']` 400 (the `fuel` group already covers the OBFCM block).
- **Tests:** `fiMatch.test.ts` (+9), `fuelReal.test.ts` (3: legacy cached payload, PHEV block, FI miss), `fi-stats.int.test.ts` (7 on the `carplates_test` DB: petrol / diesel / PHEV / 2005 / too-recent year, misses, 400s, and the fuel endpoint's OBFCM block), `offline-cache.test.ts` (+1). API unit suite 934 passed.
- **Read-only check on the real DB** (24,721,694 registrations, `registry.current_registration` cars): Corolla 2015 petrol (real l/100 km p50 6.74, +14 % vs label, model scope 2022-2023; Finland: 737 cars, 120k km median at last inspection, 56 first-use years), Octavia 2012 diesel (5.61 l/100, +22 %; 1,217 cars, 300k km), BMW 330e xDrive 2022 PHEV (year scope, 6.57 l/100 + 7.2 kWh/100, electric share 25.6 %, no gap; 611 cars, 69k km), Golf 2005 diesel (model scope; 395 cars, 382k km, spec fallback filled). All four also have colour/body/gearbox shares.
- **Not done (R4+):** UI, i18n, About credits, `/data-status` rows, SCHEDULE cadence, MCP / public API doc. Gearbox codes still have no official labels (see R1).

## R4 results (2026-12-15)

- **Files (web):** `RealWorldFuel.tsx` / `.helpers.ts`, `FuelCostCalculator.tsx`, `use-fuel-cost-actions.ts`, `FiMileage.tsx` / `.helpers.ts`; edits in `FuelEconomy.tsx` (renders the block, hides "no data" when only OBFCM exists), `CO2Badge.tsx` (`realGapPct`), `RdwSpecs.tsx` (Traficom fallback), `ResultCard.tsx` (`FiMileage` in its own `LazySection`, no share id), `AboutRoute.tsx` (sources traficom, obfcm). Keys in core: `fuelReal.*`, `fi.*`, `rdw.*Fi`, `co2.infoRealGap*`.
- **Decisions:** cost-calculator default prices (petrol 78, diesel 91, other 58 UAH/l, 15 UAH/kWh as of Dec 2026, was 60/58/40/8; 15,000 km) are dated averages to refresh by hand, no price feed (minfin data is licensed from A-95), kept in localStorage `carplates.fuelCost`. Gearbox codes shown as "type N" plus a note (still unverified). The mileage chart lists only `kmReliable` years; the count chart is plain counts with a "not a survival rate" note.
- **Edit later (also in PLAN.md):** gearbox chip colon ("тип 1: 56 %"); confirm or replace the placeholder `DEFAULT_PRICES`; see the spec fallback live; verify gearbox codes; R5 reuses these components; R6 owns `/data-status` rows, SCHEDULE cadence (Traficom quarterly, OBFCM yearly), MCP / public API for `/api/fi-stats` (then the Cloudflare cache rule), AI chat knowledge.
- **Not done:** the Finnish spec fallback was not seen live in the browser (unit-tested only); `/data-status` rows, SCHEDULE cadence, MCP / public API (R6).

## R5 results (2026-12-15)

- **Files:** API `apps/api/src/fuel/real-world-stats.service.ts` (+ routes in `fuel.controller.ts`), `FiStatsService.overview`; shared `fuelRealOverview.ts`, `fiOverview.ts`; web `components/catalog/RealWorldYears.tsx`, `routes/stats/{RealWorldBoardsPanel,LongevityPanel,FinlandFleetPanel}`, `routes/fuel/{RealWorldFuelPanel,FiFuelMixPanel}`, compare `rows.ts` (`realWorldRows`, `finlandRows`), `use-compare-car.ts`. Details: plan-done "R5".
- **Decisions:** longevity = old-age share with a "sold all along" gate (see plan-done); boards need 300 vehicles per model (2,000 per brand); the all-PHEV electric share is an n-weighted mean of medians; PHEV never gets a gap or a litre ranking; Finnish fuel mix groups hev + phev as "hybrid" against Ukraine.
- **Real DB spot check:** 827 ranked models, petrol thirstiest AMG G 63 18.4 l/100, most frugal Toyota Yaris hybrid 4.4; gap +18 % petrol, +17 % diesel; PHEV electric share 29 %; Finland 2,650,524 cars, electric 2026 first use 51 %.
- **Not done:** `/data-status` rows, SCHEDULE cadence, MCP / public API and Cloudflare rule for `/api/fi-stats` and `/api/fuel/real-world*`, fun cards, AI chat knowledge (R6).

## R6 results (2026-12-15)

- **Done:** `/data-status` rows `fuelRealWorld` (yearly) and `traficom` (quarterly) with counts from `fuel_real_world` / `fi_vehicle_stats` (`datasets.ts`, `data-status.service.ts`); `docs/SCHEDULE.md` rows (both manual, seed re-export after review); `PUBLIC_API_PATH_PREFIXES` gained `/api/fuel/real-world` (years + overview) and `/api/fi-stats` (lookup + overview), `public-doc.test.ts` extended (`/api/fuel` itself stays private); MCP `catalog_model` adds `realWorldFuel` (per-year OBFCM rows, left out on a miss or a failed read; the tool list is unchanged, so no Registry republish); AI chat tool `real_world_fuel` (`chat-tools.ts`, label `chat.tool.real_world_fuel` in ua/ru/en); `FuelModule` now exports `RealWorldStatsService`.
- **Not done:** fun-card style "real vs label" / "typical km" cards; real-world and Finnish facts in the semantic-search / chat retrieval chunks (`ai-sources.ts`, needs `pnpm ai:index`); Cloudflare Cache Rule for the new public paths (dashboard, owner); release note, About text and the `/mcp` page wording for the new field; the Finnish per-model lookup is not an MCP field (needs a year).

## R6b results (2026-12-15)

- **Done:** model knowledge chunks (`ai-sources.ts` `realWorldFacts` / `brandFuelFact` / `loadCatalogFacts`; `ai:index` embedded 1,119 chunks on dev, `ai:golden` 34/34); fun cards became **shareable stat cards** (owner decision): `components/stat-card/`, "Save as image" on the real-world fuel block (real vs label) and the Finnish mileage block (typical km per year); release note v2.1924, About and `/mcp` wording. Details: plan-done "R6 extras".
- **Owner-only:** Cloudflare Cache Rule for `/api/fi-stats*` and `/api/fuel/real-world*`; `DEFAULT_PRICES` confirmed 2026-12-15; `pnpm ai:index` on prod after deploy (done 2026-12-15 via `run-ingest.sh ai-index`; Cloudflare rules done and verified).

## R6b start notes (what is left of R6, kept for history)

- Read first: "R6 results" above, `docs/features-reference.md` "Semantic search" and "AI chat API", `docs/ai-chat-plan.md`, the matching `.claude/skills/` checklist ("Docs after a feature", "Edge cache").
- Left: (1) real-world + Finnish facts in the model knowledge chunks (`scripts/src/ai-sources.ts` catalog docs, from `buildFuelRealOverview` / `fuelRealYearRows` / `fiOldShare`; run `pnpm ai:index`, then `pnpm ai:golden`); (2) fun cards "real vs label" and "typical km": ask the owner first what form they take (the existing `/fun-cards` are novelty documents); (3) release note in the newest `shared/src/releases/<yyyy-mm>.ts` with the app version, About text, `/mcp` page wording for `realWorldFuel` and the `real_world_fuel` chat tool; (4) owner-only: Cloudflare Cache Rule for `/api/fi-stats*` and `/api/fuel/real-world*`; confirm `DEFAULT_PRICES`.
- Write-up goes to `docs/plan-done.md` ("R6"), then tick the PLAN.md box.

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

- Read first: `docs/DATASETS_PLAN.md` ("Round 2", "Refresh cadence", "Method notes"), `docs/features-reference.md` sections "RDW specs" and the fuel / CO2 badge one, the matching `.claude/skills/` checklist.
- Reuse: `scripts/src/fuel-economy-eea.ts` (DiscoData SQL, yearly slices), `scripts/src/rdw.ts` (aggregate + `--from-csv`), `packages/shared/src/fuelMatch.ts`, `rdwMatch.ts`, `vdbMatch.ts`.
- Downloads are untrusted data: put the Traficom zip (~1 GB raw) in its own empty folder outside the repo (e.g. `scripts/.data/traficom/`, git-ignored), never commit it; write throwaway scripts elsewhere.
  No Python on this machine: use Node/`tsx`. Stream the CSV, do not load it whole.
- The JRC site blocks automated fetch; if the browser route also fails, use the EEA DiscoData route or fall back to the manufacturer-level gap (see Research facts).
- **Files already downloaded (R0):** `scripts/.data/traficom/raw/tieliikenteen_avoindata_30_09_2026.csv` + `luokitukset.xlsx`; `scripts/.data/obfcm/data.csv` + `desc.xlsx` (git-ignored, re-download links in "R0 findings"). The R0 profiling scripts were throwaway (not kept); stream with `readline` + `latin1` (Traficom) / a real CSV parser (OBFCM).
- **R1 must-dos from R0:** latin1 + `;`, skip rows with a wrong column count, scope M1/M1G, make = text before the first comma, strip a leading make token from `kaupallinenNimi`, odometer bound 0 < km <= 1,000,000, first-use year from `kayttoonottopvm`, PHEV = `sahkohybridinluokka` 01.
- **R2 start notes (from R1, done):** the pattern to copy is `scripts/src/traficom.ts` + `traficom-parse.ts` (pure parse/aggregate module with unit tests, CLI with `--dry-run` / `--match-rate` / `--from-csv` / `--export-csv`, one `CSV_COLUMNS` list for both CSV directions, `ON CONFLICT DO UPDATE`), migration `0117` (next number: 0118), thresholds in a shared `*Match.ts`. OBFCM needs a real CSV parser (3,609 lines with commas in text) and an explicit `EEA_Mh` -> brand map (see "OBFCM" findings). Rebuild `@carplates/shared` and `@carplates/db` after edits (`pnpm --filter ... build`). Run `pnpm db:migrate` only after the count check below.
- **R3 start notes (from R2):** tables are filled locally (`fi_vehicle_stats` 21,373 rows, `fuel_real_world` 3,569 rows); the VPS gets them via `ingest:ratings:csv` after deploy (add the boxes under "After deploy" in PLAN.md). Use `selectFuelRealWorld(makeRows, modelKey, {year, fuel, capacity})` (shared) for OBFCM and `pickRdwYear` + `matchFiModel` for Traficom. Fetch rows by `makeKey(brand)` like `apps/api/src/fuel/fuel.service.ts`. Contracts go in their own files (`fuelReal.ts`, `fi.ts`) with `.nullable().optional()` fields; PHEV rows have no gap, show electric share instead; scope `model` must say "registered 2021-2023"; the roll-up is an n-weighted mean (say so). Read the matching `.claude/skills/` checklist (new endpoint) first.
- **R4 start notes (from R3):** use `fuelQuery` data `.realWorld` (already on the offline `fuel` group) and `fiStatsQuery`; the colour/body/gearbox values are Traficom codes (R1 list), translate in the web; scope `model` must say "registered 2021-2023", the roll-up is an n-weighted mean; PHEV shows kWh/100 km and the electric share, never a gap.
- **R5 start notes (from R4):** reuse `FiMileage.helpers.ts` (`mileageYears`, `countYears`, `ageOf`) and `ColumnChart` for the catalog mileage / still-on-the-road charts, `fi.colour.*` / `fi.body.*` keys for shares, `RealWorldFuel.helpers.ts` (`formatGap`, `yearRange`) for gaps; the catalog needs the packs of its route (these keys are core).
- **R6 start notes (from R5):** new endpoints to expose: `/api/fi-stats` (+ `/overview`), `/api/fuel/real-world` (+ `/overview`): decide `PUBLIC_API_PATH_PREFIXES`, MCP tool fields (`catalog_model`), Cloudflare cache rules; pure builders `buildFuelRealOverview` / `buildFiOverview` / `fiOldShare` are reusable for AI chat facts and fun cards; `/data-status` rows (`datasets.ts`, `data-status.service.ts`) and SCHEDULE.md (Traficom quarterly, OBFCM yearly); confirm `DEFAULT_PRICES`; "Resume here": R6.
- Before any `TRUNCATE` / seed on a real-data DB run `SELECT count(*) FROM registry.registrations` (CLAUDE.md rule). New tables are additive, so R1/R2 need no truncation.

## Steps (each is one session-sized stage)

- [x] **R0 verify (no code), done 2026-12-15.** See "R0 findings".
      Original brief: Download the Traficom zip + xlsx; read the CSV header, encoding, separator; confirm the odometer field and its fill rate. Open the JRC page in a
      browser, get the file and licence; check EEA DiscoData for OBFCM columns. Record findings in this file and decide the OBFCM table shape (new `registry.fuel_real_world`
      vs extra columns next to `registry.fuel_economy`).
- [x] **R1 Traficom ingest, done 2026-12-15.** See "R1 results" below. Original brief: Migration `NNNN_fi_vehicle_stats.sql` (aggregate per make/model/year/fuel: n, km p25/p50/p75, median kW/cc/mass/size/CO2, colour/body/gearbox
      shares as jsonb); `scripts/src/traficom.ts` (stream the CSV, header-driven, bounds, `--from-csv`, `--export-csv`, `--dry-run`); matching through the `vdbMatch.ts` /
      `rdwMatch.ts` keys + aliases; measure the match rate on the UA registry (read-only SQL) and record it here.
- [x] **R2 OBFCM ingest, done 2026-12-15.** See "R2 results". Original brief: Table per R0; ingest script like `scripts/src/fuel-economy-eea.ts`; matching via `packages/shared/src/fuelMatch.ts`; measure coverage (today's
      EEA+EPA coverage is 66 % of registered passenger cars).
- [x] **R3 API, done 2026-12-15.** See "R3 results". Original brief: Fields in their own contract files (`fi.ts`, fuel contract extension) as `.nullable().optional()` (offline-safe); extend `apps/api/src/fuel/fuel.service.ts`;
      new `apps/api/src/fi-stats/` module (`@Inject` on every constructor dependency, Zod inputs, no logic in controllers); offline-cache entry.
- [x] **R4 Result card, done 2026-12-15.** See "R4 results". Original brief: Fuel row + cost calculator, Mileage block, Specs fallback; i18n keys in the owning packs; About credits.
- [x] **R5 Catalog, compare, rankings, `/fuel`, `/stats`, done 2026-12-15.** See "R5 results".
- [x] **R6 Extras, done 2026-12-15 (see "R6 results" and "R6b results").** AI chat / semantic search knowledge, MCP tool fields, fun cards, `/data-status` rows, refresh cadence in `docs/SCHEDULE.md` (Traficom quarterly, OBFCM
      yearly), docs per the matching `.claude/skills/` checklist.

## Verification (per stage)

Dry-run ingest with row counts; match-rate SQL saved in this file; colocated unit tests (matcher, aggregation bounds); API integration test; browser check on a petrol, a
diesel, a PHEV and an old (2005) plate, light/dark, mobile.

## Not chosen this round (found while researching)

- Harvard Dataverse: no useful car dataset. DVM-CAR (UK model/price/images) is CC BY-NC, non-commercial only.
- Norway Statens vegvesen vehicle stats: no licence stated. EAFO charger data: proprietary.
- Ukrainian fuel prices: no official open dataset. MVS service-centre list: only on hsc.gov.ua.
- Ideas for later: data.gov.ua passenger-route vehicles (plate-level hit, CC BY), OpenStreetMap chargers / fuel stations / service centres (ODbL).
