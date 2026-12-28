#!/usr/bin/env bash
# WordPress demo site (wp.carsua.app) deploy, run on the VPS by .github/workflows/deploy-wp.yml:  bash deploy-wp.sh <git-sha> (the sha is not used)
# Starts `wp-db` and `wp` (no-ops while their compose definition is unchanged) and installs the partner plugin from the zip the workflow copied.
# The image tags are pinned in docker-compose.prod.yml, so there is no tag argument.
# Until somebody has run the install wizard (behind Cloudflare Access) there is no site to install a plugin into: the script then stops after the
# containers, and the next run activates it.
set -euo pipefail

. /opt/carsua/compose/lib.sh

PLUGIN_ZIP=/opt/carsua/wp-plugin/carsua.zip
for f in /opt/carsua/env/wp.env /opt/carsua/env/wp-db.env "$PLUGIN_ZIP"; do
  [ -s "$f" ] || { echo "$f is missing or empty: deploy-wp.yml writes it before this script runs" >&2; exit 1; }
done

for service in wp-db wp wp-cli; do
  pull_image "$service"
done

# start SERVICE: up, then wait for its health check (90 polls = 3 min: the first start initialises the database or copies WordPress).
start() {
  docker compose up -d --no-deps "$1" </dev/null
  wait_healthy "$1" 90 && return 0
  docker compose logs --tail 80 "$1" >&2 </dev/null
  echo "$1 did not become healthy (last status: $HEALTH_STATUS)" >&2
  exit 1
}
start wp-db
start wp

wp_cli() { docker compose run --rm --no-deps -T wp-cli wp "$@" </dev/null; }

# Also non-zero when WP-CLI cannot reach the database, and then says why on stderr.
if wp_cli core is-installed; then
  wp_cli plugin install /plugin/carsua.zip --force --activate
  wp_cli plugin list --name=carsua --fields=name,status,version
  echo "wp.carsua.app: plugin installed"
else
  echo "::notice::WordPress is not installed yet: run the install wizard at https://wp.carsua.app/wp-admin/install.php, then Deploy with components = wp"
fi
