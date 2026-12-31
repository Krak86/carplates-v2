#!/usr/bin/env bash
# State of the production containers, once a minute from the deploy user's crontab (infra/vps/ingest.cron):  container-status.sh
# Writes ../status/containers.json (read by the api for the admin Server tab; no container gets the Docker socket) and pings the
# healthchecks.io check in HC_PING_CONTAINERS (/opt/carsua/env/ingest.env; period 1 min, grace 5 min): success while all is well,
# /fail with the service names after FAIL_AFTER bad runs in a row, so a deploy does not alert. If Docker or this host is down, no ping
# arrives and the check alerts by itself.
# Does NOT source lib.sh: that takes the deploy lock. The CARSUA_* variables only exist to run it against a test project.
set -euo pipefail

ROOT="${CARSUA_ROOT:-/opt/carsua}"
PROJECT="${CARSUA_PROJECT:-carsua}"
STATUS_DIR="$ROOT/status"
FAIL_AFTER=3

# Long-running services that must be up. The api (two colours), asr (from its first deploy) and llm (switched by AI_CHAT_MODE) have their own rules below.
EXPECTED=(caddy postgres redis alpr cms console partners wp wp-db loki vector)

# env_value FILE KEY: one line of an env file, never sourced.
env_value() { [ -r "$1" ] && sed -n "s/^$2=//p" "$1" | tail -n 1 | tr -d '[:space:]' || true; }

ids="$(docker ps -aq --filter "label=com.docker.compose.project=$PROJECT" --filter label=com.docker.compose.oneoff=False)"

declare -A state health started restarts image details
# One JSON object per container, left open: stats and image facts are appended below.
INSPECT='{{index .Config.Labels "com.docker.compose.service"}}|{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{end}}|{{.State.StartedAt}}|{{.RestartCount}}|{{.Config.Image}}|{{.Name}}|{{.Image}}|'
INSPECT+='{"createdAt":{{json .Created}},"imageId":{{json .Image}},"user":{{json .Config.User}},"readOnly":{{.HostConfig.ReadonlyRootfs}},'
INSPECT+='"memLimitBytes":{{.HostConfig.Memory}},"nanoCpus":{{.HostConfig.NanoCPUs}},"exitCode":{{.State.ExitCode}},"oomKilled":{{.State.OOMKilled}},'
INSPECT+='"healthFailures":{{if .State.Health}}{{.State.Health.FailingStreak}}{{else}}0{{end}},'
INSPECT+='"networks":"{{range $name, $_ := .NetworkSettings.Networks}}{{$name}} {{end}}","ports":"{{range $port, $_ := .HostConfig.PortBindings}}{{$port}} {{end}}"'
if [ -n "$ids" ]; then
  # shellcheck disable=SC2086 # one argument per container id
  rows="$(docker inspect --format "$INSPECT" $ids)"
  # Usage numbers are a bonus: a slow or failing `docker stats` must not stop the status check.
  declare -A usage
  # shellcheck disable=SC2086
  stats="$(timeout 20 docker stats --no-stream --format '{{.Name}}|"cpu":"{{.CPUPerc}}","memory":"{{.MemUsage}}","memoryPercent":"{{.MemPerc}}","network":"{{.NetIO}}","disk":"{{.BlockIO}}","processes":"{{.PIDs}}"' $ids || true)"
  while IFS='|' read -r name fields; do
    [ -z "$name" ] || usage[$name]="$fields"
  done <<<"$stats"
  while IFS='|' read -r service s h at n img name image_id json; do
    state[$service]="$s" health[$service]="$h" started[$service]="$at" restarts[$service]="$n" image[$service]="$img"
    name="${name#/}"
    [ -z "${usage[$name]:-}" ] || json+=",${usage[$name]}"
    # The image name may point to a newer build than the one the container runs.
    if tagged="$(docker image inspect --format '{{.Id}}|{{.Created}}|{{.Size}}' "$img" 2>/dev/null)"; then
      IFS='|' read -r tag_id tag_created tag_size <<<"$tagged"
      if [ "$tag_id" = "$image_id" ]; then
        json+=",\"tagMoved\":false,\"imageCreatedAt\":\"$tag_created\",\"imageSizeBytes\":$tag_size"
      else
        json+=',"tagMoved":true'
      fi
    fi
    details[$service]="$json}"
  done <<<"$rows"
