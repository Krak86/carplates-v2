#!/usr/bin/env bash
# Deploy planner: decides which components (api, web, ingest, alpr, asr, cms, console, wp, partners) this run has to build and deploy.
# Run by the `changes` job of .github/workflows/deploy.yml on the GitHub runner, after a full-depth checkout:
#   bash infra/ci/detect-changes.sh
#
# Inputs (environment):
#   IMAGE_TAG    api rollback: an earlier image tag. Non-empty = plan the api switch only.
#   COMPONENTS   manual run: auto | all | api | web | ingest | alpr | asr | cms | console | wp | partners. Empty or `auto` = diff against the last good deploy.
#   GH_TOKEN     token for `gh api` (needs `actions: read`).
#   GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY   set by GitHub Actions.
#
# Outputs (appended to $GITHUB_OUTPUT, read by the later jobs as needs.changes.outputs.*):
#   api, web, ingest, alpr, asr, cms, console, wp, partners   "true" | "false"
#   any                      "true" when at least one component is planned (otherwise CI and every build/deploy job are skipped)
# Also writes a "Deploy plan" table to the run summary.

set -euo pipefail

IMAGE_TAG="${IMAGE_TAG:-}"
COMPONENTS="${COMPONENTS:-}"

api=false web=false ingest=false alpr=false asr=false cms=false console=false wp=false partners=false

# --- 1. Pick the mode -------------------------------------------------------------------------------------------------------------

if [ -n "$IMAGE_TAG" ]; then
  # Rollback: only the api blue/green switch runs (CI and builds are skipped in deploy.yml).
  api=true
  echo "mode: rollback of api to $IMAGE_TAG"

elif [ -n "$COMPONENTS" ] && [ "$COMPONENTS" != auto ]; then
  # Manual "Run workflow" with an explicit choice.
  echo "mode: manual ($COMPONENTS)"
  case "$COMPONENTS" in
    all) api=true web=true ingest=true alpr=true asr=true cms=true console=true wp=true partners=true ;;
    api) api=true ;;
    web) web=true ;;
    ingest) ingest=true ;;
    alpr) alpr=true ;;
    asr) asr=true ;;
    cms) cms=true ;;
    console) console=true ;;
    wp) wp=true ;;
    partners) partners=true ;;
    *) echo "::error::unknown components value '$COMPONENTS'"; exit 1 ;;
  esac

