# syntax=docker/dockerfile:1
# Carsua.Partners (context: services/dotnet). Stages and the two-step test run: .claude/rules/dotnet.md "CI contract".
FROM mcr.microsoft.com/dotnet/sdk:10.0.405-noble@sha256:20ea3ff66cb468380b277c332b64cf816a385e44179a11f43fbd9385de4b0f60 AS restore
WORKDIR /src
ENV DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
COPY global.json Directory.Build.props Directory.Packages.props ./
COPY src/Carsua.Shared/Carsua.Shared.csproj src/Carsua.Shared/packages.lock.json src/Carsua.Shared/
COPY src/Carsua.Partners/Carsua.Partners.csproj src/Carsua.Partners/packages.lock.json src/Carsua.Partners/
# Into image layers, not a cache mount: the `test` stage runs again with `docker run`.
RUN dotnet restore src/Carsua.Partners --locked-mode

FROM restore AS build
COPY src ./src
RUN dotnet publish src/Carsua.Partners --configuration Release --no-restore --output /app
# The chiseled runtime has no shell: the key directory is made here and copied with its owner.
RUN mkdir /keys

FROM restore AS test
COPY tests/Carsua.Shared.Tests/Carsua.Shared.Tests.csproj tests/Carsua.Shared.Tests/packages.lock.json tests/Carsua.Shared.Tests/
COPY tests/Carsua.Partners.Tests/Carsua.Partners.Tests.csproj tests/Carsua.Partners.Tests/packages.lock.json tests/Carsua.Partners.Tests/
RUN dotnet restore tests/Carsua.Shared.Tests --locked-mode && dotnet restore tests/Carsua.Partners.Tests --locked-mode
COPY src ./src
COPY tests/Carsua.Shared.Tests tests/Carsua.Shared.Tests
COPY tests/Carsua.Partners.Tests tests/Carsua.Partners.Tests
COPY --from=fixtures log-lines.txt tests/Carsua.Shared.Tests/Fixtures/
COPY --from=contracts schemas/partner-key-*.json tests/Carsua.Partners.Tests/Fixtures/
COPY tests/Carsua.Partners.Tests/integration-test.sh ./
RUN dotnet test --project tests/Carsua.Shared.Tests --configuration Release --no-restore \
  && dotnet test --project tests/Carsua.Partners.Tests --configuration Release --no-restore --filter-not-trait Category=Integration

FROM mcr.microsoft.com/dotnet/aspnet:10.0.16-noble-chiseled-extra@sha256:d423e62cc92855b5bfcd0ddde7d03d11731d5e689ec82f7e93a1756302a400a8 AS runtime
WORKDIR /app
COPY --from=build /app .
# A new named volume mounted here takes this owner.
COPY --from=build --chown=$APP_UID:$APP_UID /keys /keys
# Diagnostics off: its socket and pipes would need a writable filesystem.
ENV ASPNETCORE_HTTP_PORTS=8080 DOTNET_EnableDiagnostics=0
USER $APP_UID
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 CMD ["dotnet", "Carsua.Partners.dll", "--healthcheck"]
ENTRYPOINT ["dotnet", "Carsua.Partners.dll"]
