using System.Globalization;
using Bunit;
using Carsua.Partners.Components.Shared;
using Carsua.Partners.Usage;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Carsua.Partners.Tests.Components.Shared;

public sealed class UsageChartTests : BunitContext
{
    private static readonly DateOnly[] Days = [new(2026, 12, 27), new(2026, 12, 28), new(2026, 12, 29)];

    public UsageChartTests() => Services.AddLocalization();

    [Fact]
    public void OpensOnTheBusiestKeyAndToday()
    {
        var chart = RenderChart(Key("Quiet", 1, 0, 0), Key("Busy", 40, 0, 120));

        Assert.Equal("2026-12-29: requests - 120", chart.Find(".readout").TextContent);
        // No bar for an empty day; the tallest against the next round number.
        var bars = chart.FindAll(".bars > svg");
        Assert.Equal(["20%", "60%"], bars.Select(bar => bar.GetAttribute("height")));
        Assert.Equal("200", chart.Find(".scale span").TextContent);
    }

    [Fact]
    public void ReadsOutTheDayUnderThePointerAndOnTheSlider()
    {
        var chart = RenderChart(Key("Site", 4, 5, 6));

        chart.FindAll(".hit")[0].PointerEnter();
        Assert.Equal("2026-12-27: requests - 4", chart.Find(".readout").TextContent);

        chart.Find("input[type=range]").Input("1");
        Assert.Equal("2026-12-28: requests - 5", chart.Find(".readout").TextContent);
        Assert.Equal("2026-12-28: requests - 5", chart.Find("input[type=range]").GetAttribute("aria-valuetext"));
        Assert.Empty(chart.FindAll("select"));
    }

    [Fact]
    public void ShowsThePickedKey()
    {
        var chart = RenderChart(Key("First", 0, 0, 9), Key("Second", 0, 0, 3));

        chart.Find("select").Change("1");

        Assert.Equal("2026-12-29: requests - 3", chart.Find(".readout").TextContent);
        Assert.Contains("\"Second\"", chart.Find("svg.bars").GetAttribute("aria-label"));
    }

    [Theory]
    [InlineData("uk")]
    [InlineData("ru")]
    public void KeepsSvgNumbersInvariant(string culture)
    {
        var chart = RenderChart(culture, Key("Site", 1, 2, 3));

        Assert.All(chart.FindAll(".hit"), hit => Assert.DoesNotContain(',', hit.GetAttribute("width")!));
    }

    private static KeyUsageSeries Key(string name, params int[] counts) =>
        new(name, name, "cua_abcdefgh", false, 10000, counts[^1], counts);

    private IRenderedComponent<UsageChart> RenderChart(params KeyUsageSeries[] keys) => RenderChart("en", keys);

    private IRenderedComponent<UsageChart> RenderChart(string culture, params KeyUsageSeries[] keys)
    {
        CultureInfo.CurrentCulture = CultureInfo.CurrentUICulture = new CultureInfo(culture);
        SetRendererInfo(new RendererInfo("Server", isInteractive: true));
        return Render<UsageChart>(parameters => parameters.Add(c => c.Days, Days).Add(c => c.Keys, keys));
    }
}
