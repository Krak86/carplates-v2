#!/usr/bin/env bash
# Drains the manual job queue (registry.job_requests, filled by the admin UI "Run refresh" button through the `refreshDerived`
# GraphQL mutation):  run-queued-job.sh
# Called every minute by the deploy user's crontab under flock (infra/vps/ingest.cron), so two workers never overlap. Idle cost is one
# tiny query. Claims at most one request per call and runs it through run-ingest.sh, which logs it in registry.job_runs.
# Does NOT source lib.sh: that takes the deploy lock, and a long job would block deploys for its whole run.
set -euo pipefail

cd /opt/carsua/compose
export COMPOSE_FILE=docker-compose.prod.yml

# Jobs the queue may run: the same list as REQUESTABLE_JOBS (packages/shared/src/jobRequests.ts). Never run a name the table holds
# without checking it here first.
ALLOWED=" derived-refresh "

# sql QUERY: one statement through the postgres container, unaligned and tuples-only (no headers or row counts). -q matters: without it
# psql prints the command tag ("UPDATE 0") after an UPDATE ... RETURNING, so an empty queue would look like a claimed row.
sql() {
  docker compose exec -T postgres sh -c 'psql -q -U "$POSTGRES_USER" "$POSTGRES_DB" -tA -v ON_ERROR_STOP=1 -c "$1"' _ "$1" </dev/null
}

# flock guarantees a single worker, so a row still `running` here was cut off (host reboot, container stop): free its slot.
sql "UPDATE registry.job_requests SET status = 'failed', finished_at = now() WHERE status = 'running'" >/dev/null

# Claim the oldest queued row. SKIP LOCKED keeps a second claimer from waiting on the same row.
claimed="$(sql "UPDATE registry.job_requests SET status = 'running', claimed_at = now()
  WHERE id = (SELECT id FROM registry.job_requests WHERE status = 'queued' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
  RETURNING id || ' ' || job" | head -n 1)"
[ -n "$claimed" ] || exit 0

id="${claimed%% *}"
job="${claimed#* }"
[[ "$id" =~ ^[0-9]+$ ]] || { echo "queued job: unexpected id '$id'" >&2; exit 1; }
echo "$(date -u +%FT%TZ) queued job #$id: $job"

rc=0
if [[ "$ALLOWED" == *" $job "* ]]; then
  bash /opt/carsua/compose/run-ingest.sh "$job" || rc=$?
else
  echo "queued job #$id: '$job' is not allowed" >&2
  rc=2
fi

status="done"
[ "$rc" -eq 0 ] || status=failed
sql "UPDATE registry.job_requests SET status = '$status', finished_at = now() WHERE id = $id" >/dev/null
echo "$(date -u +%FT%TZ) queued job #$id: $status (exit $rc)"
exit "$rc"
