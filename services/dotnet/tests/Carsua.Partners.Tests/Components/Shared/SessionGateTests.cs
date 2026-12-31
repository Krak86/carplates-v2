using System.Globalization;
using Bunit;
using Carsua.Partners.Api;
using Carsua.Partners.Components.Pages;
using Carsua.Partners.Configuration;
using Carsua.Partners.Tests.Support;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Xunit;

namespace Carsua.Partners.Tests.Components.Shared;

/// <summary>Rendered through the overview page, the gate's only user so far.</summary>
public sealed class SessionGateTests : BunitContext
{
    private readonly DefaultHttpContext _request = new();

    [Theory]
    [InlineData("uk", "Увійти", "ua")]
    [InlineData("ru", "Войти", "ru")]
    [InlineData("en", "Sign in", "en")]
    public void OffersSignInToAnAnonymousVisitor(string culture, string label, string language)
    {
        CultureInfo.CurrentUICulture = new CultureInfo(culture);

        var page = RenderOverview(StubApi.Anonymous(), signedInCookie: false);

        var link = page.Find("a.button");
        Assert.Equal(label, link.TextContent);
        Assert.Equal($"https://site.test/login?lang={language}", link.GetAttribute("href"));
    }

    [Fact]
    public void GreetsASignedInPartner()
    {
        CultureInfo.CurrentUICulture = new CultureInfo("en");

        var page = RenderOverview(StubApi.SignedIn(), signedInCookie: true);

        Assert.Contains("Signed in as Test Partner.", page.Markup);
        Assert.Empty(page.FindAll("a[href^='https://site.test/login']"));
    }

    [Fact]
    public void ShowsThePictureAndTheEmail()
    {
        CultureInfo.CurrentUICulture = new CultureInfo("en");
        var api = StubApi.Json("""{"user":{"id":"1","email":"partner@example.com","name":"Test Partner","avatarUrl":"https://lh3.googleusercontent.com/a/x"}}""");

        var page = RenderOverview(api, signedInCookie: true);

        var picture = page.Find(".avatar img");
        Assert.Equal("https://lh3.googleusercontent.com/a/x", picture.GetAttribute("src"));
        Assert.Equal("no-referrer", picture.GetAttribute("referrerpolicy"));
        Assert.Equal("partner@example.com", page.Find(".account .muted").TextContent);
    }

    [Fact]
    public void FallsBackToTheInitialAndSaysTheEmailOnce()
    {
        CultureInfo.CurrentUICulture = new CultureInfo("en");
        var api = StubApi.Json("""{"user":{"id":"1","email":"partner@example.com","name":null,"avatarUrl":null}}""");

        var page = RenderOverview(api, signedInCookie: true);

        Assert.Equal("P", page.Find(".avatar").TextContent.Trim());
        Assert.Empty(page.FindAll(".avatar img"));
        Assert.Empty(page.FindAll(".account .muted"));
        Assert.Contains("Signed in as partner@example.com.", page.Markup);
    }

    [Fact]
    public void SaysSoWhenTheApiIsDown()
    {
        CultureInfo.CurrentUICulture = new CultureInfo("en");

        var page = RenderOverview(new StubApi(() => throw new HttpRequestException("refused")), signedInCookie: true);

        Assert.Contains("temporarily unavailable", page.Find("[role=alert]").TextContent);
        Assert.Empty(page.FindAll("a.button"));
        Assert.Equal(StatusCodes.Status503ServiceUnavailable, _request.Response.StatusCode);
    }

    private IRenderedComponent<Home> RenderOverview(StubApi api, bool signedInCookie)
    {
        if (signedInCookie)
        {
            _request.Request.Headers.Cookie = $"carsua_sid={StubApi.Token}";
        }

        var http = new HttpClient(api) { BaseAddress = new Uri("http://api.test/") };
        Services.AddLocalization();
        Services.AddSingleton(new CarsuaApiClient(http, NullLogger<CarsuaApiClient>.Instance));
        Services.AddSingleton(Options.Create(new PortalOptions { SignInUrl = "https://site.test/login" }));
        Services.AddCascadingValue<HttpContext>(_ => _request);
        return Render<Home>();
    }
}
