namespace Carsua.Partners.Configuration;

public static class PortalOptionsExtensions
{
    /// <summary>The portal's env list; a missing or malformed value stops the start.</summary>
    public static IServiceCollection AddPortalOptions(this IServiceCollection services)
    {
        // The messages name the variable and never its value: a startup failure is printed outside the redacting logger.
        services.AddOptions<PortalOptions>()
            .Configure<IConfiguration>((options, configuration) =>
            {
                options.ApiUrl = configuration[PortalOptions.ApiUrlVariable] ?? "";
                options.SignInUrl = configuration[PortalOptions.SignInUrlVariable] ?? "";
                options.TrustProxy = configuration[PortalOptions.TrustProxyVariable] ?? "";
                options.OpenApiUrl = configuration[PortalOptions.OpenApiUrlVariable] is { Length: > 0 } openApi
                    ? openApi
                    : PortalOptions.DefaultOpenApiUrl;
                options.KeysDirectory = configuration[PortalOptions.KeysDirectoryVariable] ?? "";
            })
            .Validate(o => IsHttpUrl(o.ApiUrl), $"{PortalOptions.ApiUrlVariable} must be an absolute http(s) URL")
            .Validate(o => IsHttpUrl(o.SignInUrl), $"{PortalOptions.SignInUrlVariable} must be an absolute http(s) URL")
            .Validate(
                o => o.TrustProxy is "" or "true" or "false" or "1" or "0",
                $"{PortalOptions.TrustProxyVariable} must be true, false, 1, 0 or empty")
            .Validate(
                o => o.OpenApiUrl == PortalOptions.DefaultOpenApiUrl || IsHttpUrl(o.OpenApiUrl),
                $"{PortalOptions.OpenApiUrlVariable} must be an absolute http(s) URL or empty")
            .Validate(
                o => o.KeysDirectory.Length == 0 || Directory.Exists(o.KeysDirectory),
                $"{PortalOptions.KeysDirectoryVariable} must be an existing directory or empty")
            .ValidateOnStart();
        return services;
    }

    private static bool IsHttpUrl(string value) =>
        Uri.TryCreate(value, UriKind.Absolute, out var url)
        && (url.Scheme == Uri.UriSchemeHttp || url.Scheme == Uri.UriSchemeHttps)
        && url.UserInfo.Length == 0
        && url.Query.Length == 0
        && url.Fragment.Length == 0;
}
