#!/usr/bin/env bash
# Speech service deploy, run on the VPS by .github/workflows/deploy-asr.yml:  bash deploy-asr.sh <image-tag>
# Points ASR_TAG at the new image, pulls it, recreates only the asr container and waits for its health check.
# On failure ASR_TAG goes back to what it was: deploy-api.sh starts asr whenever the tag is not `unset`.
set -euo pipefail

TAG="${1:?usage: deploy-asr.sh <image-tag>}"
. /opt/carsua/compose/lib.sh

PREV="$(sed -n 's/^ASR_TAG=//p' .env)"
set_env ASR_TAG "$TAG"
if pull_image asr && docker compose up -d --no-deps asr </dev/null && wait_healthy asr; then
  echo "asr healthy"
  prune_images
  exit 0
fi
docker compose logs --tail 50 asr >&2 </dev/null || true
echo "asr did not become healthy" >&2
if [ "${PREV:-unset}" = unset ]; then
  docker compose rm --stop --force asr </dev/null || true
  set_env ASR_TAG unset
else
  echo "going back to $PREV" >&2
  set_env ASR_TAG "$PREV"
  docker compose up -d --no-deps asr </dev/null || true
fi
exit 1
