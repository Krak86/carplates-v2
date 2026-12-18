#!/usr/bin/env bash
# Lints every tracked (or new, not git-ignored) *.sh in the repo with the settings in /.shellcheckrc.
# CI runs it on the runner's own shellcheck; locally it uses a shellcheck on PATH, else a pinned Docker image (matches the ubuntu-24.04 runner).
#   pnpm lint:sh
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
SHELLCHECK_IMAGE="koalaman/shellcheck:v0.9.0"

files=()
while IFS= read -r f; do files+=("$f"); done < <(git ls-files --cached --others --exclude-standard -- '*.sh')
[ "${#files[@]}" -gt 0 ] || { echo "shellcheck: no .sh files found" >&2; exit 1; }

if command -v shellcheck >/dev/null 2>&1; then
  shellcheck --severity=warning "${files[@]}"
else
  # MSYS_NO_PATHCONV + pwd -W: Git Bash on Windows would otherwise rewrite /mnt; on Linux pwd -W fails and falls back to pwd.
  MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W 2>/dev/null || pwd):/mnt" -w /mnt "$SHELLCHECK_IMAGE" --severity=warning "${files[@]}"
fi
echo "shellcheck: ${#files[@]} files OK"
