using System.Net;
using System.Text.RegularExpressions;
using Carsua.Partners.Api;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Carsua.Partners.Tests.Support;

/// <summary>The real app over HTTP with a stubbed API: a signed-in browser that keeps the antiforgery cookie.</summary>
public sealed partial class PortalClient : IAsyncDisposable
{
    private readonly WebApplicationFactory<Program> _factory;
    private readonly HttpClient _http;
    private readonly Dictionary<string, string> _cookies = new() { ["carsua_sid"] = StubApi.Token };

    public PortalClient(StubApi api, ILoggerProvider? logs = null)
    {
        _factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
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
        _http = _factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = false, AllowAutoRedirect = false });
    }

    public void SetCookie(string name, string value) => _cookies[name] = value;

    public async Task<(HttpStatusCode Status, string Html)> GetAsync(string path)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        return await SendAsync(request);
    }

    /// <summary>Returns as soon as the headers are in, for a response that streams.</summary>
    public Task<HttpResponseMessage> StartAsync(string path)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, path);
        request.Headers.Add("Cookie", string.Join("; ", _cookies.Select(c => $"{c.Key}={c.Value}")));
        request.Headers.Add("Accept-Language", "en");
        return _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, TestContext.Current.CancellationToken);
    }

    /// <summary>Submits the named form as rendered in <paramref name="page"/>, hidden fields included.</summary>
    public async Task<(HttpStatusCode Status, string Html)> PostAsync(
        string path, string page, string formName, params (string Name, string Value)[] fields)
    {
        var form = FormPattern().Matches(page).Select(match => match.Value)
            .Single(html => html.Contains($"value=\"{formName}\"", StringComparison.Ordinal));
        var body = HiddenPattern().Matches(form)
            .ToDictionary(m => m.Groups["name"].Value, m => WebUtility.HtmlDecode(m.Groups["value"].Value));
        foreach (var (name, value) in fields)
        {
            body[name] = value;
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, path) { Content = new FormUrlEncodedContent(body) };
        return await SendAsync(request);
    }

    public async ValueTask DisposeAsync()
    {
        _http.Dispose();
        await _factory.DisposeAsync();
    }

    private async Task<(HttpStatusCode Status, string Html)> SendAsync(HttpRequestMessage request)
    {
        request.Headers.Add("Cookie", string.Join("; ", _cookies.Select(c => $"{c.Key}={c.Value}")));
        request.Headers.Add("Accept-Language", "en");
        using var response = await _http.SendAsync(request, TestContext.Current.CancellationToken);
        if (response.Headers.TryGetValues("Set-Cookie", out var cookies))
        {
            foreach (var pair in cookies.Select(cookie => cookie.Split(';')[0].Split('=', 2)))
            {
                _cookies[pair[0]] = pair[1];
            }
        }

        return (response.StatusCode, await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
    }

    [GeneratedRegex("<form.*?</form>", RegexOptions.Singleline)]
    private static partial Regex FormPattern();

    [GeneratedRegex("<input type=\"hidden\" name=\"(?<name>[^\"]+)\" value=\"(?<value>[^\"]*)\"")]
    private static partial Regex HiddenPattern();
}