fi

# is_ok SERVICE: running and not unhealthy (`starting` is fine; a service without a health check only has to run).
is_ok() { [ "${state[$1]:-missing}" = running ] && [ "${health[$1]:-}" != unhealthy ]; }

entries=()
failing=()

# add SERVICE EXPECTED(true|false)
add() {
  local ok=false h=null at=null
  is_ok "$1" && ok=true
  [ -z "${health[$1]:-}" ] || h="\"${health[$1]}\""
  # Docker reports year 1 for a container that never started.
  case "${started[$1]:-}" in '' | 0001-*) ;; *) at="\"${started[$1]}\"" ;; esac
  entries+=("$(printf '{"service":"%s","image":"%s","state":"%s","health":%s,"startedAt":%s,"restarts":%s,"expected":%s,"ok":%s,"details":%s}' \
    "$1" "${image[$1]:-}" "${state[$1]:-missing}" "$h" "$at" "${restarts[$1]:-0}" "$2" "$ok" "${details[$1]:-null}")")
  [ "$2" = false ] || [ "$ok" = true ] || failing+=("$1")
}

# api: one healthy colour is enough, and then a stopped colour is only the rollback target.
api_ok=false
for colour in api-blue api-green; do
  ! is_ok "$colour" || api_ok=true
done
if [ -z "${state[api-blue]:-}" ] && [ -z "${state[api-green]:-}" ]; then
  add api true
else
  for colour in api-blue api-green; do
    [ -n "${state[$colour]:-}" ] || continue
    expected=true
    [ "$api_ok" = false ] || [ "${state[$colour]}" = running ] || expected=false
    add "$colour" "$expected"
  done
fi

for service in "${EXPECTED[@]}"; do add "$service" true; done

# asr has no image until deploy-asr.sh succeeded once.
case "$(env_value "$ROOT/compose/.env" ASR_TAG)" in
  '' | unset) [ -z "${state[asr]:-}" ] || add asr false ;;
  *) add asr true ;;
esac

# The same modes as deploy-api.sh; anything else keeps the local model stopped.
case "$(env_value "$ROOT/env/api.env" AI_CHAT_MODE)" in
  local | gemini_first | local_first) add llm true ;;
  *) [ -z "${state[llm]:-}" ] || add llm false ;;
esac

all_ok=true
[ "${#failing[@]}" -eq 0 ] || all_ok=false

mkdir -p "$STATUS_DIR"
chmod 755 "$STATUS_DIR"
tmp="$STATUS_DIR/containers.json.tmp"
(
  IFS=,
  printf '{"checkedAt":"%s","ok":%s,"services":[%s]}\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$all_ok" "${entries[*]}"
) >"$tmp"
chmod 644 "$tmp" # the api runs as another user
mv "$tmp" "$STATUS_DIR/containers.json"

url="$(env_value "$ROOT/env/ingest.env" HC_PING_CONTAINERS)"
# ping SUFFIX BODY: a monitoring outage must not fail the run.
ping_check() { [ -z "$url" ] || curl -fsS -m 10 --retry 2 --data-raw "$2" "$url$1" >/dev/null 2>&1 || true; }

counter="$STATUS_DIR/failures"
if [ "$all_ok" = true ]; then
  rm -f "$counter"
  ping_check "" "all ${#entries[@]} containers ok"
else
  count=$(($(cat "$counter" 2>/dev/null || echo 0) + 1))
  echo "$count" >"$counter"
  if [ "$count" -ge "$FAIL_AFTER" ]; then
    echo "$(date -u +%FT%TZ) containers failing for $count runs: ${failing[*]}"
    ping_check /fail "failing: ${failing[*]}"
  fi
fi