else
  # Auto (every push): diff against the last successful deploy.
  # Base = the last successful PUSH run of this workflow, not github.event.before: a failed or replaced run leaves its
  # components undeployed, and the next run must pick them up. No successful run yet (or the commit is gone): deploy all.
  base=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/deploy.yml/runs?branch=main&event=push&status=success&per_page=1" \
    --jq '.workflow_runs[0].head_sha // empty' || true)

  if [ -z "$base" ] || ! git cat-file -e "${base}^{commit}" 2>/dev/null; then
    echo "mode: auto, no usable base (last successful push run: '${base:-none}'): deploying everything"
    api=true web=true ingest=true alpr=true asr=true cms=true console=true wp=true partners=true
  else
    echo "mode: auto, diff ${base:0:8}..${GITHUB_SHA:0:8}"
    files=$(git diff --name-only "$base" "$GITHUB_SHA")
    printf '%s\n' "$files"

    # The ingest image ignores the release/version file (a web release bump must not redeploy ingest).
    ingest_files=$(printf '%s\n' "$files" | grep -v '^packages/shared/src/releases\.ts$' || true)

    # Editing the orchestrator itself redeploys everything.
    if grep -Eq '^\.github/workflows/deploy\.yml$' <<<"$files"; then
      api=true web=true ingest=true alpr=true asr=true cms=true console=true wp=true partners=true
    fi

    # Per-component path lists (the same lists the four workflows had as push filters).
    grep -Eq '^(apps/api/|packages/shared/|packages/db/|packages/ai/|infra/|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|\.github/actions/|\.github/workflows/deploy-api\.yml$)' <<<"$files" && api=true
    grep -Eq '^(apps/web/|apps/admin-ng/|apps/admin-vue/|packages/graphql/|packages/shared/|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|\.github/actions/|\.github/workflows/deploy-web\.yml$)' <<<"$files" && web=true
    grep -Eq '^(scripts/|apps/web/src/i18n/(ua|ru|en)\.json$|apps/web/public/ukraine-alarm-raions\.geojson$|packages/shared/|packages/db/|packages/ai/|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|infra/vps/(run-ingest|run-queued-job|ingest-status|container-status|deploy-ingest|lib)\.sh$|infra/vps/ingest\.cron$|infra/ci/lib\.sh$|\.github/actions/|\.github/workflows/deploy-ingest\.yml$)' <<<"$ingest_files" && ingest=true
    grep -Eq '^(services/alpr/|infra/vps/(deploy-alpr|lib)\.sh$|\.github/actions/|\.github/workflows/deploy-alpr\.yml$)' <<<"$files" && alpr=true
    grep -Eq '^(services/asr/|infra/vps/(deploy-asr|lib)\.sh$|\.github/actions/|\.github/workflows/deploy-asr\.yml$)' <<<"$files" && asr=true
    # The CMS image is apps/cms only (own npm lockfile, nothing from the pnpm workspace). The compose file is not listed (like alpr): a cms-only compose edit
    # needs a manual run with components=cms. init-strapi.sh is the SQL deploy-cms.sh runs.
    grep -Eq '^(apps/cms/|infra/vps/(deploy-cms|lib)\.sh$|infra/postgres/init-strapi\.sh$|infra/ci/(sync-cms-env|lib)\.sh$|\.github/actions/|\.github/workflows/deploy-cms\.yml$)' <<<"$files" && cms=true
    # The console image: apps/console + the shared packages from the pnpm workspace. As for alpr and cms, a compose-only edit needs a manual run.
    grep -Eq '^(apps/console/|packages/shared/|packages/graphql/|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|infra/vps/(deploy-console|lib)\.sh$|infra/ci/(sync-console-env|lib)\.sh$|\.github/actions/|\.github/workflows/deploy-console\.yml$)' <<<"$files" && console=true
    # The WordPress demo: the plugin, and the compose file too (unlike the others: the wordpress / mariadb pins live only there, so an image bump applies itself).
    grep -Eq '^(apps/wp-carsua/|infra/docker-compose\.prod\.yml$|infra/wp-mu-plugins/|infra/vps/(deploy-wp|lib)\.sh$|infra/ci/(sync-wp-env|lib)\.sh$|\.github/actions/|\.github/workflows/deploy-wp\.yml$)' <<<"$files" && wp=true
    # The partner portal image is services/dotnet only (the contracts and fixtures it copies are for its test stage). Compose-only edit: manual run.
    grep -Eq '^(services/dotnet/|infra/vps/(deploy-partners|lib)\.sh$|\.github/actions/|\.github/workflows/deploy-partners\.yml$)' <<<"$files" && partners=true
  fi
fi

# --- 2. Publish the plan ----------------------------------------------------------------------------------------------------------

any=false
if [ "$api" = true ] || [ "$web" = true ] || [ "$ingest" = true ] || [ "$alpr" = true ] || [ "$asr" = true ] || [ "$cms" = true ] || [ "$console" = true ] || [ "$wp" = true ] || [ "$partners" = true ]; then any=true; fi

{
  echo "api=$api"; echo "web=$web"; echo "ingest=$ingest"; echo "alpr=$alpr"; echo "asr=$asr"; echo "cms=$cms"; echo "console=$console"; echo "wp=$wp"; echo "partners=$partners"; echo "any=$any"
} >> "$GITHUB_OUTPUT"

{
  echo "### Deploy plan"
  echo "| api | web | ingest | alpr | asr | cms | console | wp | partners |"
  echo "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"
  echo "| $api | $web | $ingest | $alpr | $asr | $cms | $console | $wp | $partners |"
} >> "$GITHUB_STEP_SUMMARY"
