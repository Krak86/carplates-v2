#!/usr/bin/env bash
# deploy-api.yml "Write env files and origin certificate": render the env files on the runner and push them to the VPS.
# Run from the repo root after the ssh-setup action; every input arrives as an environment variable (see the step's env: block).
#   bash infra/ci/sync-env.sh
set -euo pipefail

: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD secret is missing}"
: "${AUTH_SECRET:?AUTH_SECRET secret is missing}"
: "${REDIS_PASSWORD:?REDIS_PASSWORD secret is missing}"
[[ "$REDIS_PASSWORD" =~ ^[0-9a-f]{32,}$ ]] || { echo "::error::REDIS_PASSWORD must be hex (openssl rand -hex 24): it goes into a URL"; exit 1; }
# A rollback must be a full commit SHA (the tag build-image pushed); nothing else reaches the shell below.
[[ "$IMAGE_TAG" =~ ^[0-9a-f]{40}$ ]] || { echo "::error::image_tag must be a 40-character commit SHA"; exit 1; }
GH_OWNER="${GITHUB_REPOSITORY_OWNER,,}" # the GHCR namespace, lowercased like build-image does

# emit (only non-empty values are written, so an unset optional feature stays "not configured" in env.ts) and push_env.
. infra/ci/lib.sh

{
  printf 'DATABASE_URL=postgres://carplates:%s@postgres:5432/carplates\n' "$POSTGRES_PASSWORD"
  printf 'REDIS_URL=redis://:%s@redis:6379\n' "$REDIS_PASSWORD"
  printf 'LOKI_URL=http://loki:3100\n' # admin Logs tab; Loki is internal-only (no published port)
  printf 'CMS_URL=http://cms:1337\n' # admin drafts proxy; the cms container is on the shared backend network (no Access, no CORS)
  printf 'GIT_SHA=%s\n' "$IMAGE_TAG"
  emit AUTH_SECRET PUBLIC_SITE_URL MAIL_TRANSPORT MAIL_FROM MAIL_REPLY_TO MAIL_FROM_NEWS DIGEST_ENABLED MAIL_QUEUE GRAPHQL_ENABLED RESEND_API_KEY CONTACT_TO SMTP_URL \
    GOOGLE_CLIENT_ID TELEGRAM_BOT_TOKEN TELEGRAM_BOT_USERNAME TURNSTILE_SITE_KEY TURNSTILE_SECRET_KEY \
    PLATE_RECOGNIZER_CLOUD_TOKEN PLATE_RECOGNIZER_CLOUD_ENABLED RIA_CHECK_ENABLED PIXABAY_API_KEY \
    CARAPIS_API_KEY MARKET_UA_ENABLED MARKET_SHOW_BUDGET PHOTO_VEHICLE_CHECK PHOTO_MODEL_GUESS ALARM_API_KEY CONSOLE_SERVICE_TOKEN CMS_DRAFTS_TOKEN CMS_STORY_CREATE_TOKEN \
    GEMINI_API_KEY GEMINI_CHAT_MODEL AI_DAILY_BUDGET AI_CHAT_MODE AI_CHAT_LOCAL_TIMEOUT_MS \
    POSTHOG_PERSONAL_API_KEY POSTHOG_PROJECT_ID POSTHOG_API_HOST CLOUDFLARE_API_TOKEN CLOUDFLARE_ZONE_ID SENTRY_DSN SENTRY_ORG_SLUG ENABLE_TELEMETRY ALPR_API_KEY \
    SHARES_R2_ENDPOINT SHARES_R2_BUCKET SHARES_R2_ACCESS_KEY_ID SHARES_R2_SECRET_ACCESS_KEY
} > api.env
emit ALPR_API_KEY > alpr.env
printf 'POSTGRES_USER=carplates\nPOSTGRES_PASSWORD=%s\nPOSTGRES_DB=carplates\n' "$POSTGRES_PASSWORD" > postgres.env

printf 'requirepass %s\n' "$REDIS_PASSWORD" > redis.conf
push_env api.env /opt/carsua/env/api.env
push_env redis.conf /opt/carsua/env/redis.conf
push_env postgres.env /opt/carsua/env/postgres.env
push_env alpr.env /opt/carsua/env/alpr.env
# GH_OWNER lives in compose/.env next to the colour tags; replace just that line (lib.sh was synced above).
ssh vps bash -s -- "$GH_OWNER" <<'REMOTE'
. /opt/carsua/compose/lib.sh
set_env GH_OWNER "$1"
REMOTE
if [ -n "$CF_ORIGIN_CERT" ] && [ -n "$CF_ORIGIN_KEY" ]; then
  printf '%s\n' "$CF_ORIGIN_CERT" | ssh vps 'umask 077; cat > /opt/carsua/env/certs/origin.pem'
  printf '%s\n' "$CF_ORIGIN_KEY" | ssh vps 'umask 077; cat > /opt/carsua/env/certs/origin.key'
fi
# Caddy mounts this as the Authenticated Origin Pulls trust pool (public cert only, the key stays with Cloudflare).
# The Caddyfile requires the file, so a missing secret must stop the deploy before Caddy reloads.
if [ -n "$CF_AOP_CERT" ]; then
  printf '%s\n' "$CF_AOP_CERT" | ssh vps 'umask 077; cat > /opt/carsua/env/certs/cf-aop.pem'
elif grep -q cf-aop.pem infra/Caddyfile; then
  echo '::error::Caddyfile references cf-aop.pem but secret CF_AOP_CERT is not set'; exit 1
fi
if [ -n "$R2_ACCESS_KEY_ID" ] && [ -n "$BACKUP_BUCKET" ]; then
  {
    printf 'RCLONE_CONFIG_R2_TYPE=s3\nRCLONE_CONFIG_R2_PROVIDER=Cloudflare\nRCLONE_CONFIG_R2_NO_CHECK_BUCKET=true\n'
    printf 'RCLONE_CONFIG_R2_ACCESS_KEY_ID=%s\nRCLONE_CONFIG_R2_SECRET_ACCESS_KEY=%s\nRCLONE_CONFIG_R2_ENDPOINT=%s\n' \
      "$R2_ACCESS_KEY_ID" "$R2_SECRET_ACCESS_KEY" "$R2_ENDPOINT"
    emit BACKUP_BUCKET HC_PING_BACKUP AGE_RECIPIENT
  } > backup.env
  # Deletion ledger (restore-replay-deletions.sh): the shares token, read + delete on deleted/ in the shares bucket.
  if [ -n "$SHARES_R2_ACCESS_KEY_ID" ] && [ -n "$SHARES_R2_SECRET_ACCESS_KEY" ]; then
    {
      printf 'RCLONE_CONFIG_LEDGER_TYPE=s3\nRCLONE_CONFIG_LEDGER_PROVIDER=Cloudflare\nRCLONE_CONFIG_LEDGER_NO_CHECK_BUCKET=true\n'
      printf 'RCLONE_CONFIG_LEDGER_ACCESS_KEY_ID=%s\nRCLONE_CONFIG_LEDGER_SECRET_ACCESS_KEY=%s\nRCLONE_CONFIG_LEDGER_ENDPOINT=%s\n' \
        "$SHARES_R2_ACCESS_KEY_ID" "$SHARES_R2_SECRET_ACCESS_KEY" "$R2_ENDPOINT"
      printf 'LEDGER_BUCKET=%s\n' "${SHARES_R2_BUCKET:-carsua-shares}"
    } >> backup.env
  fi
  push_env backup.env /opt/carsua/env/backup.env
fi
rm -f api.env alpr.env postgres.env redis.conf backup.env
