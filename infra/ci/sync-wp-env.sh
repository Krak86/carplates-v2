#!/usr/bin/env bash
# deploy-wp.yml "Write the WordPress env files": render /opt/carsua/env/wp.env and wp-db.env on the runner and push them to the VPS (mode 600).
# Run from the repo root after the ssh-setup action; every input arrives as an environment variable (see the step's env: block).
#   bash infra/ci/sync-wp-env.sh
#
# Two files so that the WordPress containers never see the database root password.
# MariaDB applies both passwords to an EMPTY volume only: rotating one also needs ALTER USER (docs/deploy.md "WordPress demo site").
set -euo pipefail

for n in WP_DB_PASSWORD WP_DB_ROOT_PASSWORD; do
  value="${!n:-}"
  [ -n "$value" ] || { echo "::error::$n is missing (it must exist as an Environment production secret)"; exit 1; }
  # The file is read by `docker compose` (env_file): whitespace, quotes, $ and # would be parsed, not taken literally.
  [[ "$value" =~ [[:space:]\$\'\"\#\\] ]] && { echo "::error::$n contains whitespace or one of \$ ' \" # \\ (not allowed in an env file value)"; exit 1; }
  [ "${#value}" -ge 24 ] || { echo "::error::$n must be at least 24 characters"; exit 1; }
done

. infra/ci/lib.sh

printf 'WORDPRESS_DB_PASSWORD=%s\n' "$WP_DB_PASSWORD" > wp.env
{
  printf 'MARIADB_PASSWORD=%s\n' "$WP_DB_PASSWORD"
  printf 'MARIADB_ROOT_PASSWORD=%s\n' "$WP_DB_ROOT_PASSWORD"
} > wp-db.env
push_env wp.env /opt/carsua/env/wp.env
push_env wp-db.env /opt/carsua/env/wp-db.env
rm -f wp.env wp-db.env
