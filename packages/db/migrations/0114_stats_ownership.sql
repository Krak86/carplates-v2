-- stats_ownership: how long one owner keeps a car, per catalog model (make_slug, model_slug) x age band at purchase
-- ('0-3' | '4-7' | '8-12' | '13+', or 'all'). The row with empty slugs is every model together (for the /stats tab).
-- A tenure = the gap between two owner starts (first registration or change of owner) of one vehicle; the open tenure of the
-- current owner is left out (censored). `tenures` counts the gaps, `median_days` / `p25_days` / `p75_days` are their quantiles,
-- `flip_1y` counts the gaps of at most 365 days, `avg_owners` = mean number of owner starts of the vehicles in the cell.
-- `as_of` = newest registry operation date at build time. Rebuilt by scripts/src/ownership-stats.ts (db:refresh-ownership-stats,
-- part of db:refresh-derived). New table only, so the previous release keeps working.
CREATE TABLE registry.stats_ownership (
  make_slug   text     NOT NULL,
  model_slug  text     NOT NULL,
  age_band    text     NOT NULL,
  tenures     integer  NOT NULL,
  median_days integer  NOT NULL,
  p25_days    integer  NOT NULL,
  p75_days    integer  NOT NULL,
  flip_1y     integer  NOT NULL,
  avg_owners  real     NOT NULL,
  as_of       date     NOT NULL,
  PRIMARY KEY (make_slug, model_slug, age_band)
);
