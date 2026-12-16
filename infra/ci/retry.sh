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

# `pull_image <ref> [mirror-ref]`: pull from the mirror and retag if given, else Docker Hub. A rejected login (401) on Docker Hub is
# retried anonymously, since anonymous pulls of public images work and a bad stored credential would otherwise fail every pull.
pull_image() {
  local image=$1 mirror=${2:-}
  if [ -n "$mirror" ] && docker pull "$mirror"; then
    docker tag "$mirror" "$image"
    return 0
  fi
  if ! docker pull "$image"; then
    echo "pull of $image failed; retrying without stored credentials" >&2
    docker logout >/dev/null 2>&1 || true
    retry docker pull "$image"
  fi
}
