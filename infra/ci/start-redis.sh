#!/usr/bin/env bash
# Starts Redis on localhost:6379 for the integration job (redis-race.store.int.test.ts). Same image as infra/docker-compose.yml.
# Not a `services:` container: that pulls once with no real retry, and Docker Hub 429s anonymous pulls from shared runner IPs.
set -euo pipefail
# shellcheck source=infra/ci/retry.sh
source "$(dirname "$0")/retry.sh"

IMAGE=redis:8.12.2-alpine
pull_image "$IMAGE" "public.ecr.aws/docker/library/$IMAGE"
docker run --detach --name ci-redis --publish 6379:6379 "$IMAGE"

for _ in $(seq 1 30); do
  if docker exec ci-redis redis-cli ping 2>/dev/null | grep -q PONG; then
    echo "redis ready"
    exit 0
  fi
  sleep 1
done
docker logs ci-redis
echo "redis did not become ready in 30 s" >&2
exit 1
