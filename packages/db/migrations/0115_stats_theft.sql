-- stats_theft: wanted-for-theft cases against the registered fleet, per catalog model (make_slug, model_slug) x plate region.
-- Empty slugs = every model together (the average); empty region = every region together. `cases` = records of the National
-- Police wanted-vehicles list (still wanted or since removed) that resolve to the model, `wanted` = those still on the list,
-- `fleet` = current registrations of the model (current_registration through catalog_alias; region from the plate prefix).
-- A wanted record resolves to a model plate -> registry, else VIN -> registry, else its own brand + model, always through
-- catalog_alias. Stolen cars are often de-registered, so `fleet` undercounts them and the rate runs high.
-- `as_of` = newest refresh of the wanted list at build time. Rebuilt by scripts/src/theft-stats.ts (db:refresh-theft-stats, part of
-- db:refresh-derived and the weekly theft-stats job). New table only, so the previous release keeps working.
CREATE TABLE registry.stats_theft (
  make_slug  text    NOT NULL,
  model_slug text    NOT NULL,
  region     text    NOT NULL,
  cases      integer NOT NULL,
  wanted     integer NOT NULL,
  fleet      integer NOT NULL,
  as_of      date    NOT NULL,
  PRIMARY KEY (make_slug, model_slug, region)
);
