#!/usr/bin/env bash
# Installs Chromium + its OS libraries for Playwright on a GitHub-hosted Ubuntu runner.
# The runner image ships a packages.microsoft.com apt source that intermittently answers 403, which fails
# `apt-get update` inside `playwright install --with-deps`. Chromium's libraries come from the Ubuntu
# archive only, so drop the Microsoft sources first.
#
# Usage: install-playwright.sh [playwright command...]
# Without arguments it uses the pnpm e2e workspace; an app with its own npm lockfile passes `npx --no-install playwright`.
set -euo pipefail

sudo rm -f /etc/apt/sources.list.d/microsoft-prod.list /etc/apt/sources.list.d/microsoft-prod.sources \
  /etc/apt/sources.list.d/azure-cli.list /etc/apt/sources.list.d/azure-cli.sources

playwright=("$@")
if ((${#playwright[@]} == 0)); then
  playwright=(pnpm --filter @carplates/e2e exec playwright)
fi

"${playwright[@]}" install --with-deps chromium
