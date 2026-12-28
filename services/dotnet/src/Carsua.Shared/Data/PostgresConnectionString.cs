using Npgsql;

namespace Carsua.Shared.Data;

/// <summary>Turns the <c>postgres://</c> URL and the limits into an Npgsql connection string.</summary>
public static class PostgresConnectionString
{
    public static bool IsValidUrl(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri)
        && uri.Scheme is "postgres" or "postgresql"
        && uri.Host.Length > 0
        && uri.UserInfo.Length > 0
        && uri.AbsolutePath.Length > 1;

    public static string Build(DatabaseOptions options)
    {
        var uri = new Uri(options.Url);
        var user = uri.UserInfo.Split(':', 2);
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = Uri.UnescapeDataString(uri.AbsolutePath[1..]),
            Username = Uri.UnescapeDataString(user[0]),
            Password = user.Length > 1 ? Uri.UnescapeDataString(user[1]) : null,
            MaxPoolSize = options.PoolMax,
            Timeout = Seconds(options.ConnectTimeoutMs),
            ConnectionIdleLifetime = options.IdleTimeoutMs == 0 ? int.MaxValue : Seconds(options.IdleTimeoutMs),
            ConnectionPruningInterval = options.IdleTimeoutMs == 0 ? 10 : Math.Clamp(Seconds(options.IdleTimeoutMs), 1, 10),
            // The server cancels first (statement_timeout); the client limit is only the backstop.
            CommandTimeout = options.StatementTimeoutMs == 0 ? 0 : Seconds(options.StatementTimeoutMs) + 5,
            Options = string.Join(' ',
                $"-c statement_timeout={options.StatementTimeoutMs}",
                $"-c idle_in_transaction_session_timeout={options.IdleInTransactionTimeoutMs}",
                $"-c lock_timeout={options.LockTimeoutMs}")
        };
        return builder.ConnectionString;
    }

    private static int Seconds(int milliseconds) => (int)Math.Ceiling(milliseconds / 1000d);
}
