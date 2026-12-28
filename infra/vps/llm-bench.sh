#!/usr/bin/env bash
# Speed check of the local chat model on the VPS (docs/local-llm-plan.md, session 2). Run by hand, not by any deploy:
#
#   bash llm-bench.sh prompts.jsonl           # the file of `pnpm ai:bakeoff` (one /v1/chat/completions body per line, stream: true)
#   MODEL=q4km bash llm-bench.sh prompts.jsonl # the older Q4_K_M file, for comparison
#   CPUS=3 MEM=5g bash llm-bench.sh prompts.jsonl
#   RAW=raw.sse bash llm-bench.sh one.jsonl   # also append the server's unparsed stream to a file (to debug an answer)
#
# Starts a temporary llama.cpp container with CPU and memory caps and no network at all (requests go through `docker exec`), replays
# the prompts one at a time, prints time to first word, tokens/s, available memory and the api's /healthz latency, then removes it.
# Production config is not touched. It leaves the model file in $BENCH_HOME/models (session 6 uses the same place) and the pulled image.
set -euo pipefail
export LC_ALL=C.UTF-8 # decimal point in $EPOCHREALTIME; grep -P needs a UTF-8 locale

IMAGE='ghcr.io/ggml-org/llama.cpp:server-b13741@sha256:f4f011fbe563d864a1cac994d9f12962c58ce6b2cc62eaf75da758a85e2fb6b2'
NAME=carsua-llm-bench
BENCH_HOME="${BENCH_HOME:-/opt/carsua}"
CPUS="${CPUS:-4}"
MEM="${MEM:-5g}"

case "${MODEL:-qat}" in
  # The pinned model: Google's quantization-aware build.
  qat)
    REPO=google/gemma-4-E2B-it-qat-q4_0-gguf
    REV=675cff42a74c774d6cb76f76d8eacb49b48c9b93
    FILE=gemma-4-E2B_q4_0-it.gguf
    SHA=fa401b55b07ee70a54c6dae3903c783a6e65064312529ea57175cb5f8dec6634
    ;;
  # Not pinned: on this server it dropped the space after a comma in 2 of 30 answers (qat: 0).
  q4km)
    REPO=lmstudio-community/gemma-4-E2B-it-GGUF
    REV=eed445ccfb8aef2e279df1a97e133baf06e443b4
    FILE=gemma-4-E2B-it-Q4_K_M.gguf
    SHA=71e6e8cb64a76da1a734fb8f6ba389d2784950d9902f5e87244fca0a15190c94
    ;;
  *)
    echo "MODEL must be 'qat' or 'q4km'" >&2
    exit 2
    ;;
esac

PROMPTS="${1:?usage: llm-bench.sh prompts.jsonl}"
[ -s "$PROMPTS" ] || { echo "no prompts in $PROMPTS" >&2; exit 2; }

if [ -n "$(docker ps -aq --filter "name=^${NAME}$" </dev/null)" ]; then
  echo "a container named $NAME already exists (another run?). Remove it with: docker rm -f $NAME" >&2
  exit 1
fi

# The running api colour, asked directly on its container address: the public vhost only accepts Cloudflare.
HEALTH_URL=''
for service in api-blue api-green; do
  cid="$(docker ps -q --filter "label=com.docker.compose.service=$service" --filter status=running </dev/null | head -n 1)"
  [ -n "$cid" ] || continue
  for ip in $(docker inspect --format '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' "$cid" </dev/null); do
    if curl -sf -o /dev/null -m 3 "http://$ip:3000/healthz"; then
      HEALTH_URL="http://$ip:3000/healthz"
      break 2
    fi
  done
done
[ -n "$HEALTH_URL" ] || { echo "no running api answered /healthz" >&2; exit 1; }

MODEL_PATH="$BENCH_HOME/models/$FILE"
mkdir -p "$BENCH_HOME/models"
if [ ! -f "$MODEL_PATH" ]; then
  echo "downloading $REPO/$FILE (about 3.4 GB, resumes if interrupted)"
  curl -fL --retry 3 -C - -o "$MODEL_PATH.part" "https://huggingface.co/$REPO/resolve/$REV/$FILE"
  mv "$MODEL_PATH.part" "$MODEL_PATH"
fi
echo "checking sha256"
echo "$SHA  $MODEL_PATH" | sha256sum -c --quiet - || { echo "wrong checksum: delete $MODEL_PATH and run again" >&2; exit 1; }
docker pull -q "$IMAGE" </dev/null >/dev/null

