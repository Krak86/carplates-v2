#!/usr/bin/env bash
# CMS (Strapi) deploy, run on the VPS by .github/workflows/deploy-cms.yml:  bash deploy-cms.sh <image-tag>
# 1. Creates (or re-syncs) DB `strapi` + role `strapi` by piping postgres/init-strapi.sh into the running Postgres container. The prod data
#    volume already exists, so the initdb hook never runs here; the script is idempotent and also re-applies the password on every run
#    (rotating it = change the secret, redeploy).
# 2. Points CMS_TAG at the new image, pulls it, recreates only the cms container and waits for its health check.
# Not blue/green: nothing depends on the CMS (the api and the web app never call it), so a failed start only leaves the CMS down.
# Roll back by re-running an earlier successful deploy workflow run (its commit builds / reuses the older image tag).
set -euo pipefail

TAG="${1:?usage: deploy-cms.sh <image-tag>}"
[[ "$TAG" =~ ^[0-9a-f]{40}$ ]] || { echo "image tag must be a 40-character commit SHA" >&2; exit 1; }
. /opt/carsua/compose/lib.sh

ENV_FILE=/opt/carsua/env/cms.env
[ -s "$ENV_FILE" ] || { echo "$ENV_FILE is missing or empty: deploy-cms.yml writes it before this script runs" >&2; exit 1; }

# The role password is the same value the CMS connects with. It is read from the env file and fed to the SQL script through the pipe
# (stdin), never on a command line, so it does not show up in `ps` or `docker inspect`. `openssl rand -hex 24` = lowercase hex, which is
# also what makes the single-quoted export below safe.
pw="$(sed -n 's/^DATABASE_PASSWORD=//p' "$ENV_FILE")"
[[ "$pw" =~ ^[0-9a-f]{32,}$ ]] || { echo "DATABASE_PASSWORD in $ENV_FILE must be hex (openssl rand -hex 24)" >&2; exit 1; }
[ -f postgres/init-strapi.sh ] || { echo "postgres/init-strapi.sh missing: deploy-cms.yml rsyncs it first" >&2; exit 1; }
{ printf "export STRAPI_DB_PASSWORD='%s'\n" "$pw"; cat postgres/init-strapi.sh; } | docker compose exec -T postgres bash -s
unset pw

set_env CMS_TAG "$TAG"
pull_image cms
docker compose up -d --no-deps cms </dev/null
# A first boot on an empty database creates every Strapi table, which takes longer than an api start: wait up to ~3 min.
if wait_healthy cms 90; then
  echo "cms healthy"
  prune_images
  exit 0
fi
docker compose logs --tail 80 cms >&2 </dev/null
echo "cms did not become healthy (last status: $HEALTH_STATUS)" >&2
exit 1
