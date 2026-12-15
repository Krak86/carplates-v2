-- Real-world fuel consumption of cars first registered 2021-2023, from the EU OBFCM data (on-board fuel consumption
-- monitoring, reported by the manufacturers; JRC "OBFCM real-world data from M1 vehicles", doi:10.2905/JRC.HYDCCWG,
-- licence CC BY 4.0, credit on the About sources page). Aggregated per make/model/registration year/fuel/powertrain -
-- never the 7.7M per-vehicle rows. Loaded by scripts/src/obfcm.ts; a committed gz CSV round-trips the table, no live calls.
-- Why not columns on registry.fuel_economy: that table is one row per official label value; this one is a distribution
-- with a sample size, refreshed on its own (irregular) cadence, and removable with a single DROP TABLE.
-- Gaps are real-world vs official WLTP, in per cent; a vehicle gap outside -30..+150 % (sensor noise) is left out of the gap percentiles
-- (its fuel figures stay). A plug-in hybrid has no gap (its WLTP figure assumes a utility factor): gap_pct_* is null for phev.
-- Separate, removable block, additive (new table only, the previous release keeps working).

CREATE TABLE registry.fuel_real_world (
  -- Spellings for display (most common per key).
  make text NOT NULL,
  model text NOT NULL,
  -- Matching keys: packages/shared/src/vehicleKey.ts, the same functions the other reference tables use.
  make_key text NOT NULL,
  model_key text NOT NULL,
  -- Year of first registration (EEA_year): 2021 - 2023.
  model_year smallint NOT NULL,
  -- Combustion fuel: petrol | diesel | other.
  fuel_category text NOT NULL,
  -- ice | hev | phev (OBFCM EEA_Fm M | H | P).
  powertrain text NOT NULL,
  -- Vehicles in the group (>= 10 are stored; the app shows "small sample" below 30).
  n integer NOT NULL,
  -- Real-world fuel, l/100 km; null where the fuel figure has no valid reading.
  rw_l100_p25 real,
  rw_l100_p50 real,
  rw_l100_p75 real,
  -- Real-world grid electricity of a PHEV, kWh/100 km.
  rw_kwh100_p50 real,
  rw_co2_p50 real,
  -- The same vehicles' official WLTP figures (median).
  official_l100_p50 real,
  official_co2_p50 real,
  -- Real-world vs official, per cent; null for phev and below 10 readings.
  gap_pct_p25 real,
  gap_pct_p50 real,
  gap_pct_p75 real,
  -- PHEV only: share of the distance driven electrically, per cent (median).
  eds_pct_p50 real,
  cc_median real,
  kw_median real,
  scraped_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (make_key, model_key, model_year, fuel_category, powertrain)
);

CREATE INDEX ix_fuel_real_world_make_model ON registry.fuel_real_world (make_key, model_key);
