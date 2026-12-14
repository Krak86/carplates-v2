-- vin_flags: VIN consistency flags, only for VINs that have at least one (a VIN with none has no row). Facts, not verdicts:
--   multi_plate  the VIN is on >= 2 plates of current_registration whose catalog model differs
--   wmi_brand    the VIN's WMI maker (a short list of non-rebadged WMIs, shared dataInsights.ts) differs from the registered make
--   year_char    the 10th VIN character (model year, only for WMIs starting 1-5) is off make_year by more than a year
-- The rules live in TypeScript (packages/shared dataInsights.ts, scripts/src/vin-flags-fold.ts); the script only fetches candidates.
-- `stats_vin_flags` = per flag, how many VINs carry it (`flagged`) out of how many registered cars the rule could be applied to
-- (`checked`), for the /stats totals. Rebuilt by scripts/src/vin-flags.ts (db:refresh-vin-flags, part of db:refresh-derived).
-- New tables only, so the previous release keeps working.
CREATE TABLE registry.vin_flags (
  vin   text   PRIMARY KEY,
  flags text[] NOT NULL,
  as_of date   NOT NULL
);

CREATE TABLE registry.stats_vin_flags (
  flag    text    PRIMARY KEY,
  flagged integer NOT NULL,
  checked integer NOT NULL,
  as_of   date    NOT NULL
);
