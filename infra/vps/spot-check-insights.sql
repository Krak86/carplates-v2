-- Spot-check of the data-insights rollups against raw SQL (read-only; temp tables only). Run on the VPS from /opt/carsua/compose:
--   docker compose -f docker-compose.prod.yml exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < ~/spot.sql
-- Takes a few minutes (one pass over registry.registrations for the three models). Compare the "raw" row with the "rollup" row.
\set ON_ERROR_STOP on
\pset pager off
\timing on

\echo '== 0. locale preflight: must print t (Cyrillic case-insensitive match works), else the ownership raw numbers are off'
SELECT 'ПЕРВИННА РЕЄСТРАЦІЯ' ~* 'первин' AS cyrillic_ci_ok;

CREATE TEMP TABLE targets (make_slug text, model_slug text);
INSERT INTO targets VALUES ('toyota', 'camry'), ('volkswagen', 'golf'), ('skoda', 'octavia');

\echo '== 1. stats_ownership, band all: raw (vehicles with a plate, any own row of the model, plus their VIN-less plate rows) vs rollup'
CREATE TEMP TABLE raw_vins AS
SELECT DISTINCT r.vin, t.make_slug, t.model_slug
FROM targets t
JOIN registry.catalog_alias a ON a.make_slug = t.make_slug AND a.model_slug = t.model_slug
JOIN registry.registrations r ON r.brand = a.brand AND r.model = a.model
WHERE r.vin IS NOT NULL AND r.plate IS NOT NULL;

-- Operations of those vehicles: own rows by VIN, plus the VIN-less rows of the same plate + brand + model (as ownership-stats.ts does).
CREATE TEMP TABLE raw_plates AS
SELECT DISTINCT v.vin, v.make_slug, v.model_slug, r.plate, r.brand, r.model
FROM raw_vins v
JOIN registry.registrations r ON r.vin = v.vin
WHERE r.plate IS NOT NULL AND r.brand IS NOT NULL AND r.model IS NOT NULL;

CREATE TEMP TABLE raw_ops AS
SELECT v.vin, v.make_slug, v.model_slug, r.d_reg, r.oper_code, r.oper_name
FROM raw_vins v JOIN registry.registrations r ON r.vin = v.vin
UNION ALL
SELECT p.vin, p.make_slug, p.model_slug, r.d_reg, r.oper_code, r.oper_name
FROM raw_plates p
JOIN registry.registrations r ON r.plate = p.plate AND r.vin IS NULL AND r.brand = p.brand AND r.model = p.model;

-- owner start = isOwnerStart() of packages/shared/src/owners.ts
CREATE TEMP TABLE raw_starts AS
SELECT DISTINCT o.vin, o.make_slug, o.model_slug, o.d_reg
FROM raw_ops o
WHERE o.d_reg IS NOT NULL AND o.d_reg <= current_date
  AND (
    (coalesce(o.oper_name, '') = '' AND o.oper_code IN (100, 300))
    OR (
      coalesce(o.oper_name, '') <> ''
      AND o.oper_name ~* 'ПЕРВИН|ПРИДБАН|ПРИВЕЗЕН|ВВЕЗЕН|ВЛАСН|ДОГОВОР|КУПІВЛ|ПРОДАЖ|ДАРУВАН|СПАДЩИН|СПАДКУВАН|(^|[^А-ЯІЇЄҐ])РЕЄСТРАЦ'
      AND o.oper_name !~* 'ПРІЗВИЩ|ПРИЗВИЩ|ІМЕН|ИМЕН|ПІБ|АДРЕС|НАЙМЕНУВАН|ПЕРЕЙМЕНУВАН'
      AND o.oper_name !~* 'КОРИСТУВАЧ'
    )
  );

CREATE TEMP TABLE raw_gaps AS
SELECT vin, make_slug, model_slug,
       lead(d_reg) OVER (PARTITION BY vin, make_slug, model_slug ORDER BY d_reg) - d_reg AS days,
       count(*) OVER (PARTITION BY vin, make_slug, model_slug) AS owners
FROM raw_starts;

SELECT 'raw' AS src, make_slug, model_slug,
       count(days) AS tenures,
       round(percentile_cont(0.5) WITHIN GROUP (ORDER BY days))::int AS median_days,
       round(percentile_cont(0.25) WITHIN GROUP (ORDER BY days))::int AS p25_days,
       round(percentile_cont(0.75) WITHIN GROUP (ORDER BY days))::int AS p75_days,
       count(*) FILTER (WHERE days <= 365) AS flip_1y,
       round(avg(owners)::numeric, 2) AS avg_owners_per_gap_row
