using System.Text.Json.Serialization;

namespace Carsua.Partners.Api;

/// <summary><c>GET /api/partners/keys</c>.</summary>
public sealed record PartnerKeyList([property: JsonRequired] IReadOnlyList<PartnerKey> Keys);
