# syntax=docker/dockerfile:1
# Carsua.Valuation (context: services/dotnet). Stages and the two-step test run: .claude/rules/dotnet.md "CI contract".
FROM mcr.microsoft.com/dotnet/sdk:10.0.405-noble@sha256:20ea3ff66cb468380b277c332b64cf816a385e44179a11f43fbd9385de4b0f60 AS restore
WORKDIR /src
ENV DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
COPY global.json Directory.Build.props Directory.Packages.props ./
COPY src/Carsua.Shared/Carsua.Shared.csproj src/Carsua.Shared/packages.lock.json src/Carsua.Shared/
COPY src/Carsua.Valuation/Carsua.Valuation.csproj src/Carsua.Valuation/packages.lock.json src/Carsua.Valuation/
# Into image layers, not a cache mount: the `test` stage runs again with `docker run`.
RUN dotnet restore src/Carsua.Valuation --locked-mode

FROM restore AS build
COPY src ./src
RUN dotnet publish src/Carsua.Valuation --configuration Release --no-restore --output /app

FROM restore AS test
COPY tests/Carsua.Shared.Tests/Carsua.Shared.Tests.csproj tests/Carsua.Shared.Tests/packages.lock.json tests/Carsua.Shared.Tests/
COPY tests/Carsua.Valuation.Tests/Carsua.Valuation.Tests.csproj tests/Carsua.Valuation.Tests/packages.lock.json tests/Carsua.Valuation.Tests/
RUN dotnet restore tests/Carsua.Shared.Tests --locked-mode && dotnet restore tests/Carsua.Valuation.Tests --locked-mode
COPY src ./src
COPY tests/Carsua.Shared.Tests tests/Carsua.Shared.Tests
COPY tests/Carsua.Valuation.Tests tests/Carsua.Valuation.Tests
COPY --from=fixtures log-lines.txt tests/Carsua.Shared.Tests/Fixtures/
COPY tests/Carsua.Valuation.Tests/integration-test.sh ./
RUN dotnet test --project tests/Carsua.Shared.Tests --configuration Release --no-restore --filter-not-trait Category=Integration \
  && dotnet test --project tests/Carsua.Valuation.Tests --configuration Release --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0.16-noble-chiseled@sha256:b0d2fb5222beaf8dd6501192a8cafbef42a04fcfcc72602ecd4c4e756aacc2fb AS runtime
WORKDIR /app
COPY --from=build /app .
# Diagnostics off: its socket and pipes would need a writable filesystem.
ENV ASPNETCORE_HTTP_PORTS=8080 DOTNET_EnableDiagnostics=0
USER $APP_UID
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 CMD ["dotnet", "Carsua.Valuation.dll", "--healthcheck"]
ENTRYPOINT ["dotnet", "Carsua.Valuation.dll"]
