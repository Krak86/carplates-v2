#!/usr/bin/env bash
# Builds infra/postgres (official Postgres + pgvector + PostGIS) and starts it on localhost:5432 for the integration / a11y jobs.
# A `services:` container cannot be built from a Dockerfile, so the jobs call this as their first step.
# `--build-only` stops after the image build (service-test.sh: Testcontainers starts its own container from it).
# POSTGRES_USER is a superuser, so the specs can CREATE DATABASE carplates_test and the migrations can CREATE EXTENSION vector / postgis.
set -euo pipefail
# shellcheck source=infra/ci/retry.sh
source "$(dirname "$0")/retry.sh"

IMAGE=carsua-postgres:ci
# Docker Hub 429s shared runner IPs (and a bad DOCKERHUB_TOKEN makes it worse: "too many failed login attempts"). Build FROM the
# AWS public mirror of the same official image first (same digest), and fall back to Docker Hub only if the mirror fails.
MIRROR="${DOCKER_MIRROR:-public.ecr.aws/docker}"
DOCKERFILE="$(mktemp)"
sed "s#^FROM #FROM $MIRROR/library/#" infra/postgres/Dockerfile >"$DOCKERFILE"
if ! docker build --tag "$IMAGE" --file "$DOCKERFILE" infra/postgres; then
  echo "mirror build failed; falling back to Docker Hub" >&2
  retry docker build --tag "$IMAGE" infra/postgres
fi
if [ "${1:-}" = "--build-only" ]; then exit 0; fi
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
