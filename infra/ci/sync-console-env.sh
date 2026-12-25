#!/usr/bin/env bash
# deploy-console.yml "Write the console env file": render /opt/carsua/env/console.env on the runner and push it to the VPS (mode 600).
# Run from the repo root after the ssh-setup action; every input arrives as an environment variable (see the step's env: block).
#   bash infra/ci/sync-console-env.sh
#
# The GitHub names carry the CONSOLE_ prefix (the site has its own GOOGLE_CLIENT_ID); the container names do not, except
# CONSOLE_SERVICE_TOKEN, because that is what apps/console/src/lib/env.ts reads. The mapping lives here and nowhere else.
# The URLs are not here: docker-compose.prod.yml sets API_URL, CMS_URL and BETTER_AUTH_URL.
set -euo pipefail

required=(CONSOLE_BETTER_AUTH_SECRET CONSOLE_GOOGLE_CLIENT_ID CONSOLE_GOOGLE_CLIENT_SECRET CONSOLE_SERVICE_TOKEN)

# The file is read by `docker compose` (env_file): whitespace, quotes, $ and # would be parsed, not taken literally.
check_chars() {
  [[ "${!1}" =~ [[:space:]\$\'\"\#\\] ]] && { echo "::error::$1 contains whitespace or one of \$ ' \" # \\ (not allowed in an env file value)"; exit 1; }
  return 0
}

for n in "${required[@]}"; do
  [ -n "${!n:-}" ] || { echo "::error::$n is missing (it must exist as an Environment production secret)"; exit 1; }
  check_chars "$n"
done
# Same minimum as env.ts. The container health check does not read these, so a short value would otherwise deploy "green".
for n in CONSOLE_BETTER_AUTH_SECRET CONSOLE_SERVICE_TOKEN; do
  value="${!n}"
  [ "${#value}" -ge 32 ] || { echo "::error::$n must be at least 32 characters"; exit 1; }
done
preview_token="${CONSOLE_CMS_PREVIEW_TOKEN:-}"
[ -z "$preview_token" ] || check_chars CONSOLE_CMS_PREVIEW_TOKEN

. infra/ci/lib.sh

{
  printf 'BETTER_AUTH_SECRET=%s\n' "$CONSOLE_BETTER_AUTH_SECRET"
  printf 'GOOGLE_CLIENT_ID=%s\n' "$CONSOLE_GOOGLE_CLIENT_ID"
  printf 'GOOGLE_CLIENT_SECRET=%s\n' "$CONSOLE_GOOGLE_CLIENT_SECRET"
  emit CONSOLE_SERVICE_TOKEN
  if [ -n "$preview_token" ]; then
    printf 'CMS_PREVIEW_TOKEN=%s\n' "$preview_token"
  fi
} > console.env
push_env console.env /opt/carsua/env/console.env
rm -f console.env
