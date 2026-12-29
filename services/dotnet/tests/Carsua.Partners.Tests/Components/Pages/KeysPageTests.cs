using System.Net;
using Carsua.Partners.Tests.Support;
using Xunit;

namespace Carsua.Partners.Tests.Components.Pages;

public sealed class KeysPageTests
{
    private const string Path = "/partners/keys";
    private const string ConfirmPath = $"{Path}?revoke={KeysApi.FirstId}";

    [Fact]
    public async Task ListsTheKeysWithARevokeLinkAndNoConfirmation()
    {
        var api = new KeysApi();
        api.Add(KeysApi.FirstId, "My site");
        await using var portal = new PortalClient(api.Api);

        var (status, html) = await portal.GetAsync(Path);

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Contains("My site", html);
        Assert.Contains($"href=\"{ConfirmPath}\"", html);
        Assert.DoesNotContain("value=\"revoke-key\"", html);
    }

    [Fact]
    public async Task ShowsANewKeyOnceAndNeverLogsIt()
    {
        var api = new KeysApi();
        var logs = new CapturingLoggerProvider();
        await using var portal = new PortalClient(api.Api, logs);
        var (_, page) = await portal.GetAsync(Path);

        var (status, html) = await portal.PostAsync(Path, page, "create-key", ("Input.Name", "  Blog  "));

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Contains(KeysApi.NewKey, html);
        Assert.Contains("will not be shown again", html);
        var create = Assert.Single(api.Api.Requests, r => r.Method == HttpMethod.Post);
        Assert.Equal("""{"name":"Blog"}""", create.Body);
        Assert.Equal($"carsua_sid={StubApi.Token}", create.Headers["Cookie"]);
        Assert.DoesNotContain(KeysApi.NewKey, (await portal.GetAsync(Path)).Html);
        Assert.NotEmpty(logs.Lines);
        Assert.DoesNotContain(logs.Lines, line => line.Contains(KeysApi.NewKey, StringComparison.Ordinal));
    }

    [Fact]
    public async Task ShowsTheNewKeyEvenIfTheListThenFails()
    {
        var api = new KeysApi();
        await using var portal = new PortalClient(api.Api);
        var (_, page) = await portal.GetAsync(Path);
        api.ListFails = true;

        var (status, html) = await portal.PostAsync(Path, page, "create-key", ("Input.Name", "Blog"));

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Contains(KeysApi.NewKey, html);
    }

    [Theory]
    [InlineData("   ")]
    [InlineData("0123456789012345678901234567890123456789012345678901234567890")]
    public async Task RefusesABadNameWithoutCallingTheApi(string name)
    {
        var api = new KeysApi();
        await using var portal = new PortalClient(api.Api);
        var (_, page) = await portal.GetAsync(Path);

        var (_, html) = await portal.PostAsync(Path, page, "create-key", ("Input.Name", name));

        Assert.Contains("aria-invalid=\"true\"", html);
        Assert.DoesNotContain(api.Api.Requests, r => r.Method == HttpMethod.Post);
    }

    [Theory]
    [InlineData(HttpStatusCode.Conflict, "already have 5 active keys")]
    [InlineData(HttpStatusCode.TooManyRequests, "Too many attempts")]
    [InlineData(HttpStatusCode.Unauthorized, "session has ended")]
    [InlineData(HttpStatusCode.InternalServerError, "could not be created")]
    public async Task SaysWhyAKeyWasNotCreated(HttpStatusCode answer, string expected)
    {
        var api = new KeysApi { CreateStatus = answer };
        await using var portal = new PortalClient(api.Api);
        var (_, page) = await portal.GetAsync(Path);

        var (status, html) = await portal.PostAsync(Path, page, "create-key", ("Input.Name", "Blog"));

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Contains(expected, html);
    }

