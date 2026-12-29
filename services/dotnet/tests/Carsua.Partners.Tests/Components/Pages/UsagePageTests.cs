using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using Carsua.Partners.Tests.Support;
using Xunit;

namespace Carsua.Partners.Tests.Components.Pages;

public sealed partial class UsagePageTests
{
    private const string Path = "/partners/usage";

    [Fact]
    public async Task ShowsTheKeysAndEveryDayOfTheWindow()
    {
        await using var portal = new PortalClient(UsageApi.Answering(UsageApi.ThreeKeys));

        var (status, html) = await portal.GetAsync(Path);

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Contains("My site", html);
        Assert.Contains(UsageApi.SitePrefix, html);
        Assert.Contains("Unused", html);
        Assert.DoesNotContain("Old revoked", html);
        // Thirty rows of the daily table, two of them sent by the API.
        Assert.Equal(30, DayRow().Count(html));
        Assert.Contains(">1,200</td>", html);
        // The chart is prerendered, with the marker its circuit starts from.
        Assert.Contains("class=\"bar\"", html);
        Assert.Contains("\"type\":\"server\"", html);
    }

    [Fact]
    public async Task LoadsTheScriptOnTheUsagePageOnly()
    {
        await using var portal = new PortalClient(UsageApi.Answering(UsageApi.ThreeKeys));

        var (_, usage) = await portal.GetAsync(Path);
        var (_, overview) = await portal.GetAsync("/partners");

        var script = ScriptSource().Match(usage).Groups["src"].Value;
        Assert.StartsWith("_framework/blazor.web", script);
        Assert.Contains("<base href=\"/partners/\"", usage);
        Assert.DoesNotContain("<script", overview);
    }

    [Fact]
    public async Task ServesBlazorUnderThePortalPath()
    {
        await using var portal = new PortalClient(UsageApi.Answering(UsageApi.ThreeKeys));

        // Not the script itself: the test host looks for it in the source wwwroot, only a published app has it.
        var (status, _) = await portal.GetAsync("/partners/_blazor/initializers");

        Assert.Equal(HttpStatusCode.OK, status);
    }

    [Fact]
    public async Task SaysSoWhenThereAreNoRequests()
    {
        await using var portal = new PortalClient(UsageApi.Answering("""
            {"from":"2026-11-30","to":"2026-12-29","keys":[{"id":"a","name":"New","prefix":"cua_newaaaaa",
             "dailyQuota":10000,"createdAt":"2026-12-29T10:00:00.000Z","revokedAt":null,"today":0,"days":[]}]}
            """));

        var (_, html) = await portal.GetAsync(Path);

        Assert.Contains("No requests in the last 30 days.", html);
        Assert.DoesNotContain("<svg", html);
    }

    [Fact]
    public async Task SaysSoWhenThereAreNoKeys()
    {
        await using var portal = new PortalClient(UsageApi.Answering("""{"from":"2026-11-30","to":"2026-12-29","keys":[]}"""));

        var (_, html) = await portal.GetAsync(Path);

        Assert.Contains("No keys yet.", html);
        Assert.DoesNotContain("<table", html);
    }

    [Theory]
    [InlineData(HttpStatusCode.InternalServerError, "could not be loaded")]
    [InlineData(HttpStatusCode.TooManyRequests, "Too many attempts")]
    [InlineData(HttpStatusCode.Unauthorized, "session has ended")]
    public async Task SaysWhyTheUsageIsMissing(HttpStatusCode answer, string expected)
    {
        var api = new StubApi(request => request.RequestUri!.AbsolutePath == "/api/auth/me"
            ? StubApi.SignedInAnswer()
            : new HttpResponseMessage(answer));
        await using var portal = new PortalClient(api);

        var (_, html) = await portal.GetAsync(Path);

        Assert.Contains(expected, html);
    }

    [Fact]
    public async Task StreamsTheReportAfterAPlaceholder()
    {
        var release = new TaskCompletionSource();
        var api = UsageApi.Answering(UsageApi.ThreeKeys);
        api.Before = request => request.RequestUri!.AbsolutePath == "/api/partners/usage" ? release.Task : Task.CompletedTask;
        await using var portal = new PortalClient(api);

        using var response = await portal.StartAsync(Path);
        using var reader = new StreamReader(await response.Content.ReadAsStreamAsync(TestContext.Current.CancellationToken));
        var first = new StringBuilder();
        var buffer = new char[4096];
        while (!first.ToString().Contains("Loading usage", StringComparison.Ordinal))
        {
            var read = await reader.ReadAsync(buffer, TestContext.Current.CancellationToken);
            Assert.NotEqual(0, read);
            first.Append(buffer, 0, read);
        }

        Assert.DoesNotContain("My site", first.ToString());
        release.SetResult();
        Assert.Contains("My site", await reader.ReadToEndAsync(TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task StillAnswers503WhenASlowSessionCheckFails()
    {
        var api = new StubApi(() => throw new HttpRequestException("refused"));
        api.Before = _ => Task.Delay(100, TestContext.Current.CancellationToken);
        await using var portal = new PortalClient(api);

        var (status, html) = await portal.GetAsync(Path);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, status);
        Assert.Contains("temporarily unavailable", html);
    }

    [Fact]
    public async Task AsksAnAnonymousVisitorToSignInWithoutReadingUsage()
    {
        var api = StubApi.Anonymous();
        await using var portal = new PortalClient(api);

        var (status, html) = await portal.GetAsync(Path);

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Contains("href=\"https://site.test/login?lang=en\"", html);
        Assert.DoesNotContain(api.Requests, r => r.Path == "/api/partners/usage");
    }

    [GeneratedRegex("<th scope=\"row\"[^>]*>\\d{4}-\\d{2}-\\d{2}</th>")]
    private static partial Regex DayRow();

    [GeneratedRegex("<script src=\"(?<src>[^\"]+)\"")]
    private static partial Regex ScriptSource();
}
