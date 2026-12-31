#!/usr/bin/env bash
# Speed check of the speech service on the VPS (docs/voice-plan.md, session 6). Run by hand, not by any deploy:
#
#   bash asr-bench.sh uk.wav   # 16 kHz mono 16-bit WAV with real speech (services/asr/test/uk.wav will do)
#
# Repeats the clip to 5, 10 and 30 s and posts each three times from inside the running api container (asr has no published port),
# then prints the container's memory. Run it once on a quiet server and once while the chat model is answering.
set -euo pipefail

WAV="${1:?usage: asr-bench.sh speech.wav}"
[ -s "$WAV" ] || { echo "no such file: $WAV" >&2; exit 2; }

find_service() { docker ps -q --filter label=com.docker.compose.project=carsua --filter "label=com.docker.compose.service=$1" --filter status=running </dev/null | head -n 1; }

api="$(find_service api-blue)"
[ -n "$api" ] || api="$(find_service api-green)"
[ -n "$api" ] || { echo "no running api container" >&2; exit 1; }
asr="$(find_service asr)"
[ -n "$asr" ] || { echo "asr is not running" >&2; exit 1; }

# shellcheck disable=SC2016 # JavaScript, not shell expansions
JS='
const chunks = []
for await (const c of process.stdin) chunks.push(c)
const file = Buffer.concat(chunks)
const at = file.indexOf("data", 12)
const pcm = file.subarray(at + 8, at + 8 + file.readUInt32LE(at + 4))
for (const seconds of [5, 10, 30]) {
  const data = Buffer.alloc(seconds * 32000)
  for (let i = 0; i < data.length; i += pcm.length) pcm.copy(data, i)
  const head = Buffer.alloc(44)
  head.write("RIFF"); head.writeUInt32LE(36 + data.length, 4); head.write("WAVEfmt ", 8)
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22)
  head.writeUInt32LE(16000, 24); head.writeUInt32LE(32000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34)
  head.write("data", 36); head.writeUInt32LE(data.length, 40)
  const times = []
  let status
  for (let run = 0; run < 3; run++) {
    const start = performance.now()
    const res = await fetch("http://asr:8089/transcribe?lang=uk", { method: "POST", body: Buffer.concat([head, data]) })
    await res.text()
    status = res.status
    times.push(((performance.now() - start) / 1000).toFixed(2))
  }
  console.log(`${seconds} s clip: ${times.join(" / ")} s (HTTP ${status})`)
}
'
docker exec -i "$api" node --input-type=module -e "$JS" <"$WAV"
docker stats --no-stream --format '{{.Name}}: memory {{.MemUsage}}, cpu {{.CPUPerc}}' "$asr" </dev/null
