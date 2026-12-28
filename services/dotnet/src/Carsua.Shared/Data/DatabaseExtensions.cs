using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Npgsql;

namespace Carsua.Shared.Data;

public static class DatabaseExtensions
{
    /// <summary>A validated <see cref="NpgsqlDataSource"/>. Nothing connects until the first query.</summary>
    public static IServiceCollection AddCarsuaDatabase(this IServiceCollection services)
    {
        // The messages name the variable and never its value: a startup failure is printed outside the redacting logger.
        services.AddOptions<DatabaseOptions>()
            .Configure<IConfiguration>((options, configuration) => configuration.Bind(options))
            .Validate(o => PostgresConnectionString.IsValidUrl(o.Url), "DATABASE_URL must be postgres://user:password@host:port/database")
            .Validate(o => o.PoolMax > 0, "DB_POOL_MAX must be positive")
            .Validate(
                o => o is { ConnectTimeoutMs: >= 0 and <= 1_024_000, IdleTimeoutMs: >= 0, StatementTimeoutMs: >= 0, IdleInTransactionTimeoutMs: >= 0, LockTimeoutMs: >= 0 },
                "DB_*_TIMEOUT_MS must be 0 or positive (DB_CONNECT_TIMEOUT_MS at most 1024000)")
            .ValidateOnStart();

        services.AddSingleton(provider =>
        {
            var options = provider.GetRequiredService<IOptions<DatabaseOptions>>().Value;
            var builder = new NpgsqlDataSourceBuilder(PostgresConnectionString.Build(options));
            builder.UseLoggerFactory(provider.GetRequiredService<ILoggerFactory>());
            return builder.Build();
        });
        return services;
    }
}