    [Fact]
    public async Task RevokesOnlyAfterTheConfirmStep()
    {
        var api = new KeysApi();
        api.Add(KeysApi.FirstId, "My site");
        await using var portal = new PortalClient(api.Api);

        var (_, confirm) = await portal.GetAsync(ConfirmPath);
        Assert.Contains("will stop working at once", confirm);
        Assert.DoesNotContain(api.Api.Requests, r => r.Method == HttpMethod.Delete);

        var (status, html) = await portal.PostAsync(ConfirmPath, confirm, "revoke-key");

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Contains("has been revoked", html);
        Assert.DoesNotContain("value=\"revoke-key\"", html);
        var delete = Assert.Single(api.Api.Requests, r => r.Method == HttpMethod.Delete);
        Assert.Equal($"/api/partners/keys/{KeysApi.FirstId}", delete.Path);

        // A refresh sends the form again: the API's revoke is idempotent, so the page just says it again.
        var (again, repeated) = await portal.PostAsync(ConfirmPath, confirm, "revoke-key");
        Assert.Equal(HttpStatusCode.OK, again);
        Assert.Contains("has been revoked", repeated);
    }

    [Fact]
    public async Task SendsNothingButAGuidToTheRevokeRoute()
    {
        var api = new KeysApi();
        api.Add(KeysApi.FirstId, "My site");
        await using var portal = new PortalClient(api.Api);
        var (_, confirm) = await portal.GetAsync(ConfirmPath);

        var (_, html) = await portal.PostAsync(ConfirmPath, confirm, "revoke-key", ("id", "../../auth/me"));

        Assert.Contains("There is no such key", html);
        Assert.DoesNotContain(api.Api.Requests, r => r.Method == HttpMethod.Delete);
    }

    [Theory]
    [InlineData("__RequestVerificationToken", "")]
    [InlineData("__RequestVerificationToken", "forged")]
    public async Task RejectsAPostWithoutAValidToken(string field, string value)
    {
        var api = new KeysApi();
        await using var portal = new PortalClient(api.Api);
        var (_, page) = await portal.GetAsync(Path);

        var (status, _) = await portal.PostAsync(Path, page, "create-key", (field, value), ("Input.Name", "Blog"));

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.DoesNotContain(api.Api.Requests, r => r.Method == HttpMethod.Post);
    }

    [Fact]
    public async Task RejectsATokenIssuedForAnotherSession()
    {
        var api = new KeysApi();
        await using var portal = new PortalClient(api.Api);
        var (_, page) = await portal.GetAsync(Path);
        portal.SetCookie("carsua_sid", "another-synthetic-session-token-111111");

        var (status, _) = await portal.PostAsync(Path, page, "create-key", ("Input.Name", "Blog"));

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.DoesNotContain(api.Api.Requests, r => r.Method == HttpMethod.Post);
    }

    [Fact]
    public async Task Answers503WhenTheListCannotBeLoaded()
    {
        var api = new KeysApi { ListFails = true };
        await using var portal = new PortalClient(api.Api);

        var (status, html) = await portal.GetAsync(Path);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, status);
        Assert.Contains("could not be loaded", html);
    }

    [Fact]
    public async Task SaysSoWhenTheApiGoesDownBeforeASubmit()
    {
        var down = false;
        var keys = new KeysApi();
        var api = new StubApi(request => down ? throw new HttpRequestException("refused") : keys.Route(request));
        await using var portal = new PortalClient(api);
        var (_, page) = await portal.GetAsync(Path);
        down = true;

        var (status, html) = await portal.PostAsync(Path, page, "create-key", ("Input.Name", "Blog"));

        Assert.Equal(HttpStatusCode.ServiceUnavailable, status);
        Assert.Contains("temporarily unavailable", html);
        Assert.DoesNotContain(keys.Api.Requests.Concat(api.Requests), r => r.Method == HttpMethod.Post);
    }

    [Fact]
    public async Task ShowsNoFormsToAnAnonymousVisitor()
    {
        await using var portal = new PortalClient(StubApi.Anonymous());

        var (status, html) = await portal.GetAsync(ConfirmPath);

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Contains("href=\"https://site.test/login?lang=en\"", html);
        Assert.DoesNotContain("<form", html);
    }

    [Fact]
    public async Task KeepsThePathInTheLanguageLinksAndDropsTheQuery()
    {
        var api = new KeysApi();
        await using var portal = new PortalClient(api.Api);

        var (_, html) = await portal.GetAsync(ConfirmPath);

        Assert.Contains("href=\"/partners/keys?lang=ru\"", html);
        Assert.Contains("href=\"/partners/keys#main\"", html);
    }
}
