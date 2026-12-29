using System.Text.Json.Serialization;

namespace Carsua.Partners.Api;

/// <summary><c>GET /api/partners/usage</c>.</summary>
public sealed record PartnerUsageResponse(
    [property: JsonRequired] DateOnly From,
    [property: JsonRequired] DateOnly To,
    [property: JsonRequired] IReadOnlyList<PartnerKeyUsage> Keys);
