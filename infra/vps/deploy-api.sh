#!/usr/bin/env bash
# Blue/green api deploy, run on the VPS by .github/workflows/deploy-api.yml:  bash deploy-api.sh <image-tag>
# Starts the idle colour with the new image, applies migrations, waits for it to be healthy, then stops the old colour.
# On any failure the old colour keeps serving (migrations must be backward compatible — see docs/deploy.md).
set -euo pipefail

TAG="${1:?usage: deploy-api.sh <image-tag>}"
. /opt/carsua/compose/lib.sh

is_running() { [ -n "$(docker compose ps --status running -q "$1")" ]; }

if is_running api-blue; then OLD=blue NEW=green; else OLD=green NEW=blue; fi
is_running "api-$OLD" || OLD=none
echo "deploy $TAG: active=$OLD -> new=$NEW"

set_env "API_TAG_${NEW^^}" "$TAG"
pull_image "api-$NEW"

# Stateful services first (no-ops when already up). `up -d` never recreates them unless their definition changed.
# Postgres is built on the host (infra/postgres/Dockerfile, layer-cached): a bumped base / extension version changes the tag in the compose file.
docker compose build postgres
docker compose up -d postgres redis alpr caddy loki vector
# A new Postgres image tag recreates the container: nothing below may run before it accepts connections again (5 min, to cover a
# crash recovery).
if ! wait_healthy postgres 150; then
  echo "postgres did not become healthy (status=$HEALTH_STATUS); keeping $OLD" >&2
  docker compose logs --tail 80 postgres </dev/null >&2 || true
  exit 1
fi
# Speech service: only once deploy-asr.sh has succeeded (before that there is no image). The api works without it.
grep -q '^ASR_TAG=unset$' .env || docker compose up -d asr </dev/null || echo "warn: asr did not start, voice input is off" >&2
# The api does not depend on Redis (it throttles per process without it), but start counting shared from the first request.
wait_healthy redis || echo "warn: redis is $HEALTH_STATUS, the new api throttles per process until it is up" >&2

# The workflow pipes this script into `bash -s`, so bash reads it from stdin: any command that also reads stdin eats the rest
# of the script and bash exits 0 early. Hence </dev/null on every docker call that could attach stdin.
echo "migrating…"
docker compose run --rm --no-deps -T "api-$NEW" node node_modules/@carplates/db/dist/migrate.js </dev/null

# One-off seed tables (3dtuning, oem-links, alarm-history): loads each seed CSV only while its table is empty; the MOT seed replaces the `mot_*` tables only when it holds more years than `mot_meta.years`. Never fails the deploy
# (the ingest image on the VPS may predate the seed files; deploy-ingest.yml runs the same step once its image is pulled).
echo "seeding empty one-off tables…"
bash ./run-ingest.sh seed-if-empty </dev/null || echo "warn: seed-if-empty failed (non-fatal)" >&2

docker compose up -d --no-deps "api-$NEW"
if ! wait_healthy "api-$NEW"; then
  echo "new api-$NEW did not become healthy (status=$HEALTH_STATUS); keeping $OLD" >&2
  docker compose logs --tail 80 "api-$NEW" >&2 || true
  docker compose stop "api-$NEW" || true
  exit 1
fi

