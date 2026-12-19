#!/usr/bin/env bash
# deploy-cms.yml "Write the CMS env file": render /opt/carsua/env/cms.env on the runner and push it to the VPS (mode 600).
# Run from the repo root after the ssh-setup action; every input arrives as an environment variable (see the step's env: block).
#   bash infra/ci/sync-cms-env.sh
#
# The GitHub names keep the STRAPI_ prefix (STRAPI_APP_KEYS, ...); the container names do not (APP_KEYS, ...), because that is what
# apps/cms/config/*.ts reads. The mapping lives here and nowhere else. CMS_R2_ENDPOINT is the existing R2_ENDPOINT secret (same account).
# All inputs are Environment `production` secrets / variables (docs/deploy.md "Strapi CMS media on R2", "Owner checklist for the CMS").
set -euo pipefail

required=(
  STRAPI_DB_PASSWORD STRAPI_APP_KEYS STRAPI_API_TOKEN_SALT STRAPI_ADMIN_JWT_SECRET STRAPI_TRANSFER_TOKEN_SALT STRAPI_JWT_SECRET
  STRAPI_ENCRYPTION_KEY CMS_R2_ACCESS_KEY_ID CMS_R2_SECRET_ACCESS_KEY CMS_R2_ENDPOINT CMS_R2_BUCKET CMS_R2_PUBLIC_URL
)
for n in "${required[@]}"; do
  [ -n "${!n:-}" ] || { echo "::error::$n is missing (it must exist as an Environment production secret or variable)"; exit 1; }
  # The file is read by `docker compose` (env_file): whitespace, quotes, $ and # would be parsed, not taken literally.
  [[ "${!n}" =~ [[:space:]\$\'\"\#\\] ]] && { echo "::error::$n contains whitespace or one of \$ ' \" # \\ (not allowed in an env file value)"; exit 1; }
done
# deploy-cms.sh feeds this value to the SQL script through a single-quoted export, so it must stay hex (openssl rand -hex 24).
[[ "$STRAPI_DB_PASSWORD" =~ ^[0-9a-f]{32,}$ ]] || { echo "::error::STRAPI_DB_PASSWORD must be hex (openssl rand -hex 24)"; exit 1; }
for n in CMS_R2_ENDPOINT CMS_R2_PUBLIC_URL; do
  [[ "${!n}" =~ ^https://[^/]+ ]] || { echo "::error::$n must be an https URL"; exit 1; }
done

# Optional (phase 5): the Cloudflare Pages deploy hook of the landing. A secret URL; when set, a publish / unpublish in the CMS
# rebuilds apps/landing (apps/cms publish-hooks, docs/deploy.md "Publish webhooks"). Unset = the hooks stay off. Same character rule.
hooks_url="${CMS_HOOK_PAGES_URL:-}"
if [ -n "$hooks_url" ]; then
  [[ "$hooks_url" =~ ^https://[^/]+/ ]] || { echo "::error::CMS_HOOK_PAGES_URL must be an https URL with a path"; exit 1; }
  [[ "$hooks_url" =~ [[:space:]\$\'\"\#\\] ]] && { echo "::error::CMS_HOOK_PAGES_URL contains whitespace or one of \$ ' \" # \\ (not allowed in an env file value)"; exit 1; }
fi

. infra/ci/lib.sh

{
  printf 'DATABASE_PASSWORD=%s\n' "$STRAPI_DB_PASSWORD"
  printf 'APP_KEYS=%s\n' "$STRAPI_APP_KEYS"
  printf 'API_TOKEN_SALT=%s\n' "$STRAPI_API_TOKEN_SALT"
  printf 'ADMIN_JWT_SECRET=%s\n' "$STRAPI_ADMIN_JWT_SECRET"
  printf 'TRANSFER_TOKEN_SALT=%s\n' "$STRAPI_TRANSFER_TOKEN_SALT"
  printf 'JWT_SECRET=%s\n' "$STRAPI_JWT_SECRET"
  printf 'ENCRYPTION_KEY=%s\n' "$STRAPI_ENCRYPTION_KEY"
  emit CMS_R2_ACCESS_KEY_ID CMS_R2_SECRET_ACCESS_KEY CMS_R2_ENDPOINT CMS_R2_BUCKET CMS_R2_PUBLIC_URL
  if [ -n "$hooks_url" ]; then
    printf 'CMS_PUBLISH_HOOKS=true\n'
    printf 'CMS_HOOK_PAGES_URL=%s\n' "$hooks_url"
  fi
} > cms.env
push_env cms.env /opt/carsua/env/cms.env
rm -f cms.env