FROM raw_gaps WHERE days IS NOT NULL GROUP BY 2, 3
UNION ALL
SELECT 'rollup', make_slug, model_slug, tenures, median_days, p25_days, p75_days, flip_1y, avg_owners::numeric(6, 2)
FROM registry.stats_ownership
WHERE age_band = 'all' AND (make_slug, model_slug) IN (SELECT make_slug, model_slug FROM targets)
ORDER BY make_slug, model_slug, src DESC;
\echo '(expect tenures within ~1% and medians within a few days; avg_owners differs by definition, ignore that column. A vehicle that changed model counts in each model in the rollup but once in raw, hence the small gap)'

\echo '== 2. stats_theft, all regions: fleet is exact (current_registration through catalog_alias), cases only roughly (raw = brand + model match)'
SELECT 'raw' AS src, t.make_slug, t.model_slug,
       (SELECT count(*) FROM registry.wanted_vehicles w
         JOIN registry.catalog_alias a ON a.brand = w.brand AND a.model = w.model
        WHERE a.make_slug = t.make_slug AND a.model_slug = t.model_slug) AS cases,
       (SELECT count(*) FROM registry.wanted_vehicles w
         JOIN registry.catalog_alias a ON a.brand = w.brand AND a.model = w.model
        WHERE a.make_slug = t.make_slug AND a.model_slug = t.model_slug AND w.resolved_at IS NULL) AS wanted,
       (SELECT count(*) FROM registry.current_registration c
         JOIN registry.catalog_alias a ON a.brand = c.brand AND a.model = c.model
        WHERE a.make_slug = t.make_slug AND a.model_slug = t.model_slug) AS fleet
FROM targets t
UNION ALL
SELECT 'rollup', make_slug, model_slug, cases, wanted, fleet
FROM registry.stats_theft
WHERE region = '' AND (make_slug, model_slug) IN (SELECT make_slug, model_slug FROM targets)
ORDER BY make_slug, model_slug, src DESC;
\echo '(expect fleet equal or within a few rows; rollup cases >= raw cases, as the rollup also resolves by plate / VIN)'

\echo '== 2b. stats_theft sanity: wanted <= cases everywhere, and the all-models row'
SELECT count(*) FILTER (WHERE wanted > cases) AS bad_rows, count(*) AS rows FROM registry.stats_theft;
SELECT make_slug, model_slug, region, cases, wanted, fleet, as_of FROM registry.stats_theft WHERE make_slug = '' AND region = '';
SELECT count(*) AS wanted_total FROM registry.wanted_vehicles;

\echo '== 3. vin_flags: rollup totals vs the table, and raw multi_plate'
SELECT s.flag, s.flagged AS rollup_flagged,
       (SELECT count(*) FROM registry.vin_flags v WHERE s.flag = ANY (v.flags)) AS in_vin_flags,
       s.checked
FROM registry.stats_vin_flags s ORDER BY s.flag;

SELECT count(*) AS raw_multi_plate FROM (
  SELECT cr.vin
  FROM registry.current_registration cr
  JOIN registry.catalog_alias a ON a.brand = cr.brand AND a.model = cr.model
  WHERE cr.plate IS NOT NULL AND cr.vin ~ '^[A-HJ-NPR-Z0-9]{17}$' AND cr.vin !~ '^0{5}'
  GROUP BY cr.vin
  HAVING count(DISTINCT cr.plate) >= 2 AND count(DISTINCT a.make_slug) >= 2
) t;
\echo '(expect raw_multi_plate = rollup_flagged for multi_plate; if the rule text differs by a few VINs, compare the list below)'

\echo '== 3b. the four known flagged VINs'
SELECT vin, flags, as_of FROM registry.vin_flags
WHERE vin IN ('1C6SRFFT2KN620221', 'JF1000DB7P1003474', '1A8GYB1536Y107253') ORDER BY vin;
SELECT plate, vin, brand, model FROM registry.current_registration WHERE vin = '1C6SRFFT2KN620221';

\echo '== 4. registry size and newest operation (as_of of the ownership rollup)'
SELECT count(*) AS registrations, max(d_reg) FILTER (WHERE d_reg <= current_date) AS newest_op FROM registry.registrations;
