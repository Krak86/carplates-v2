using System.Net;
using Carsua.Partners.Api;
using Carsua.Partners.Tests.Support;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Carsua.Partners.Tests.Api;

public sealed class CarsuaApiClientTests
{
    private static readonly CallerContext Caller = new(StubApi.Token, IPAddress.Parse("203.0.113.7"));

    [Fact]
    public async Task SendsTheSessionCookieAndTheClientIpOnly()
    {
        var api = StubApi.SignedIn();

        var result = await Ask(api, Caller);

        Assert.Equal(SessionStatus.SignedIn, result.Status);
        Assert.Equal("Test Partner", result.User!.Name);
        var request = Assert.Single(api.Requests);
        Assert.Equal("/api/auth/me", request.Path);
        Assert.Equal(["Cookie", "X-Forwarded-For"], request.Headers.Keys.Order());
        Assert.Equal($"carsua_sid={StubApi.Token}", request.Headers["Cookie"]);
        Assert.Equal("203.0.113.7", request.Headers["X-Forwarded-For"]);
    }

    [Fact]
    public async Task DoesNotCallTheApiWithoutASession()
    {
        var api = StubApi.SignedIn();

        var result = await Ask(api, new CallerContext(null, IPAddress.Loopback));

        Assert.Equal(SessionStatus.Anonymous, result.Status);
        Assert.Empty(api.Requests);
    }

    [Fact]
    public async Task TreatsAnExpiredSessionAsAnonymous() =>
        Assert.Equal(SessionStatus.Anonymous, (await Ask(StubApi.Anonymous(), Caller)).Status);

    [Theory]
    [InlineData("""{"status":"maintenance"}""", HttpStatusCode.ServiceUnavailable)]
    [InlineData("""{}""", HttpStatusCode.OK)]
    [InlineData("<html></html>", HttpStatusCode.OK)]
    public async Task ReportsAnUnusableAnswerAsUnavailable(string body, HttpStatusCode status) =>
        Assert.Equal(SessionStatus.Unavailable, (await Ask(StubApi.Json(body, status), Caller)).Status);

    [Fact]
    public async Task ReportsARefusedConnectionAndATimeoutAsUnavailable()
    {
        var refused = new StubApi(() => throw new HttpRequestException("refused"));
        var slow = new StubApi(() => throw new TaskCanceledException("timeout"));

        Assert.Equal(SessionStatus.Unavailable, (await Ask(refused, Caller)).Status);
        Assert.Equal(SessionStatus.Unavailable, (await Ask(slow, Caller)).Status);
    }

    private static async Task<SessionResult> Ask(StubApi api, CallerContext caller)
    {
        using var http = new HttpClient(api, disposeHandler: false) { BaseAddress = new Uri("http://api.test/") };
        var client = new CarsuaApiClient(http, NullLogger<CarsuaApiClient>.Instance);
        return await client.GetSessionAsync(caller, TestContext.Current.CancellationToken);
    }
}
