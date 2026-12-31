#!/usr/bin/env bash
# Shared helpers for the VPS deploy scripts (deploy-api.sh, deploy-ingest.sh, deploy-alpr.sh, deploy-asr.sh, deploy-cms.sh, deploy-console.sh, deploy-wp.sh, deploy-partners.sh). Not run directly:
#   . /opt/carsua/compose/lib.sh
# The deploy workflows rsync it into /opt/carsua/compose/ before the script that sources it runs. The scripts themselves are piped
# into `bash -s`, so they cannot source a sibling file by relative path; hence the absolute path.
# Sourcing it enters the compose directory and selects the prod compose file.

cd /opt/carsua/compose
# One deploy at a time on this VPS: the api/ingest/alpr workflows have separate concurrency groups, so they can overlap, and one
# deploy's image prune or layer extraction racing another's pull makes containerd fail with "lease does not exist: not found".
# The lock fd lives as long as the deploy script, so it is released on exit (also on failure). Waits up to 15 min.
exec 9>/opt/carsua/deploy.lock
if ! flock -w 900 9; then
  echo "another deploy still holds /opt/carsua/deploy.lock after 15 min; holders:" >&2
  { fuser -v /opt/carsua/deploy.lock || lsof /opt/carsua/deploy.lock; } >&2 2>&1 || ps -eo pid,etime,args | grep -E 'deploy-|run-ingest|docker compose' | grep -v grep >&2 || true
  exit 1
fi
# A child that outlives the deploy script (a docker/compose helper left running, a hung ssh session) would inherit fd 9 and keep the
# lock after the script exits, blocking every later deploy. Every docker call therefore runs with fd 9 closed; exported so the
# bash scripts it launches (run-ingest.sh, backup.sh) get it too.
docker() { command docker "$@" 9>&-; }
export -f docker
export COMPOSE_FILE=docker-compose.prod.yml
touch .env
# docker-compose.prod.yml has no `latest` fallback and needs every tag to parse, so a tag that was never deployed gets a placeholder
# (an image tagged `unset` never exists: starting that service fails loudly instead of pulling whatever `latest` is).
for _k in API_TAG_BLUE API_TAG_GREEN ALPR_TAG ASR_TAG INGEST_TAG CMS_TAG CONSOLE_TAG PARTNERS_TAG; do grep -q "^${_k}=" .env || echo "${_k}=unset" >> .env; done
unset _k
# Redis runs as the deploy user so it can write the bind-mounted ../redisdata (created here, owned by deploy, never root).
mkdir -p ../redisdata
grep -q '^REDIS_UID=' .env || echo "REDIS_UID=$(id -u)" >> .env
# Same for Loki (../lokidata); Vector (root, to read Docker's log files) writes the daily archive into ../logs, which stays deploy-owned
# so backup.sh logs can delete old files. docker-compose.prod.yml needs LOKI_UID to parse, so every deploy script seeds it here.
mkdir -p ../lokidata ../logs
# Caddy bind-mounts ../admin-ng and ../admin-vue (static Angular / Vue admin); a missing dir would be created by Docker as root.
mkdir -p ../admin-ng/releases ../admin-vue/releases
# The wp-cli service bind-mounts ../wp-plugin (the plugin zip deploy-wp.yml copies there); same reason.
mkdir -p ../wp-plugin
# The api bind-mounts ../status (container-status.sh writes the file it reads); same reason.
mkdir -p ../status
# The llm service bind-mounts ../models (the local chat model, downloaded by deploy-api.sh); same reason.
mkdir -p ../models
grep -q '^LOKI_UID=' .env || echo "LOKI_UID=$(id -u)" >> .env

# set_env KEY VALUE: replace (or add) one line in compose/.env, which holds the image tags and the colour tags.
set_env() { { grep -v "^$1=" .env || true; echo "$1=$2"; } > .env.tmp && mv .env.tmp .env; }

# prune_images [KEEP]: drop old carsua images, keeping the KEEP newest tags per repository (default 3) plus anything a container
# (even a stopped one, like the idle blue/green colour = the rollback target) still uses: `docker rmi` refuses in-use images.
# Plain `docker image prune -f` only removes untagged layers; every deploy adds a new sha tag, so those piled up (~130 GB).
# Scoped to ghcr.io/*/carsua-*: postgres and caddy are never touched. `docker image ls` lists newest first. Never fails a deploy.
prune_images() {
  docker image prune -f >/dev/null </dev/null || true
  # xargs runs the real docker binary, not the wrapper above, so close fd 9 on xargs itself (children inherit it)
  # shellcheck disable=SC2033
  docker image ls --filter 'reference=ghcr.io/*/carsua-*' --format '{{.Repository}}:{{.Tag}}' </dev/null \
    | awk -F: -v keep="${1:-3}" '++n[$1] > keep' \
    | xargs -r docker rmi 9>&- >/dev/null 2>&1 || true
}

# pull_image SERVICE: docker compose pull with up to 3 attempts. containerd occasionally fails a layer commit ("lease does not exist",
# "rename … no such file"); clearing stale partial downloads and retrying normally succeeds. Returns 1 if every attempt fails.
pull_image() {
  local attempt
  for attempt in 1 2 3; do
    docker compose pull "$1" </dev/null && return 0
    [ "$attempt" = 3 ] && break
    echo "pull of $1 failed (attempt $attempt), retrying…" >&2
    docker image prune -f >/dev/null </dev/null || true
    sleep $((attempt * 10))
  done
  echo "image pull of $1 failed after 3 attempts" >&2
  return 1
}

# wait_healthy SERVICE [POLLS]: poll the container health check every 2 s, 45 times (~90 s) unless POLLS says otherwise. Returns 1 on timeout and leaves the last status in
# HEALTH_STATUS. </dev/null on every docker call: the callers are piped into `bash -s`, and a command reading stdin would eat the script.
wait_healthy() {
  local cid
  cid="$(docker compose ps -q "$1" </dev/null)"
  HEALTH_STATUS=none
  for _ in $(seq 1 "${2:-45}"); do
    HEALTH_STATUS="$(docker inspect --format '{{.State.Health.Status}}' "$cid" 2>/dev/null </dev/null || echo none)"
    [ "$HEALTH_STATUS" = healthy ] && return 0
    sleep 2
  done
  return 1
}
