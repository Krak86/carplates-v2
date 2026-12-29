namespace Carsua.Partners.Configuration;

public sealed class PortalOptions
{
    public const string ApiUrlVariable = "PARTNERS_API_URL";
    public const string SignInUrlVariable = "PARTNERS_SIGN_IN_URL";
    public const string TrustProxyVariable = "TRUST_PROXY";

    /// <summary>Where the portal reaches the API, server to server.</summary>
    public string ApiUrl { get; set; } = "";

    /// <summary>The carsua sign-in page, as the browser sees it.</summary>
    public string SignInUrl { get; set; } = "";

    /// <summary>Same name as in <c>apps/api/src/env.ts</c>.</summary>
    public string TrustProxy { get; set; } = "";

    /// <summary>Read the client IP from <c>X-Forwarded-For</c>: only behind a proxy that overwrites the header.</summary>
    public bool TrustsProxy => TrustProxy is "true" or "1";
}
