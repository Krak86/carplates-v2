namespace Carsua.Partners.Hosting;

/// <summary>
/// The image's <c>HEALTHCHECK</c>: chiseled images have no shell or curl, so the app runs itself with
/// <see cref="Argument"/> and asks its own <c>/healthz</c>.
/// </summary>
public static class HealthProbe
{
    public const string Argument = "--healthcheck";

    public static async Task<int> RunAsync()
    {
        var ports = Environment.GetEnvironmentVariable("ASPNETCORE_HTTP_PORTS");
        var port = ports?.Split(';')[0] is { Length: > 0 } first ? first : "8080";
        using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(4) };
        try
        {
            using var response = await client.GetAsync(new Uri($"http://127.0.0.1:{port}/healthz"));
            return response.IsSuccessStatusCode ? 0 : 1;
        }
        catch (Exception exception) when (exception is HttpRequestException or TaskCanceledException)
        {
            return 1;
        }
    }
}
