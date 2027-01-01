-- City / highway consumption, L/100km. Only the EPA file publishes the split (EEA and RDW have the combined figure only),
-- so both stay NULL for other sources. Filled by `pnpm ingest:fuel` / `ingest:fuel:csv`.
ALTER TABLE registry.fuel_economy
  ADD COLUMN city_l_100km    real,
  ADD COLUMN highway_l_100km real;
