-- Raion level of the /stats map (docs/gis-plan.md stage 2).
-- koatuu_raion: the crosswalk KOATUU settlement code -> 2020 raion (scripts/seed-data/koatuu-raion.csv.gz, codes dataset
-- zenodo.org/records/18863103, CC BY 4.0). oblast / raion are the keys of geo.raion; an unresolved code has no row.
CREATE TABLE registry.koatuu_raion (
  koatuu text PRIMARY KEY,
  oblast text NOT NULL,
  raion text NOT NULL,
  method text NOT NULL
);

-- Rollup behind GET /api/stats/raions, rebuilt by scripts/src/raion-stats.ts (db:refresh-raion-stats, part of db:refresh-derived).
-- facet: 'fleet' (passenger cars; value '') | 'model' (top 5) | 'fuel' (fuel class) | 'hazard' (road sections, value =
-- 'hazard' | 'concentration') | 'auction' (Prozorro.Sale car lots; value '') | 'meta' (oblast and raion ''; value 'unresolved'
-- | 'no-code' = cars without a raion, 'hazard-year' = the year of the counted sections). model / fuel rows under 10 cars are
-- not stored.
CREATE TABLE registry.stats_raion (
  facet text NOT NULL,
  oblast text NOT NULL,
  raion text NOT NULL,
  value text NOT NULL,
  n integer NOT NULL,
  PRIMARY KEY (facet, oblast, raion, value)
);
