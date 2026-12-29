using Carsua.Partners.Configuration;
using Microsoft.Extensions.Options;

namespace Carsua.Partners.Api;

public static class CarsuaApiExtensions
{
    public static IServiceCollection AddCarsuaApi(this IServiceCollection services)
    {
        services.AddHttpClient<CarsuaApiClient>((provider, client) =>
            {
                var url = provider.GetRequiredService<IOptions<PortalOptions>>().Value.ApiUrl;
                client.BaseAddress = new Uri(url.EndsWith('/') ? url : url + "/");
                client.Timeout = TimeSpan.FromSeconds(5);
                client.MaxResponseContentBufferSize = 1_048_576;
            })
            // No cookie jar: handlers are pooled across visitors, so a stored cookie would reach someone else.
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { UseCookies = false, AllowAutoRedirect = false })
            // The factory's loggers print request headers at Trace, the session cookie with them.
            .RemoveAllLoggers();
        return services;
    }
}
