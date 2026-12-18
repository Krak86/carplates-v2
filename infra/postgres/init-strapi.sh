#!/usr/bin/env bash
# Creates the Strapi CMS database + login role (docs/stack-expansion-plan.md Phase 3 step 2). Idempotent: safe to run many times.
#
# Two ways it runs, inside the postgres container:
#   - fresh data volume: mounted into /docker-entrypoint-initdb.d/ (local dev only; docker-compose.yml)
#   - existing volume (dev and prod; initdb scripts never run again): piped in, with the password passed as an env var:
#       docker compose exec -T -e STRAPI_DB_PASSWORD=... postgres bash -s < infra/postgres/init-strapi.sh   (infra/vps/deploy-cms.sh does it)
#
# Isolation: the `strapi` role owns only the `strapi` database. It cannot connect to the app database (CONNECT is revoked from PUBLIC
# there, so the `registry` and `app` schemas are out of reach), has no superuser/createdb/createrole, and a connection cap.
# The only other role is the superuser (POSTGRES_USER), which is unaffected by the revoke.
set -euo pipefail

: "${STRAPI_DB_PASSWORD:?STRAPI_DB_PASSWORD not set}"
: "${POSTGRES_USER:?POSTGRES_USER not set}"
: "${POSTGRES_DB:?POSTGRES_DB not set}"

# The password goes in as a psql variable (quoted with :'name'), never interpolated into the shell command line.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  -v strapi_pw="$STRAPI_DB_PASSWORD" -v appdb="$POSTGRES_DB" <<'SQL'
SELECT format('CREATE ROLE strapi LOGIN PASSWORD %L', :'strapi_pw')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'strapi') \gexec

-- Also re-sets the password on every run, so rotating it is "change the secret, redeploy".
SELECT format('ALTER ROLE strapi WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 20 PASSWORD %L', :'strapi_pw') \gexec

SELECT 'CREATE DATABASE strapi OWNER strapi'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'strapi') \gexec

REVOKE ALL ON DATABASE strapi FROM PUBLIC;
GRANT ALL ON DATABASE strapi TO strapi;

-- Keep the CMS role out of the registry database.
SELECT format('REVOKE CONNECT ON DATABASE %I FROM PUBLIC', :'appdb') \gexec
SELECT format('REVOKE ALL ON DATABASE %I FROM strapi', :'appdb') \gexec
SQL
