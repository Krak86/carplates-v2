#!/usr/bin/env bash
# Verifies the signed build provenance and the SBOM attestation of one image in GHCR (step 26).
# Inputs (env): GH_TOKEN, GITHUB_REPOSITORY, GITHUB_REPOSITORY_OWNER, IMAGE (e.g. carsua-api), TAG (optional 40-hex commit SHA;
# empty = newest SHA-tagged version). Needs `gh` (preinstalled on GitHub runners).
set -euo pipefail

OWNER="${GITHUB_REPOSITORY_OWNER,,}"
TAG="${TAG:-}"

if [ -n "${TAG}" ] && ! [[ "${TAG}" =~ ^[0-9a-f]{40}$ ]]; then
  echo "tag must be a full 40-character commit SHA (not a short SHA or an image digest): ${TAG}" >&2
  exit 1
fi

if [ -z "${TAG}" ]; then
  # Newest package version with a full-commit-SHA tag (attestation `sha256-*` tags are skipped).
  for scope in users orgs; do
    TAG="$(gh api --paginate "/${scope}/${OWNER}/packages/container/${IMAGE}/versions?per_page=30" \
      --jq '.[].metadata.container.tags[] | select(test("^[0-9a-f]{40}$"))' 2>/dev/null | head -n 1)" || true
    [ -n "${TAG}" ] && break
  done
fi
[ -n "${TAG}" ] || { echo "no SHA-tagged version of ${IMAGE} found" >&2; exit 1; }

REF="oci://ghcr.io/${OWNER}/${IMAGE}:${TAG}"
echo "Verifying ${REF}"

echo "--- build provenance (SLSA)"
gh attestation verify "${REF}" --repo "${GITHUB_REPOSITORY}"

echo "--- SBOM (SPDX)"
gh attestation verify "${REF}" --repo "${GITHUB_REPOSITORY}" --predicate-type https://spdx.dev/Document/v2.3

# Run summary (GITHUB_STEP_SUMMARY is unset when run by hand). Reached only when both checks passed (set -e).
printf '| image | commit | provenance (SLSA) | SBOM (SPDX) |\n| --- | --- | --- | --- |\n| `%s` | `%s` | verified | verified |\n' \
  "${IMAGE}" "${TAG::12}" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
