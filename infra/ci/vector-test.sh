#!/usr/bin/env bash
# Vector redaction check: the generated VRL tests are up to date, and the Vector image passes them (docs/logs-plan.md).
set -euo pipefail
# shellcheck source=infra/ci/retry.sh
source "$(dirname "$0")/retry.sh"

IMAGE=timberio/vector:0.64.0-alpine
node infra/gen-vector-tests.mjs --check
pull_image "$IMAGE"
docker run --rm -v "$PWD/infra:/etc/vector:ro" "$IMAGE" test /etc/vector/vector.yaml
