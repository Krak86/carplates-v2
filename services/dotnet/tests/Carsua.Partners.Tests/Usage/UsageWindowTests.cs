using Carsua.Partners.Api;
using Carsua.Partners.Usage;
using Xunit;

namespace Carsua.Partners.Tests.Usage;

public sealed class UsageWindowTests
{
    private static readonly DateOnly First = new(2026, 11, 30);
    private static readonly DateOnly Last = new(2026, 12, 29);

    [Fact]
    public void FillsEveryDayOfTheWindowOldestFirst()
    {
        var window = UsageWindow.From(new(First, Last, [Key("a", new(Last, 7), new(new(2026, 12, 1), 3))]))!;

        Assert.Equal(30, window.Days.Count);
        Assert.Equal(First, window.Days[0]);
        Assert.Equal(Last, window.Days[^1]);
        var counts = Assert.Single(window.Keys).Counts;
        Assert.Equal(30, counts.Count);
        Assert.Equal(3, counts[1]);
        Assert.Equal(7, counts[^1]);
        Assert.Equal(10, counts.Sum());
    }

    [Fact]
    public void IgnoresDaysOutsideTheWindow()
    {
        var window = UsageWindow.From(new(First, Last, [Key("a", new(First.AddDays(-1), 5), new(Last.AddDays(1), 5))]))!;

        Assert.Equal(0, Assert.Single(window.Keys).Total);
    }

    [Fact]
    public void DropsARevokedKeyOnlyWhenItDidNothing()
    {
        var revoked = DateTimeOffset.UnixEpoch;
        var window = UsageWindow.From(new(First, Last,
        [
            Key("active"),
            Key("idle") with { RevokedAt = revoked },
            Key("used", new PartnerUsageDay(First, 1)) with { RevokedAt = revoked },
        ]))!;

        Assert.Equal(["active", "used"], window.Keys.Select(key => key.Id));
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(1000)]
    public void RefusesDatesThatMakeNoWindow(int length) =>
        Assert.Null(UsageWindow.From(new(First, First.AddDays(length), [])));

    private static PartnerKeyUsage Key(string id, params PartnerUsageDay[] days) =>
        new(id, id, "cua_abcdefgh", 10000, DateTimeOffset.UnixEpoch, null, 0, days);
}
