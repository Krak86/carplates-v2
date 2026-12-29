#!/bin/sh
# Testcontainers tests of the partners image, run by infra/ci/service-test.sh from the `test` stage's WORKDIR. They cover the
# Carsua.Shared data source: Carsua.Partners itself has no database access.
set -eu
dotnet test --project tests/Carsua.Partners.Tests --configuration Release --no-build --filter-trait Category=Integration
