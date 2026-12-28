#!/usr/bin/env bash
# Installs the pinned trivy release binary on a runner, checksum first. TRIVY_VERSION / TRIVY_SHA256 come from the workflow env.
set -euo pipefail

cd "$(mktemp -d)"
curl -fsSL --retry 5 --retry-delay 5 --retry-all-errors --connect-timeout 20 -o trivy.tgz "https://github.com/aquasecurity/trivy/releases/download/v${TRIVY_VERSION}/trivy_${TRIVY_VERSION}_Linux-64bit.tar.gz"
echo "${TRIVY_SHA256}  trivy.tgz" | sha256sum -c -
tar -xzf trivy.tgz trivy
sudo install trivy /usr/local/bin/trivy
