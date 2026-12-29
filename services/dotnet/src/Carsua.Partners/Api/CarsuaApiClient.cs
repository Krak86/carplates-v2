using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Carsua.Partners.Api;

public sealed class CarsuaApiClient(HttpClient http, ILogger<CarsuaApiClient> logger)
{
    private const string KeysPath = "api/partners/keys";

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

    public Task<ApiResult<PartnerKeyList>> ListKeysAsync(CallerContext caller, CancellationToken cancellationToken) =>
        SendAsync(
            caller,
            () => CreateRequest(HttpMethod.Get, KeysPath, caller),
            response => response.Content.ReadFromJsonAsync<PartnerKeyList>(cancellationToken),
            "key list",
            cancellationToken);

    public Task<ApiResult<PartnerUsageResponse>> GetUsageAsync(CallerContext caller, CancellationToken cancellationToken) =>
        SendAsync(
            caller,
            () => CreateRequest(HttpMethod.Get, "api/partners/usage", caller),
            response => response.Content.ReadFromJsonAsync<PartnerUsageResponse>(cancellationToken),
            "key usage",
            cancellationToken);

    public Task<ApiResult<CreatedPartnerKey>> CreateKeyAsync(CallerContext caller, string name, CancellationToken cancellationToken) =>
        SendAsync(
            caller,
            () =>
            {
                var request = CreateRequest(HttpMethod.Post, KeysPath, caller);
                request.Content = JsonContent.Create(new CreateKeyRequest(name));
                return request;
            },
            response => response.Content.ReadFromJsonAsync<CreatedPartnerKey>(cancellationToken),
            "key create",
            cancellationToken);

    public async Task<ApiStatus> RevokeKeyAsync(CallerContext caller, Guid id, CancellationToken cancellationToken)
    {
        // 204 has no body: the request stands in for the value.
        var result = await SendAsync(
            caller,
            () => CreateRequest(HttpMethod.Delete, $"{KeysPath}/{id:D}", caller),
            response => Task.FromResult<HttpRequestMessage?>(response.RequestMessage ?? new HttpRequestMessage()),
            "key revoke",
            cancellationToken);
        return result.Status;
    }

    private async Task<ApiResult<T>> SendAsync<T>(
        CallerContext caller,
        Func<HttpRequestMessage> createRequest,
        Func<HttpResponseMessage, Task<T?>> read,
        string operation,
        CancellationToken cancellationToken)
        where T : class
    {
        if (caller.SessionToken is null)
        {
            return new(ApiStatus.Unauthorized);
        }

        try
        {
            using var request = createRequest();
            using var response = await http.SendAsync(request, cancellationToken);
            if (response.IsSuccessStatusCode)
            {
                return await read(response) is { } value ? new(ApiStatus.Ok, value) : new(ApiStatus.Unavailable);
            }

            var status = response.StatusCode switch
            {
                HttpStatusCode.Unauthorized => ApiStatus.Unauthorized,
                HttpStatusCode.Conflict => ApiStatus.LimitReached,
                HttpStatusCode.TooManyRequests => ApiStatus.TooManyRequests,
                HttpStatusCode.NotFound => ApiStatus.NotFound,
                _ => ApiStatus.Unavailable,
            };
            logger.LogWarning("The API answered {Status} to the {Operation}", (int)response.StatusCode, operation);
            return new(status);
        }
        catch (Exception exception) when (IsUnreachable(exception, cancellationToken))
        {
            logger.LogWarning("The {Operation} failed: {Failure}", operation, exception.GetType().Name);
            return new(ApiStatus.Unavailable);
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
