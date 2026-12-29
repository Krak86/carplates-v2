#!/usr/bin/env bash
# Tests, builds and scans one Spring / .NET image (.claude/rules/java-spring.md and dotnet.md "CI contract"). No JDK or SDK on the runner.
#   bash infra/ci/service-test.sh <image> <context-dir> <dockerfile>
# 1. `test` stage via `docker build`: the daemon-free tests run in its RUN steps.
# 2. `docker run` of that stage with the Docker socket: `sh integration-test.sh` (from its WORKDIR) runs the Testcontainers tests, if the context has that script.
#    The socket gives the container the whole daemon, so this is for the throwaway CI runner and the developer's own machine only.
# 3. Runtime image (the Dockerfile's last stage), scanned with the severity gate of security-images.yml. Needs `trivy` on PATH.
set -euo pipefail

image=$1 context=$2 dockerfile=$3
# Tests read the contracts, migrations and shared fixtures from outside the build context: `COPY --from=contracts` /
# `--from=migrations` / `--from=fixtures`.
contexts=(
  --build-context contracts=contracts
  --build-context migrations=packages/db/migrations
  --build-context fixtures=packages/shared/src/__fixtures__
)

docker build "${contexts[@]}" --target test --file "$dockerfile" --tag "$image:test" "$context"

# An image without Testcontainers tests has no integration-test.sh: step 2 is skipped.
if [ -n "$(find "$context" -name integration-test.sh -print -quit)" ]; then
  # Testcontainers starts our own Postgres (infra/postgres), built here so that it pulls nothing.
  bash infra/ci/start-postgres.sh --build-only

  # Ryuk (the cleanup container) is off: the runner is discarded after the job, and it is one Docker Hub pull less.
  # MSYS_NO_PATHCONV keeps Git Bash on Windows from rewriting the socket path; Linux ignores it.
  MSYS_NO_PATHCONV=1 docker run --rm \
    --volume /var/run/docker.sock:/var/run/docker.sock \
    --add-host host.docker.internal:host-gateway \
    --env TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal \
    --env TESTCONTAINERS_RYUK_DISABLED=true \
    --env CARSUA_POSTGRES_IMAGE=carsua-postgres:ci \
    "$image:test" sh integration-test.sh
fi

docker build "${contexts[@]}" --file "$dockerfile" --tag "$image:ci" "$context"
trivy image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 --ignorefile .trivyignore.yaml "$image:ci"
