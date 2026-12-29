using System.Text.Json.Serialization;

namespace Carsua.Partners.Api;

/// <summary><c>partnerKeySchema</c> in <c>packages/shared/src/partners.ts</c>.</summary>
public sealed record PartnerKey(
    [property: JsonRequired] string Id,
    [property: JsonRequired] string Name,
    [property: JsonRequired] string Prefix,
    [property: JsonRequired] int DailyQuota,
    [property: JsonRequired] DateTimeOffset CreatedAt,
    [property: JsonRequired] DateTimeOffset? RevokedAt);
