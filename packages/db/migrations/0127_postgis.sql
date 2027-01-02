-- PostGIS for the raion level of the /stats map (docs/gis-plan.md stage 1). The library comes from infra/postgres/Dockerfile:
-- once this is applied, the database must not run on (or be restored into) an image without it.
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE SCHEMA IF NOT EXISTS geo;

-- Raion shapes, WGS 84. oblast / name are the `o` / `n` props of apps/web/public/ukraine-alarm-raions.geojson (filled in stage 2).
CREATE TABLE geo.raion (
  oblast text NOT NULL,
  name text NOT NULL,
  geom geometry(MultiPolygon, 4326) NOT NULL,
  PRIMARY KEY (oblast, name)
);

CREATE INDEX raion_geom_idx ON geo.raion USING gist (geom);
