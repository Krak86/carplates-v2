#!/usr/bin/env bash
# Builds infra/postgres (official Postgres + pgvector) and starts it on localhost:5432 for the integration / a11y jobs.
# A `services:` container cannot be built from a Dockerfile, so the jobs call this as their first step.
# POSTGRES_USER is a superuser, so the specs can CREATE DATABASE carplates_test and the migration can CREATE EXTENSION vector.
set -euo pipefail
# shellcheck source=infra/ci/retry.sh
source "$(dirname "$0")/retry.sh"

IMAGE=carsua-postgres:ci
retry docker build --tag "$IMAGE" infra/postgres
docker run --detach --name ci-postgres \
  --env POSTGRES_USER=carplates --env POSTGRES_PASSWORD=carplates \
  --publish 5432:5432 "$IMAGE"

for _ in $(seq 1 60); do
  if docker exec ci-postgres pg_isready -U carplates >/dev/null 2>&1; then
    echo "postgres ready"
    exit 0
  fi
  sleep 1
done
docker logs ci-postgres
echo "postgres did not become ready in 60 s" >&2
exit 1
