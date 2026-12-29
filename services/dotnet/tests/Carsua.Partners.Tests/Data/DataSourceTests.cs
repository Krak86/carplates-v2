using Carsua.Shared.Data;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Testcontainers.PostgreSql;
using Xunit;

namespace Carsua.Partners.Tests.Data;

[Trait("Category", "Integration")]
public sealed class DataSourceTests : IAsyncLifetime
{
    private readonly PostgreSqlContainer _postgres =
        new PostgreSqlBuilder(Environment.GetEnvironmentVariable("CARSUA_POSTGRES_IMAGE") ?? "carsua-postgres:ci").Build();

    public async ValueTask InitializeAsync() => await _postgres.StartAsync(TestContext.Current.CancellationToken);

    public ValueTask DisposeAsync() => _postgres.DisposeAsync();

    private ServiceProvider Provider(params (string Key, string Value)[] env)
    {
        var url = $"postgres://{PostgreSqlBuilder.DefaultUsername}:{PostgreSqlBuilder.DefaultPassword}"
            + $"@{_postgres.Hostname}:{_postgres.GetMappedPublicPort(PostgreSqlBuilder.PostgreSqlPort)}/{PostgreSqlBuilder.DefaultDatabase}";
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(env.Append(("DATABASE_URL", url)).ToDictionary(e => e.Item1, e => (string?)e.Item2))
            .Build();
        return new ServiceCollection()
            .AddLogging()
            .AddSingleton<IConfiguration>(configuration)
            .AddCarsuaDatabase()
            .BuildServiceProvider();
    }

    private static async Task<object?> ScalarAsync(NpgsqlDataSource database, string sql)
    {
        await using var command = database.CreateCommand(sql);
        return await command.ExecuteScalarAsync(TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task SessionsCarryTheLimits()
    {
        await using var provider = Provider();
        var database = provider.GetRequiredService<NpgsqlDataSource>();

        Assert.Equal("30s", await ScalarAsync(database, "show statement_timeout"));
        Assert.Equal("30s", await ScalarAsync(database, "show idle_in_transaction_session_timeout"));
        Assert.Equal("5s", await ScalarAsync(database, "show lock_timeout"));
    }

    [Fact]
    public async Task ASlowStatementIsCancelledByTheServer()
    {
        await using var provider = Provider(("DB_STATEMENT_TIMEOUT_MS", "200"));
        var database = provider.GetRequiredService<NpgsqlDataSource>();

        var error = await Assert.ThrowsAsync<PostgresException>(() => ScalarAsync(database, "select pg_sleep(3)"));

        Assert.Equal(PostgresErrorCodes.QueryCanceled, error.SqlState);
    }
}
