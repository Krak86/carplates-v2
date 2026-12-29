using System.Net;
using System.Text;

namespace Carsua.Partners.Tests.Support;

/// <summary>Stands in for the API: keeps what every request it got said.</summary>
public sealed class StubApi(Func<HttpRequestMessage, HttpResponseMessage> route) : HttpMessageHandler
{
    public const string Token = "synthetic-session-token-0000000000";

    public StubApi(Func<HttpResponseMessage> answer)
        : this(_ => answer())
    {
    }

    public List<(string Path, Dictionary<string, string> Headers, HttpMethod Method, string Body)> Requests { get; } = [];

    public static HttpResponseMessage Answer(string body, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    public static StubApi Json(string body, HttpStatusCode status = HttpStatusCode.OK) => new(() => Answer(body, status));

    public static StubApi SignedIn() => Json("""{"user":{"id":"1","email":"partner@example.com","name":"Test Partner","role":"user"}}""");

    public static StubApi Anonymous() => Json("""{"user":null}""");

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var body = request.Content is null ? "" : await request.Content.ReadAsStringAsync(cancellationToken);
        Requests.Add((
            request.RequestUri!.AbsolutePath,
            request.Headers.ToDictionary(h => h.Key, h => string.Join(", ", h.Value)),
            request.Method,
            body));
        return route(request);
    }
}
