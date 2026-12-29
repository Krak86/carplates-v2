using System.Net;
using Carsua.Partners.Api;
using Carsua.Partners.Tests.Support;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Xunit;

namespace Carsua.Partners.Tests;

public sealed class AppTests
{
    [Fact]
    public async Task AnswersTheProbe()
    {
        await using var factory = CreateFactory(StubApi.Anonymous());
        using var client = factory.CreateClient();

        Assert.Contains("ok", await client.GetStringAsync("/healthz", TestContext.Current.CancellationToken));
    }

    [Theory]
    [InlineData("/partners?lang=en", null, "lang=\"en\"")]
    [InlineData("/partners?lang=ua", "en", "lang=\"uk\"")]
    [InlineData("/partners", "ru-RU,ru;q=0.9", "lang=\"ru\"")]
    [InlineData("/partners", "de", "lang=\"uk\"")]
    public async Task PicksTheLanguage(string path, string? acceptLanguage, string expected)
    {
        await using var factory = CreateFactory(StubApi.Anonymous());
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        if (acceptLanguage is not null)
        {
            request.Headers.Add("Accept-Language", acceptLanguage);
        }

        using var response = await client.SendAsync(request, TestContext.Current.CancellationToken);

        Assert.Contains(expected, await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
        Assert.Equal("no-store", response.Headers.CacheControl!.ToString());
    }

    [Fact]
    public async Task RemembersTheChosenLanguage()
    {
        await using var factory = CreateFactory(StubApi.Anonymous());
        using var client = factory.CreateClient();

        await client.GetStringAsync("/partners?lang=en", TestContext.Current.CancellationToken);
        var next = await client.GetStringAsync("/partners", TestContext.Current.CancellationToken);

        Assert.Contains("lang=\"en\"", next);
    }

    [Fact]
    public async Task ForwardsTheSessionAndNeverLogsIt()
    {
        var api = StubApi.SignedIn();
        var logs = new CapturingLoggerProvider();
        await using var factory = CreateFactory(api, logs);
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/partners?lang=en");
        request.Headers.Add("Cookie", $"carsua_did=device; carsua_sid={StubApi.Token}");

        using var response = await client.SendAsync(request, TestContext.Current.CancellationToken);

        Assert.Contains("Signed in as Test Partner.", await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
        Assert.Equal($"carsua_sid={StubApi.Token}", Assert.Single(api.Requests).Headers["Cookie"]);
        Assert.NotEmpty(logs.Lines);
        Assert.DoesNotContain(logs.Lines, line => line.Contains(StubApi.Token, StringComparison.Ordinal));
    }

    [Fact]
    public async Task Answers503WhenTheApiIsDown()
    {
        await using var factory = CreateFactory(new StubApi(() => throw new HttpRequestException("refused")));
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/partners");
        request.Headers.Add("Cookie", $"carsua_sid={StubApi.Token}");

        using var response = await client.SendAsync(request, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Contains("role=\"alert\"", await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task ServesTheStylesheetUnderThePortalPath()
    {
        await using var factory = CreateFactory(StubApi.Anonymous());
        using var client = factory.CreateClient();

        var css = await client.GetStringAsync("/partners/app.css", TestContext.Current.CancellationToken);

        Assert.Contains("--color-primary", css);
    }

    [Theory]
    [InlineData("PARTNERS_API_URL", "")]
    [InlineData("PARTNERS_SIGN_IN_URL", "/login")]
    [InlineData("TRUST_PROXY", "yes")]
    public void RefusesToStartWithABadVariable(string name, string value)
    {
        using var factory = CreateFactory(StubApi.Anonymous()).WithWebHostBuilder(b => b.UseSetting(name, value));

        var exception = Assert.Throws<OptionsValidationException>(() => factory.CreateClient());

        Assert.Contains(name, exception.Message);
    }

    private static WebApplicationFactory<Program> CreateFactory(StubApi api, ILoggerProvider? logs = null) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("PARTNERS_API_URL", "http://api.test");
            builder.UseSetting("PARTNERS_SIGN_IN_URL", "https://site.test/login");
            builder.ConfigureTestServices(services =>
                services.AddHttpClient<CarsuaApiClient>().ConfigurePrimaryHttpMessageHandler(() => api));
            if (logs is not null)
            {
                builder.ConfigureLogging(logging => logging.AddProvider(logs).SetMinimumLevel(LogLevel.Trace)
                    .AddFilter<CapturingLoggerProvider>(null, LogLevel.Trace));
            }
        });
}