# Smoke the new colour before the old one stops: /healthz must report "db":"up", plus one plate API call and one SPA meta page, run
# inside the container (no published port, no curl in the image). /healthz answers 200 even with the DB down (Docker liveness and
# Caddy keep the SPA up through a Postgres blip), so the container's healthy status alone cannot tell a broken DB config; the db
# flag can. Data-independent: an unknown plate must answer 404 (route + DB reachable); a 5xx or a page without og:title fails.
# The script arrives as a heredoc on the exec's stdin (the deploy script itself is piped, so no sibling file exists).
if ! docker compose exec -T "api-$NEW" node --input-type=module - 2>&1 <<'JS'
const base = `http://127.0.0.1:${process.env.PORT}`
const plate = 'AA0000AA'
const checks = [
  ['healthz db', '/healthz', (r) => r.status === 200 && r.body.includes('"db":"up"')],
  ['plate API', `/api/plate/${plate}`, (r) => r.status === 200 || r.status === 404],
  ['SPA meta', `/${plate}`, (r) => r.status === 200 && r.body.includes('og:title')]
]
let failed = false
for (const [name, path, ok] of checks) {
  try {
    const res = await fetch(base + path, { signal: AbortSignal.timeout(8000) })
    const r = { status: res.status, body: await res.text() }
    console.log(`smoke ${ok(r) ? 'ok' : 'FAIL'} ${name} ${path} -> ${r.status}`)
    if (!ok(r)) failed = true
  } catch (err) {
    console.log(`smoke FAIL ${name} ${path} -> ${err.message}`)
    failed = true
  }
}
process.exit(failed ? 1 : 0)
JS
then
  echo "smoke test failed on api-$NEW; keeping $OLD" >&2
  docker compose logs --tail 80 "api-$NEW" >&2 || true
  docker compose stop "api-$NEW" || true
  exit 1
fi

# Caddy sees the new upstream as healthy within ~2 s; give it time before dropping the old one.
sleep 6
[ "$OLD" = none ] || docker compose stop "api-$OLD"

# Pick up Caddyfile / maintenance.html changes (the files were rsynced with --inplace so the bind mounts see them).
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile >/dev/null </dev/null

# Local chat model (docs/local-llm-plan.md): runs in every AI_CHAT_MODE except `gemini`. After the switch, so a slow download never
# delays the api, and every failure only warns: the api answers without it (Gemini, or `unavailable` in `local` mode).
# The pin is the one of llm-bench.sh (the speed check); the file name is also in docker-compose.prod.yml.
LLM_REPO=google/gemma-4-E2B-it-qat-q4_0-gguf
LLM_REV=675cff42a74c774d6cb76f76d8eacb49b48c9b93
LLM_FILE=gemma-4-E2B_q4_0-it.gguf
LLM_SHA=fa401b55b07ee70a54c6dae3903c783a6e65064312529ea57175cb5f8dec6634

llm_model() {
  local path="../models/$LLM_FILE"
  chmod 755 ../models || return 1
  if [ -f "$path" ] && ! echo "$LLM_SHA  $path" | sha256sum -c --status -; then
    echo "llm: wrong checksum, downloading again" >&2
    rm -f "$path" || return 1
  fi
  if [ ! -f "$path" ]; then
    echo "llm: downloading $LLM_FILE (about 3.4 GB, resumes on the next deploy if interrupted)"
    curl -fsSL --retry 3 --max-time 900 -C - -o "$path.part" "https://huggingface.co/$LLM_REPO/resolve/$LLM_REV/$LLM_FILE" </dev/null || return 1
    echo "$LLM_SHA  $path.part" | sha256sum -c --status - || { rm -f "$path.part"; echo "llm: wrong checksum after the download" >&2; return 1; }
    mv "$path.part" "$path" || return 1
  fi
  chmod 644 "$path" # the container runs as another user
}

start_llm() {
  llm_model || return 1
  pull_image llm || return 1
  docker compose up -d --no-deps llm </dev/null || return 1
  wait_healthy llm 120
}

# The same values the api accepts (apps/api/src/env.ts); unset or anything else means `gemini`.
chat_mode="$(sed -n 's/^AI_CHAT_MODE=//p' ../env/api.env | tr -d '[:space:]')"
case "$chat_mode" in
  local | gemini_first | local_first)
    if start_llm; then
      echo "llm: healthy (AI_CHAT_MODE=$chat_mode)"
    else
      echo "llm: warn: not running (status=${HEALTH_STATUS:-none}), the api answers without the local model" >&2
      docker compose logs --tail 40 llm </dev/null >&2 || true
    fi
    ;;
  *)
    docker compose stop llm </dev/null || echo "llm: warn: could not stop it" >&2
    echo "llm: off (AI_CHAT_MODE is gemini)"
    ;;
esac

prune_images
echo "api-$NEW is live ($TAG)"
