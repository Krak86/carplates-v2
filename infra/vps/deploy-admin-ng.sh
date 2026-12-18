#!/usr/bin/env bash
# Angular admin deploy, run on the VPS by .github/workflows/deploy-web.yml:  bash deploy-admin-ng.sh <release-id>
# The new build was rsynced to /opt/carsua/admin-ng/releases/<release-id>. This atomically repoints `current` (Caddy serves it at /admin-ng/).
# Unlike the public web app it keeps no old chunks: an open admin tab that misses one just reloads. Keeps 5 releases for a manual rollback.
set -euo pipefail

REL="${1:?usage: deploy-admin-ng.sh <release-id>}"
cd /opt/carsua/admin-ng
[ -f "releases/$REL/index.html" ] || { echo "releases/$REL/index.html missing" >&2; exit 1; }

ln -sfn "releases/$REL" current.tmp
mv -T current.tmp current

ls -1dt releases/*/ | tail -n +6 | xargs -r rm -rf
echo "admin-ng live: $REL"
