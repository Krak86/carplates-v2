using System.Text.Json.Serialization;

namespace Carsua.Partners.Api;

/// <summary><c>POST /api/partners/keys</c>, the only answer that carries the key itself.</summary>
/// <remarks>Not a record: a generated <c>ToString</c> would print the key.</remarks>
public sealed class CreatedPartnerKey
{
    [JsonRequired]
    public string Id { get; init; } = "";

    [JsonRequired]
    public string Name { get; init; } = "";

    [JsonRequired]
    public string Prefix { get; init; } = "";

    [JsonRequired]
    public int DailyQuota { get; init; }

    [JsonRequired]
    public DateTimeOffset CreatedAt { get; init; }

    [JsonRequired]
    public DateTimeOffset? RevokedAt { get; init; }

    [JsonRequired]
    public string Key { get; init; } = "";
}