WORK="$(mktemp -d)"
SAMPLER=''
cleanup() {
  [ -z "$SAMPLER" ] || kill "$SAMPLER" 2>/dev/null || true
  docker rm -f "$NAME" </dev/null >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP

mem_available_mb() { awk '/^MemAvailable:/ { print int($2 / 1024) }' /proc/meminfo; }
health_sample() { curl -s -o /dev/null -m 10 -w '%{http_code} %{time_total}\n' "$HEALTH_URL" || true; }
# percentile P FILE: nearest-rank percentile of one number per line, "-" for an empty file.
percentile() { sort -n "$2" | awk -v p="$1" '{ a[NR] = $1 } END { if (!NR) { print "-"; exit } i = int(p * NR); if (i < p * NR) i++; print a[i] }'; }
health_ms() { awk '$1 == 200 { printf "%.0f\n", $2 * 1000 }' "$1"; }

echo "baseline: /healthz without the model (20 s)"
for _ in $(seq 1 20); do
  health_sample >>"$WORK/health.before"
  sleep 1
done
MEM_BEFORE="$(mem_available_mb)"
LOAD_BEFORE="$(cut -d' ' -f1-3 /proc/loadavg)"

echo "starting $NAME (cpus=$CPUS memory=$MEM)"
load_start=$EPOCHREALTIME
# --load-mode none: the model sits in ordinary memory, not in the page cache, so MemAvailable does not count it as free.
docker run -d --name "$NAME" --network none --cpus "$CPUS" --memory "$MEM" --memory-swap "$MEM" \
  --user "$(id -u):$(id -g)" --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges:true --pids-limit 256 \
  --log-driver local -v "$MODEL_PATH:/models/model.gguf:ro" "$IMAGE" \
  --model /models/model.gguf --ctx-size 4096 --parallel 1 --threads "$CPUS" --threads-batch "$CPUS" \
  --load-mode none --cache-ram 0 --offline --no-ui </dev/null >/dev/null

ready=''
for _ in $(seq 1 150); do
  if docker exec "$NAME" curl -sf -o /dev/null http://127.0.0.1:8080/health </dev/null 2>/dev/null; then
    ready=1
    break
  fi
  [ "$(docker inspect --format '{{.State.Running}}' "$NAME" </dev/null)" = true ] || break
  sleep 2
done
if [ -z "$ready" ]; then
  echo "the server did not become healthy:" >&2
  docker logs --tail 40 "$NAME" </dev/null >&2 || true
  exit 1
fi
LOAD_S="$(awk -v a="$load_start" -v b="$EPOCHREALTIME" 'BEGIN { printf "%.1f", b - a }')"

# Sampled while the prompts run: available memory and /healthz, every 2 s.
(
  trap - EXIT
  while :; do
    mem_available_mb >>"$WORK/mem"
    health_sample >>"$WORK/health.during"
    sleep 2
  done
) &
SAMPLER=$!

word_re='"content":"[^"]'
thought_re='"reasoning_content":"[^"]'
tps_re='"predicted_per_second":([0-9.]+)'
prompt_re='"prompt_n":([0-9]+)'
count=0 errors=0 thought=0 cut=0 glued=0
# A comma with a letter right after it: the model sometimes picks the token without the space.
glued_re=',[[:alpha:]]'

# ask BODY: sets FIRST and TOTAL (seconds), TPS, PROMPT_N, TEXT (as JSON-escaped) and FLAGS.
ask() {
  local line start first='' done_seen=''
  TPS='' PROMPT_N='' TEXT='' FLAGS=''
  start=$EPOCHREALTIME
  while IFS= read -r line; do
    if [[ $line =~ $word_re ]]; then
      [ -n "$first" ] || first=$EPOCHREALTIME
      TEXT+="$(grep -oP '"content":"\K(\\.|[^"\\])*' <<<"$line" || true)"
    fi
    [[ $line =~ $thought_re ]] && FLAGS+=' THOUGHT'
    [[ $line == *'"finish_reason":"length"'* ]] && FLAGS+=' CUT'
    [[ $line =~ $tps_re ]] && TPS="${BASH_REMATCH[1]}"
    [[ $line =~ $prompt_re ]] && PROMPT_N="${BASH_REMATCH[1]}"
    [[ $line == 'data: [DONE]'* ]] && done_seen=1
  done < <(docker exec -i "$NAME" curl -sSN --max-time 180 -H 'Content-Type: application/json' --data-binary @- \
    http://127.0.0.1:8080/v1/chat/completions <<<"$1" | tee -a "${RAW:-/dev/null}")
  TOTAL="$(awk -v a="$start" -v b="$EPOCHREALTIME" 'BEGIN { printf "%.1f", b - a }')"
  FIRST="$([ -z "$first" ] || awk -v a="$start" -v b="$first" 'BEGIN { printf "%.1f", b - a }')"
  [ -n "$done_seen" ] && [ -n "$first" ] || FLAGS+=' ERROR'
}

ask "$(head -n 1 "$PROMPTS")"
echo "model loaded in ${LOAD_S} s; warm-up (first prompt, not counted): first word ${FIRST:--} s, total ${TOTAL} s$FLAGS"

printf '\n%3s %10s %8s %8s %13s\n' '#' 'first word' total 'tok/s' 'prompt tokens'
while IFS= read -r body <&3 || [ -n "$body" ]; do
  [ -n "$body" ] || continue
  count=$((count + 1))
  ask "$body"
  printf '%3d %8s s %6s s %8s %13s%s\n' "$count" "${FIRST:--}" "$TOTAL" "${TPS:--}" "${PROMPT_N:--}" "$FLAGS"
  [[ $FLAGS == *ERROR* ]] && errors=$((errors + 1))
  [[ $FLAGS == *THOUGHT* ]] && thought=$((thought + 1))
  [[ $FLAGS == *CUT* ]] && cut=$((cut + 1))
  [[ $TEXT =~ $glued_re ]] && glued=$((glued + 1))
  [ -z "$FIRST" ] || echo "$FIRST" >>"$WORK/first"
  [ -z "$TPS" ] || echo "$TPS" >>"$WORK/tps"
  # A few answers, to see that the server's chat template gives sensible text.
  if [ "$count" = 1 ] || [ "$count" = 11 ] || [ "$count" = 21 ]; then printf '      answer: %s\n' "${TEXT:0:400}"; fi
  if [ "$(docker inspect --format '{{.State.Running}}' "$NAME" </dev/null)" != true ]; then
    echo "the container stopped (OOMKilled=$(docker inspect --format '{{.State.OOMKilled}}' "$NAME" </dev/null))" >&2
    errors=$((errors + 1))
    break
  fi
done 3<"$PROMPTS"

kill "$SAMPLER" 2>/dev/null || true
wait "$SAMPLER" 2>/dev/null || true
SAMPLER=''
container_mem="$(docker stats --no-stream --format '{{.MemUsage}}' "$NAME" </dev/null || echo -)"
touch "$WORK/first" "$WORK/tps" "$WORK/mem" "$WORK/health.during"
health_ms "$WORK/health.before" >"$WORK/ms.before"
health_ms "$WORK/health.during" >"$WORK/ms.during"
bad_health="$(awk '$1 != 200' "$WORK/health.during" | wc -l)"
median="$(percentile 0.5 "$WORK/first")"
p95="$(percentile 0.95 "$WORK/first")"
mem_min="$(sort -n "$WORK/mem" | head -n 1)"

verdict() { awk -v v="$1" -v limit="$3" -v op="$2" 'BEGIN { ok = v != "-" && v != "" && (op == "<=" ? v + 0 <= limit : v + 0 >= limit); print ok ? "PASS" : "FAIL" }'; }

cat <<EOF

== Result ($(date -u '+%Y-%m-%d %H:%M UTC'), $FILE, cpus=$CPUS memory=$MEM, load before: $LOAD_BEFORE)
prompts                 $count, errors $errors, with thinking $thought, cut off $cut (errors and thinking must be 0)
first word median       $median s  (<= 10)  $(verdict "$median" '<=' 10)
first word 95 %         $p95 s  (<= 15)  $(verdict "$p95" '<=' 15)
missing space           $glued of $count answers have a comma with no space after it
tokens/s median         $(percentile 0.5 "$WORK/tps")
memory available        before $MEM_BEFORE MB, lowest during $mem_min MB  (>= 2048)  $(verdict "$mem_min" '>=' 2048)
container memory        $container_mem
/healthz ms before      median $(percentile 0.5 "$WORK/ms.before"), 95 % $(percentile 0.95 "$WORK/ms.before")
/healthz ms during      median $(percentile 0.5 "$WORK/ms.during"), 95 % $(percentile 0.95 "$WORK/ms.during"), not 200: $bad_health
EOF
