using System.Net;
using Carsua.Partners.Api;
using Carsua.Partners.Tests.Support;
using Microsoft.AspNetCore.Http;
using Xunit;

namespace Carsua.Partners.Tests.Api;

public sealed class CallerContextTests
{
    [Fact]
    public void TakesTheSessionCookieAmongOthers()
    {
        var context = new DefaultHttpContext();
        context.Request.Headers.Cookie = $"carsua_did=device; carsua_sid={StubApi.Token}; other=1";

        Assert.Equal(StubApi.Token, CallerContext.From(context, trustProxy: false).SessionToken);
    }

    [Theory]
    [InlineData("short")]
    [InlineData("has%20spaces%20and%20more%20and%20more")]
    [InlineData("")]
    public void IgnoresWhatCannotBeASession(string value)
    {
        var context = new DefaultHttpContext();
        context.Request.Headers.Cookie = $"carsua_sid={value}";

        Assert.Null(CallerContext.From(context, trustProxy: false).SessionToken);
    }

    [Theory]
    [InlineData(true, "203.0.113.7", "203.0.113.7")]
    [InlineData(true, "203.0.113.7, 10.0.0.1", "203.0.113.7")]
    [InlineData(true, "nonsense", "10.0.0.2")]
    [InlineData(false, "203.0.113.7", "10.0.0.2")]
    public void ReadsForwardedForOnlyBehindAProxy(bool trustProxy, string header, string expected)
    {
        var context = new DefaultHttpContext();
        context.Connection.RemoteIpAddress = IPAddress.Parse("::ffff:10.0.0.2");
        context.Request.Headers["X-Forwarded-For"] = header;

        Assert.Equal(IPAddress.Parse(expected), CallerContext.From(context, trustProxy).ClientIp);
    }
}
