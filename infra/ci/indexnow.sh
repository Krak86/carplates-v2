#!/usr/bin/env bash
# Ping IndexNow (Bing, Yandex, ...) with every URL in the sitemap (deploy-api.yml). Env: URL (public site URL). Run from the repo root.
# /sitemap.xml is an index, so each child sitemap is read in turn. One request carries up to 10,000 URLs: widening the catalog past that
# needs this split into several requests. Best-effort: every failure is a warning, never an error.
set -u
key=$(sed -n "s/.*INDEXNOW_KEY = '\([a-f0-9]*\)'.*/\1/p" apps/api/src/spa/seo/indexnow.ts)
host="${URL#https://}"
files=$(curl -fsS --max-time 20 "$URL/sitemap.xml" | sed -n 's|.*<loc>\([^<]*\)</loc>.*|\1|p') \
  || { echo "::warning::sitemap not reachable from the runner; skipping IndexNow"; exit 0; }
urls=$(for f in $files; do curl -fsS --max-time 30 "$f" | sed -n 's|.*<loc>\([^<]*\)</loc>.*|\1|p'; done | jq -R . | jq -s .) \
  || { echo "::warning::sitemap files not reachable from the runner; skipping IndexNow"; exit 0; }
echo "IndexNow: $(echo "$urls" | jq length) URL(s)"
jq -n --arg host "$host" --arg key "$key" --argjson urls "$urls" \
  '{host: $host, key: $key, keyLocation: ("https://" + $host + "/" + $key + ".txt"), urlList: $urls}' \
  | curl -fsS -X POST "https://api.indexnow.org/indexnow" -H "Content-Type: application/json; charset=utf-8" --data @- \
  || echo "::warning::IndexNow ping failed (best-effort)"
