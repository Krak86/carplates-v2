#!/usr/bin/env bash
# Creates or updates the ONE issue with the `pnpm ai:check` report (.github/workflows/ai-models.yml).
#
#   GH_TOKEN=... GH_REPO=owner/repo bash infra/ci/ai-check-issue.sh report.md
#
# The issue is found by its label, open or closed. A closed one is reopened only when the set of updates changed since it was
# closed (the fingerprint comment on the report's first line), so closing it silences the same candidates until there is news.
set -euo pipefail

REPORT="${1:?usage: ai-check-issue.sh report.md}"
[ -s "$REPORT" ] || { echo "empty report: $REPORT" >&2; exit 1; }
LABEL=ai-models
TITLE='AI model updates (weekly check)'

gh label create "$LABEL" --description 'Upstream updates of the pinned AI models' --color 5319e7 --force

number="$(gh issue list --label "$LABEL" --state all --limit 1 --json number --jq '.[0].number // empty')"
if [ -z "$number" ]; then
  gh issue create --title "$TITLE" --label "$LABEL" --body-file "$REPORT"
  exit 0
fi

state="$(gh issue view "$number" --json state --jq .state)"
old="$(gh issue view "$number" --json body --jq .body | tr -d '\r' | grep -o -m 1 'ai-check:[0-9a-f]*' || true)"
new="$(grep -o -m 1 'ai-check:[0-9a-f]*' "$REPORT")"
gh issue edit "$number" --body-file "$REPORT"
if [ "$state" = CLOSED ] && [ "$old" != "$new" ]; then
  gh issue reopen "$number" --comment 'The list of available updates changed.'
fi
