#!/usr/bin/env bash
# Decides whether the Playwright e2e steps of ci.yml's `integration` job run.
#   bash infra/ci/e2e-needed.sh
#
# Inputs (environment):
#   EVENT_NAME   github.event_name. Only `pull_request` can skip; `workflow_call` (deploy) always runs e2e, since deploy.yml's own
#                `changes` job already skips CI when no component changed.
#   BASE_SHA     github.event.pull_request.base.sha.
#   GITHUB_OUTPUT, GITHUB_STEP_SUMMARY   set by GitHub Actions.
# Output: `run=true|false` in $GITHUB_OUTPUT. A docs-only PR (only docs/, *.md, LICENSE) skips e2e; anything else, or any doubt, runs it.

set -euo pipefail

run=true
reason="not a pull request"

if [ "${EVENT_NAME:-}" = pull_request ] && [ -n "${BASE_SHA:-}" ]; then
  # The checkout is the PR merge commit at depth 1: fetch the base so the diff is exactly what the PR changes.
  if git fetch --no-tags --depth=1 origin "$BASE_SHA" && files=$(git diff --name-only "$BASE_SHA" HEAD); then
    if [ -n "$files" ] && ! printf '%s\n' "$files" | grep -Eqv '^(docs/|LICENSE$)|\.md$'; then
      run=false
      reason="docs-only change"
    else
      reason="code changed"
    fi
  else
    reason="could not diff against base, running to be safe"
  fi
fi

echo "e2e run=$run ($reason)"
echo "run=$run" >> "$GITHUB_OUTPUT"
echo "e2e: **$run** ($reason)" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
