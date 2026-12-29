#!/usr/bin/env bash
# Partner portal (services/dotnet) deploy, run on the VPS by .github/workflows/deploy-partners.yml:  bash deploy-partners.sh <image-tag>
# Points PARTNERS_TAG at the new image, pulls it, recreates only the partners container and waits for its health check.
# Not blue/green: nothing depends on the portal, so a failed start only leaves /partners down.
# The health check (GET /healthz) proves the server is up, not that it reaches the api.
# Roll back by re-running an earlier successful deploy workflow run (its commit builds / reuses the older image tag).
set -euo pipefail

TAG="${1:?usage: deploy-partners.sh <image-tag>}"
[[ "$TAG" =~ ^[0-9a-f]{40}$ ]] || { echo "image tag must be a 40-character commit SHA" >&2; exit 1; }
. /opt/carsua/compose/lib.sh

set_env PARTNERS_TAG "$TAG"
pull_image partners
docker compose up -d --no-deps partners </dev/null
if wait_healthy partners; then
  echo "partners healthy"
  prune_images
  exit 0
fi
docker compose logs --tail 80 partners >&2 </dev/null
echo "partners did not become healthy (last status: $HEALTH_STATUS)" >&2
exit 1
