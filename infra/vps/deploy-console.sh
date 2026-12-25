#!/usr/bin/env bash
# Admin console (apps/console) deploy, run on the VPS by .github/workflows/deploy-console.yml:  bash deploy-console.sh <image-tag>
# Points CONSOLE_TAG at the new image, pulls it, recreates only the console container and waits for its health check.
# Not blue/green: nothing depends on the console, so a failed start only leaves the console down.
# The health check (GET /sign-in) needs no env var, so it proves the server is up, not that sign-in works.
# Roll back by re-running an earlier successful deploy workflow run (its commit builds / reuses the older image tag).
set -euo pipefail

TAG="${1:?usage: deploy-console.sh <image-tag>}"
[[ "$TAG" =~ ^[0-9a-f]{40}$ ]] || { echo "image tag must be a 40-character commit SHA" >&2; exit 1; }
. /opt/carsua/compose/lib.sh

ENV_FILE=/opt/carsua/env/console.env
[ -s "$ENV_FILE" ] || { echo "$ENV_FILE is missing or empty: deploy-console.yml writes it before this script runs" >&2; exit 1; }

set_env CONSOLE_TAG "$TAG"
pull_image console
docker compose up -d --no-deps console </dev/null
if wait_healthy console; then
  echo "console healthy"
  prune_images
  exit 0
fi
docker compose logs --tail 80 console >&2 </dev/null
echo "console did not become healthy (last status: $HEALTH_STATUS)" >&2
exit 1
