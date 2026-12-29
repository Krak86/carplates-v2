using System.Net;
using System.Text;

namespace Carsua.Partners.Tests.Support;

/// <summary>Stands in for the API: keeps the headers of every request it got.</summary>
public sealed class StubApi(Func<HttpResponseMessage> answer) : HttpMessageHandler
{
    public const string Token = "synthetic-session-token-0000000000";

    public List<(string Path, Dictionary<string, string> Headers)> Requests { get; } = [];

    public static StubApi Json(string body, HttpStatusCode status = HttpStatusCode.OK) =>
        new(() => new HttpResponseMessage(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") });

    public static StubApi SignedIn() => Json("""{"user":{"id":"1","email":"partner@example.com","name":"Test Partner","role":"user"}}""");

    public static StubApi Anonymous() => Json("""{"user":null}""");

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        Requests.Add((
            request.RequestUri!.AbsolutePath,
            request.Headers.ToDictionary(h => h.Key, h => string.Join(", ", h.Value))));
        return Task.FromResult(answer());
    }
}
