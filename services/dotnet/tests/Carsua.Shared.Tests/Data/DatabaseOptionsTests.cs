using Carsua.Shared.Data;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Npgsql;
using Xunit;

namespace Carsua.Shared.Tests.Data;

public sealed class DatabaseOptionsTests
{
    private const string Url = "postgres://reader:p%40ss@db.internal:6000/carplates";

    private static DatabaseOptions Load(params (string Key, string Value)[] env)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(env.ToDictionary(e => e.Key, e => (string?)e.Value))
            .Build();
        using var provider = new ServiceCollection()
            .AddSingleton<IConfiguration>(configuration)
            .AddCarsuaDatabase()
            .BuildServiceProvider();
        return provider.GetRequiredService<IOptions<DatabaseOptions>>().Value;
    }

    [Fact]
    public void ReadsTheApiVariableNames()
    {
        var connection = new NpgsqlConnectionStringBuilder(PostgresConnectionString.Build(Load(
            ("DATABASE_URL", Url), ("DB_POOL_MAX", "3"), ("DB_STATEMENT_TIMEOUT_MS", "1500"), ("DB_LOCK_TIMEOUT_MS", "0"))));

        Assert.Equal("db.internal", connection.Host);
        Assert.Equal(6000, connection.Port);
        Assert.Equal("p@ss", connection.Password);
        Assert.Equal(3, connection.MaxPoolSize);
        Assert.Equal(5, connection.Timeout);
        Assert.Equal(7, connection.CommandTimeout);
        Assert.Equal("-c statement_timeout=1500 -c idle_in_transaction_session_timeout=30000 -c lock_timeout=0", connection.Options);
    }

    [Theory]
    [InlineData("")]
    [InlineData("Host=db;Password=secret")]
    [InlineData("mysql://u:secret@db/x")]
    [InlineData("postgres://u:secret@db")]
    public void RefusesABadUrlWithoutEchoingIt(string url)
    {
        var error = Assert.Throws<OptionsValidationException>(() => Load(("DATABASE_URL", url)));

        Assert.Contains("DATABASE_URL", error.Message);
        Assert.DoesNotContain("secret", error.Message);
    }

    [Theory]
    [InlineData("DB_POOL_MAX", "0")]
    [InlineData("DB_STATEMENT_TIMEOUT_MS", "-1")]
    public void RefusesBadLimits(string key, string value) =>
        Assert.Throws<OptionsValidationException>(() => Load(("DATABASE_URL", Url), (key, value)));
}
