#!/usr/bin/env bash
# Off-box backups to an S3-compatible bucket (Cloudflare R2 free tier). Run on the VPS by cron (installed by bootstrap.sh):
#   backup.sh nightly   03:30 — `app` tables (users, sessions, settings…) + the registry tables that cannot be rebuilt,
#                       then the whole CMS database `strapi` (all Strapi content; own prefix `strapi/`, skipped until the CMS was deployed once)
#   backup.sh full      after each monthly ingest (manual until ingest-cron exists) — whole DB minus the `app` schema (account data lives only in the 14-day nightlies), keeps the newest 2
#   backup.sh archive   mirrors /opt/carsua/archive (data.gov.ua source ZIPs) to the bucket
#   backup.sh logs      03:50 — yesterday's and older Vector log archives (/opt/carsua/logs/*.ndjson.gz) to the separate Backblaze B2 bucket
# Everything else in the DB is rebuildable from the source ZIPs or the committed seed CSVs (PLAN.md "Backup policy").
# Config: /opt/carsua/env/backup.env  →  RCLONE_CONFIG_R2_{TYPE,PROVIDER,NO_CHECK_BUCKET,ACCESS_KEY_ID,SECRET_ACCESS_KEY,ENDPOINT}, BACKUP_BUCKET,
#         optional HC_PING_BACKUP (healthchecks.io ping URL), AGE_RECIPIENT (age public key "age1…": nightly/full dumps are encrypted to it,
#         the private key stays offline; unset = plaintext + a warning). Dumps become *.dump.age: decrypt with `age -d -i key.txt`.
#         R2 bucket lock rules on nightly/ and full/ make the dumps immutable; the retention deletes below then fail until a dump
#         ages out, which is expected (tolerated, retried next run). docs/deploy.md "Encrypted, immutable backups".
# Mode `logs` uses its own file instead: /opt/carsua/env/logs-archive.env  →  RCLONE_CONFIG_B2_{TYPE,ACCOUNT,KEY,ENDPOINT…}, LOGS_BUCKET,
#         optional HC_PING_LOGS. The B2 key is write-only (writeFiles + listBuckets) and never lives in backup.env.
set -euo pipefail

MODE="${1:?usage: backup.sh nightly|full|archive|logs}"
if [ "$MODE" = logs ]; then
  ENV_FILE=/opt/carsua/env/logs-archive.env
  # Deploys work before B2 is set up: no credentials yet = skip, not fail.
  [ -r "$ENV_FILE" ] || { echo "warn: $ENV_FILE missing, skipping the logs archive" >&2; exit 0; }
else
  ENV_FILE=/opt/carsua/env/backup.env
fi
set -a
# shellcheck disable=SC1091
. "$ENV_FILE"
set +a

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
STAGE=/opt/carsua/backups
PG="docker compose -f /opt/carsua/compose/docker-compose.prod.yml exec -T postgres"
HC_URL="${HC_PING_BACKUP:-}"
[ "$MODE" != logs ] || HC_URL="${HC_PING_LOGS:-}"
ping() { [ -z "$HC_URL" ] || curl -fsS -m 10 --retry 3 "$HC_URL$1" >/dev/null 2>&1 || true; }
trap 'ping /fail' ERR
ping /start

# Encrypts stdin to AGE_RECIPIENT (suffix `.age`), or passes it through with a warning when no key is configured.
SUFFIX=""
encrypt() { if [ -n "${AGE_RECIPIENT:-}" ]; then age -r "$AGE_RECIPIENT"; else cat; fi; }
if [ -n "${AGE_RECIPIENT:-}" ]; then SUFFIX=".age"; else echo "warn: AGE_RECIPIENT unset, uploading UNENCRYPTED dumps" >&2; fi

# Tables that exist only in this database (feeds roll over / history is ours); kept in the nightly dump.
IRREPLACEABLE=(wanted_vehicles wanted_plates news_items social_posts owner_posts missed_lookups ingested_resources)

