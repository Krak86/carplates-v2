namespace Carsua.Partners.Usage;

/// <summary>One key's requests, one count per day of the window, oldest first.</summary>
/// <remarks>A parameter of the interactive chart, so it must survive JSON.</remarks>
public sealed record KeyUsageSeries(
    string Id,
    string Name,
    string Prefix,
    bool Revoked,
    int DailyQuota,
    int Today,
    IReadOnlyList<int> Counts)
{
    public int Total => Counts.Sum();
}
