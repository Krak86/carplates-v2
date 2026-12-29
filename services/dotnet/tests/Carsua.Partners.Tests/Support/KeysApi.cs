using System.Net;
using System.Text.Json;

namespace Carsua.Partners.Tests.Support;

/// <summary>A signed-in user's keys, kept in memory behind a <see cref="StubApi"/>. Synthetic values only.</summary>
public sealed class KeysApi
{
    public const string FirstId = "6f1f4a52-6b0e-4f0a-9d3b-2f6a1c9e0a11";
    public const string SecondId = "6f1f4a52-6b0e-4f0a-9d3b-2f6a1c9e0a22";
    public const string NewKey = "cua_synthetic-key-shown-only-once";

    private readonly List<Dictionary<string, object?>> _keys = [];

    public KeysApi() => Api = new StubApi(Route);

    public StubApi Api { get; }

    /// <summary>Set to answer every create with this status instead.</summary>
    public HttpStatusCode? CreateStatus { get; set; }

    public bool ListFails { get; set; }

    public void Add(string id, string name) => _keys.Add(new()
    {
        ["id"] = id,
        ["name"] = name,
        ["prefix"] = "cua_abcdefgh",
        ["dailyQuota"] = 10000,
        ["createdAt"] = "2026-12-29T10:00:00.000Z",
        ["revokedAt"] = null,
    });

    public HttpResponseMessage Route(HttpRequestMessage request)
    {
        var path = request.RequestUri!.AbsolutePath;
        if (path == "/api/auth/me")
        {
            return StubApi.Answer("""{"user":{"id":"1","email":"partner@example.com","name":"Test Partner","role":"user"}}""");
        }

        if (request.Method == HttpMethod.Get)
        {
            return ListFails
                ? new HttpResponseMessage(HttpStatusCode.InternalServerError)
                : StubApi.Answer(JsonSerializer.Serialize(new { keys = _keys }));
        }

        if (request.Method == HttpMethod.Post)
        {
            if (CreateStatus is { } status)
            {
                return new HttpResponseMessage(status);
            }

            using var body = JsonDocument.Parse(request.Content!.ReadAsStringAsync().GetAwaiter().GetResult());
            Add(SecondId, body.RootElement.GetProperty("name").GetString()!);
            var created = new Dictionary<string, object?>(_keys[^1]) { ["key"] = NewKey };
            return StubApi.Answer(JsonSerializer.Serialize(created), HttpStatusCode.Created);
        }

        var target = _keys.Find(key => path.EndsWith((string)key["id"]!, StringComparison.Ordinal));
        if (target is null)
        {
            return new HttpResponseMessage(HttpStatusCode.NotFound);
        }

        target["revokedAt"] = "2026-12-29T11:00:00.000Z";
        return new HttpResponseMessage(HttpStatusCode.NoContent);
    }
}
