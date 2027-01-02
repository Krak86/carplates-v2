namespace Carsua.Partners.Configuration;

public sealed class PortalOptions
{
    public const string ApiUrlVariable = "PARTNERS_API_URL";
    public const string SignInUrlVariable = "PARTNERS_SIGN_IN_URL";
    public const string TrustProxyVariable = "TRUST_PROXY";
    public const string OpenApiUrlVariable = "PARTNERS_OPENAPI_URL";
    public const string KeysDirectoryVariable = "PARTNERS_KEYS_DIR";

    /// <summary>The public API's OpenAPI page; in production the portal shares its origin, so a path is enough.</summary>
    public const string DefaultOpenApiUrl = "/.well-known/openapi.json";

    /// <summary>Where the portal reaches the API, server to server.</summary>
    public string ApiUrl { get; set; } = "";

    /// <summary>The carsua sign-in page, as the browser sees it.</summary>
    public string SignInUrl { get; set; } = "";

    /// <summary>Same name as in <c>apps/api/src/env.ts</c>.</summary>
    public string TrustProxy { get; set; } = "";

    public string OpenApiUrl { get; set; } = DefaultOpenApiUrl;

    /// <summary>Where the form-token keys are kept; empty = in memory.</summary>
    public string KeysDirectory { get; set; } = "";

    /// <summary>Read the client IP from <c>X-Forwarded-For</c>: only behind a proxy that overwrites the header.</summary>
    public bool TrustsProxy => TrustProxy is "true" or "1";
}
