using Carsua.Partners.Api;

namespace Carsua.Partners.Usage;

/// <summary>The API's sparse answer with every day of the window filled in.</summary>
public sealed record UsageWindow(IReadOnlyList<DateOnly> Days, IReadOnlyList<KeyUsageSeries> Keys)
{
    // The API sends 30; anything far from that is not an answer to draw.
    private const int MaxDays = 366;

    /// <summary>Null when the dates make no window.</summary>
    public static UsageWindow? From(PartnerUsageResponse response)
    {
        var length = response.To.DayNumber - response.From.DayNumber + 1;
        if (length is < 1 or > MaxDays)
        {
            return null;
        }

        var days = Enumerable.Range(0, length).Select(response.From.AddDays).ToArray();
        var keys = response.Keys
            .Select(key => Series(key, days))
            // A revoked key that did nothing in the window has nothing to show.
            .Where(series => !series.Revoked || series.Total > 0 || series.Today > 0)
            .ToArray();
        return new UsageWindow(days, keys);
    }

    private static KeyUsageSeries Series(PartnerKeyUsage key, DateOnly[] days)
    {
        var counts = new int[days.Length];
        foreach (var entry in key.Days)
        {
            var index = entry.Day.DayNumber - days[0].DayNumber;
            if (index >= 0 && index < counts.Length)
            {
                counts[index] = entry.Count;
            }
        }

        return new KeyUsageSeries(key.Id, key.Name, key.Prefix, key.RevokedAt is not null, key.DailyQuota, key.Today, counts);
    }
}
