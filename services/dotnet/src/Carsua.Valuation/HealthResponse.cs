namespace Carsua.Valuation;

/// <summary>Same shape as Nest's <c>/api/healthz</c>: a database outage does not make the process unhealthy.</summary>
public sealed record HealthResponse(string Status, string Db);
