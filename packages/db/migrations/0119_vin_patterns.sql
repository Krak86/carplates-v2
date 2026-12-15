-- vin_patterns: a decoder learned from the registry. One row per VIN prefix (the first 8 characters: WMI + VDS, i.e. everything
-- that identifies the maker's model / engine / body code before the check digit, model-year and plant characters), holding the
-- most common registered car under it. Lets a VIN that NHTSA cannot decode (EU, Asian and other imports) show make, model, fuel,
-- engine size, body and years from the cars of the same prefix registered in Ukraine. Facts about the fleet, never about one car.
--   n            registered cars (current_registration, valid 17-char VINs) with this prefix
--   model_share  share of them that carry the top brand + model (rows under 0.6 or n < 3 are not stored)
--   spec_share   share of those that also carry the top fuel + capacity + body (how uniform the prefix is)
-- Rebuilt by scripts/src/vin-patterns.ts (db:refresh-vin-patterns, part of db:refresh-derived). New table only: the previous
-- release keeps working.
CREATE TABLE registry.vin_patterns (
  pattern     text     PRIMARY KEY,
  n           integer  NOT NULL,
  brand       text     NOT NULL,
  model       text     NOT NULL,
  model_share real     NOT NULL,
  fuel        text,
  capacity    integer,
  power_kw    integer,
  body        text,
  kind        text,
  year_min    smallint,
  year_max    smallint,
  spec_share  real     NOT NULL,
  as_of       date     NOT NULL
);
