using Carsua.Partners.Tests.Support;
using Xunit;

namespace Carsua.Partners.Tests.Components.Pages;

public sealed class DocsPageTests
{
    [Fact]
    public async Task LinksTheApiReferenceAndThePlugin()
    {
        var api = StubApi.Anonymous();
        await using var portal = new PortalClient(api);

        var (_, html) = await portal.GetAsync("/partners/docs");

        Assert.Contains("href=\"/.well-known/openapi.json\"", html);
        Assert.Contains("apps/wp-carsua", html);
        Assert.Contains("x-api-key", html);
        Assert.Empty(api.Requests);
    }
}
