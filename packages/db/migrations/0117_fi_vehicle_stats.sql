-- Traficom (Finnish Transport and Communications Agency) open vehicle data, aggregated per make/model/first-use year/fuel -
-- never the 5.26M raw rows. Source: https://tieto.traficom.fi/en/open-data, licence CC BY 4.0 (credit on the About sources page).
-- Loaded by scripts/src/traficom.ts; a committed gz CSV round-trips the table, no live calls.
-- Only passenger cars (ajoneuvoluokka M1 / M1G) for now, `kind` is 'car' like registry.vdb_models / rdw_specs.
-- Odometer = km at the LAST INSPECTION (matkamittarilukema), bounded 0 < km <= 1,000,000; percentiles only from >= 30 readings.
-- Colour / body / gearbox are Traficom's own codes (colour 0-9/X/Y/Z, body AA.., gearbox 1-9/X/Y) as [code, count] pairs, largest first.
-- Separate, removable block, additive (new table only, the previous release keeps working): drop this table to remove the source.

CREATE TABLE registry.fi_vehicle_stats (
  kind text NOT NULL,
  -- Finnish spellings (most common per key), kept for display.
  make text NOT NULL,
  model text NOT NULL,
  -- Matching keys: packages/shared/src/vehicleKey.ts, the same functions the other reference tables use.
  make_key text NOT NULL,
  model_key text NOT NULL,
  -- Year of first use (kayttoonottopvm; first registration when that is missing).
  first_use_year smallint NOT NULL,
  -- petrol | diesel | electric | phev | hev | gas | hydrogen | other
  fuel text NOT NULL,
  -- Cars still in road use on the material date, in this group.
  n integer NOT NULL,
  km_n integer NOT NULL,
  km_p25 integer,
  km_p50 integer,
  km_p75 integer,
  power_kw_median real,
  power_kw_n integer,
  displacement_cc_median real,
  displacement_cc_n integer,
  mass_kg_median real,
  seats_median real,
  -- Lengths in cm.
  length_cm_median real,
  length_cm_n integer,
  width_cm_median real,
  width_cm_n integer,
  height_cm_median real,
  height_cm_n integer,
  -- WLTP where the car has it, else NEDC.
  co2_g_km_median real,
  co2_n integer,
  colours jsonb,
  colours_n integer,
  body_types jsonb,
  body_types_n integer,
  gearboxes jsonb,
  gearboxes_n integer,
  -- Date of the Traficom file (taken from its name), not of the ingest.
  source_date date NOT NULL,
  scraped_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, make_key, model_key, first_use_year, fuel)
);

CREATE INDEX ix_fi_vehicle_stats_make_model ON registry.fi_vehicle_stats (make_key, model_key);
