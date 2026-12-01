#!/usr/bin/env bash
# Advisory public /healthz probe (deploy-api.yml). Env: URL (public site URL).
# Warns, never fails: Cloudflare Bot Fight Mode challenges GitHub runner IPs, and the blue/green step already checked the origin.
set -u
for _ in $(seq 1 3); do
  curl -fsS --max-time 10 "$URL/healthz" && exit 0
  sleep 5
done
echo "::warning::public /healthz not reachable from the runner (Cloudflare Bot Fight Mode challenges CI IPs); origin check already passed"
