#!/usr/bin/env bash
# Sourced helper: `retry <cmd...>` re-runs a command up to 5 times with backoff.
# Docker Hub answers 429 to anonymous pulls from shared GitHub runner IPs; a short wait usually clears it.
retry() {
  local attempt delay=10
  for attempt in 1 2 3 4 5; do
    if "$@"; then return 0; fi
    echo "attempt $attempt failed: $*; retrying in ${delay}s" >&2
    sleep "$delay"
    delay=$((delay * 2))
  done
  "$@"
}