case "$MODE" in
  nightly)
    # Not --schema=app: pg_dump ignores -n/--schema once any -t is given, which would silently drop every app table.
    args=(-t "'app.*'")
    for t in "${IRREPLACEABLE[@]}"; do args+=(-t "registry.$t"); done
    f="$STAGE/nightly-$STAMP.dump$SUFFIX"
    $PG sh -c 'pg_dump -Fc -Z 6 -U "$POSTGRES_USER" "$POSTGRES_DB" '"${args[*]}" | encrypt > "$f"
    rclone copyto "$f" "R2:$BACKUP_BUCKET/nightly/$(basename "$f")"
    rclone delete "R2:$BACKUP_BUCKET/nightly" --min-age 14d || echo "warn: some old nightlies are locked, retry next run" >&2
    rm -f "$f"

    # CMS content: DB `strapi` (articles, FAQ, roles, API token hashes, media metadata; the media files themselves live in R2). Nothing else can rebuild
    # it, so it gets the same encrypt + upload + 14-day retention as the nightly. Dumped as the superuser like the dumps above (no extra
    # secret on the host); the `strapi` role stays confined to its own DB. The database only exists after the first deploy-cms.sh run, so before that
    # this is a no-op instead of a failed nightly. A dump failure after that is a real failure (set -e, /fail ping). Immutability: add an R2 bucket
    # lock rule on the `strapi/` prefix like nightly/ and full/ (docs/deploy.md "Encrypted, immutable dumps"); until then the retention below deletes freely.
    # (Captured first: `grep -q` in a pipe can exit early and fail the pipeline under pipefail.)
    databases="$($PG sh -c 'psql -U "$POSTGRES_USER" -d postgres -Atc "SELECT datname FROM pg_database"')"
    if grep -qx strapi <<<"$databases"; then
      f="$STAGE/strapi-$STAMP.dump$SUFFIX"
      $PG sh -c 'pg_dump -Fc -Z 6 -U "$POSTGRES_USER" strapi' | encrypt > "$f"
      rclone copyto "$f" "R2:$BACKUP_BUCKET/strapi/$(basename "$f")"
      rclone delete "R2:$BACKUP_BUCKET/strapi" --min-age 14d || echo "warn: some old strapi dumps are locked, retry next run" >&2
      rm -f "$f"
    else
      echo "skip: database strapi does not exist yet (the CMS was never deployed)"
    fi
    ;;
  full)
    f="$STAGE/full-$STAMP.dump$SUFFIX"
    $PG sh -c 'pg_dump -Fc -Z 6 --exclude-schema=app -U "$POSTGRES_USER" "$POSTGRES_DB"' | encrypt > "$f"
    rclone copyto "$f" "R2:$BACKUP_BUCKET/full/$(basename "$f")"
    # keep the 2 newest full dumps (lexical = chronological thanks to the UTC stamp)
    rclone lsf "R2:$BACKUP_BUCKET/full" | sort | head -n -2 | while read -r old; do rclone deletefile "R2:$BACKUP_BUCKET/full/$old" || echo "warn: $old is locked, retry next run" >&2; done
    rm -f "$f"
    ;;
  archive)
    rclone copy /opt/carsua/archive "R2:$BACKUP_BUCKET/archive"
    ;;
  logs)
    : "${LOGS_BUCKET:?LOGS_BUCKET missing in logs-archive.env}"
    # Today's file is still being appended to: upload everything except it. The B2 key is write-only (no listFiles, no delete),
    # so rclone cannot list the bucket: --no-check-dest skips the listing and a local .sent/ marker makes reruns a no-op.
    # A failure stops here (set -e), so no marker is written and nothing local is removed unsent.
    today="$(date -u +%F).ndjson.gz"
    mkdir -p /opt/carsua/logs/.sent
    for f in /opt/carsua/logs/*.ndjson.gz; do
      [ -e "$f" ] || continue
      name="$(basename "$f")"
      [ "$name" = "$today" ] && continue
      [ -e "/opt/carsua/logs/.sent/$name" ] && continue
      rclone copyto "$f" "B2:$LOGS_BUCKET/$name" --no-check-dest
      touch "/opt/carsua/logs/.sent/$name"
    done
    # Only sent files older than 3 days are removed locally.
    find /opt/carsua/logs -maxdepth 1 -name '*.ndjson.gz' -mtime +3 | while read -r f; do
      [ -e "/opt/carsua/logs/.sent/$(basename "$f")" ] && rm -f "$f"
    done
    find /opt/carsua/logs/.sent -type f -mtime +30 -delete
    ;;
  *)
    echo "unknown mode: $MODE" >&2
    exit 2
    ;;
esac

ping ""
echo "backup $MODE ok ($STAMP)"
