using System.Text.Json.Serialization;

namespace Carsua.Partners.Api;

/// <summary><c>partnerUsageDaySchema</c>: requests counted on one UTC day.</summary>
public sealed record PartnerUsageDay(
    [property: JsonRequired] DateOnly Day,
    [property: JsonRequired] int Count);
