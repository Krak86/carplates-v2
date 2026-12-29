using System.Net.Http.Json;
using System.Text.Json;

namespace Carsua.Partners.Api;

public sealed class CarsuaApiClient(HttpClient http, ILogger<CarsuaApiClient> logger)
{
    public async Task<SessionResult> GetSessionAsync(CallerContext caller, CancellationToken cancellationToken)
    {
        if (caller.SessionToken is null)
        {
            return SessionResult.Anonymous;
        }

        try
        {
            using var request = CreateRequest(HttpMethod.Get, "api/auth/me", caller);
            using var response = await http.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("The API answered {Status} to the session check", (int)response.StatusCode);
                return SessionResult.Unavailable;
            }

            var body = await response.Content.ReadFromJsonAsync<SessionResponse>(cancellationToken);
            return body?.User is { } user ? SessionResult.SignedIn(user) : SessionResult.Anonymous;
        }
        catch (Exception exception) when (IsUnreachable(exception, cancellationToken))
        {
            // The type only: a message could carry a URL or a piece of the body.
            logger.LogWarning("The session check failed: {Failure}", exception.GetType().Name);
            return SessionResult.Unavailable;
        }
    }

    private static HttpRequestMessage CreateRequest(HttpMethod method, string path, CallerContext caller)
    {
        var request = new HttpRequestMessage(method, path);
        request.Headers.Add("Cookie", $"{CallerContext.SessionCookie}={caller.SessionToken}");
        if (caller.ClientIp is not null)
        {
            request.Headers.Add("X-Forwarded-For", caller.ClientIp.ToString());
        }

        return request;
    }

    // A timeout is a cancellation the caller did not ask for; ComponentBase would swallow it and render nothing.
    private static bool IsUnreachable(Exception exception, CancellationToken cancellationToken) =>
        exception is HttpRequestException or JsonException or NotSupportedException
        || (exception is OperationCanceledException && !cancellationToken.IsCancellationRequested);
}
