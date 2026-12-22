#!/usr/bin/env bash
# Vue admin deploy, run on the VPS by .github/workflows/deploy-web.yml:  bash deploy-admin-vue.sh <release-id>
# The new build was rsynced to /opt/carsua/admin-vue/releases/<release-id>. This atomically repoints `current` (Caddy serves it at /admin-vue/).
# Unlike the public web app it keeps no old chunks: an open admin tab that misses one just reloads. Keeps 5 releases for a manual rollback.
set -euo pipefail

REL="${1:?usage: deploy-admin-vue.sh <release-id>}"
cd /opt/carsua/admin-vue
[ -f "releases/$REL/index.html" ] || { echo "releases/$REL/index.html missing" >&2; exit 1; }

ln -sfn "releases/$REL" current.tmp
mv -T current.tmp current

ls -1dt releases/*/ | tail -n +6 | xargs -r rm -rf
echo "admin-vue live: $REL"
