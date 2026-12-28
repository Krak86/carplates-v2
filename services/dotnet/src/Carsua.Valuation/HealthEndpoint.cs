using Npgsql;

namespace Carsua.Valuation;

public static class HealthEndpoint
{
    public static IEndpointRouteBuilder MapHealth(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapGet("/healthz", GetAsync);
        return endpoints;
    }

    private static async Task<HealthResponse> GetAsync(NpgsqlDataSource database, CancellationToken cancellationToken)
    {
        // Shorter than the container probe's own limit, so a hanging database still answers "down".
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limit.CancelAfter(TimeSpan.FromSeconds(2));
        try
        {
            await using var command = database.CreateCommand("select 1");
            await command.ExecuteScalarAsync(limit.Token);
            return new HealthResponse("ok", "up");
        }
        catch (Exception exception) when (exception is NpgsqlException or OperationCanceledException or TimeoutException)
        {
            return new HealthResponse("ok", "down");
        }
    }
}
