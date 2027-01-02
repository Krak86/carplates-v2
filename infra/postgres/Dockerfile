# Official Postgres + the PGDG pgvector (docs/ai-chat-plan.md section 1) and PostGIS (docs/gis-plan.md) packages. The base is the
# official image, so every Postgres patch arrives by bumping the digest below; both extensions come from the signed PGDG apt repo
# the base image already trusts.
# Bump together: base tag + digest (also keep the `18` in the package names = the Postgres major), the package versions
# (`docker run --rm --entrypoint sh <base> -c 'apt-get update -qq && apt-cache policy postgresql-18-pgvector postgresql-18-postgis-3'`)
# and the image tag in ../docker-compose.prod.yml. After a PostGIS bump also run `ALTER EXTENSION postgis UPDATE` in a migration.
# Same data dir layout as the plain image, so a volume moves between the two without a dump - but only while the database does not
# use PostGIS: after migration 0127 never go back to an image without it.
FROM postgres:18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      postgresql-18-pgvector=0.8.7-2.pgdg13+1 \
      postgresql-18-postgis-3=3.7.1+dfsg-1.pgdg13+1 \
      postgresql-18-postgis-3-scripts=3.7.1+dfsg-1.pgdg13+1 \
 && rm -rf /var/lib/apt/lists/*
