using Microsoft.Extensions.Configuration;

namespace Carsua.Shared.Data;

/// <summary>The same variable names, defaults and "0 disables" rule as <c>apps/api/src/env.ts</c>.</summary>
public sealed class DatabaseOptions
{
    /// <summary><c>postgres://user:password@host:port/database</c>. No default: a service without it must not start.</summary>
    [ConfigurationKeyName("DATABASE_URL")]
    public string Url { get; set; } = string.Empty;

    [ConfigurationKeyName("DB_POOL_MAX")]
    public int PoolMax { get; set; } = 10;

    [ConfigurationKeyName("DB_CONNECT_TIMEOUT_MS")]
    public int ConnectTimeoutMs { get; set; } = 5_000;

    [ConfigurationKeyName("DB_IDLE_TIMEOUT_MS")]
    public int IdleTimeoutMs { get; set; } = 30_000;

    [ConfigurationKeyName("DB_STATEMENT_TIMEOUT_MS")]
    public int StatementTimeoutMs { get; set; } = 30_000;

    [ConfigurationKeyName("DB_IDLE_IN_TX_TIMEOUT_MS")]
    public int IdleInTransactionTimeoutMs { get; set; } = 30_000;

    [ConfigurationKeyName("DB_LOCK_TIMEOUT_MS")]
    public int LockTimeoutMs { get; set; } = 5_000;
}
