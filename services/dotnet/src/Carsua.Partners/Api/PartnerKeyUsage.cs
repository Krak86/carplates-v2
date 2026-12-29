using System.Text.Json.Serialization;

namespace Carsua.Partners.Api;

/// <summary><c>partnerKeyUsageSchema</c>: a listed key with its usage; <see cref="Days"/> skips days without requests.</summary>
public sealed record PartnerKeyUsage(
    [property: JsonRequired] string Id,
    [property: JsonRequired] string Name,
    [property: JsonRequired] string Prefix,
    [property: JsonRequired] int DailyQuota,
    [property: JsonRequired] DateTimeOffset CreatedAt,
    [property: JsonRequired] DateTimeOffset? RevokedAt,
    [property: JsonRequired] int Today,
    [property: JsonRequired] IReadOnlyList<PartnerUsageDay> Days);
