#!/bin/sh
# Testcontainers tests of the valuation image, run by infra/ci/service-test.sh from the `test` stage's WORKDIR.
set -eu
dotnet test --project tests/Carsua.Shared.Tests --configuration Release --no-build --filter-trait Category=Integration
