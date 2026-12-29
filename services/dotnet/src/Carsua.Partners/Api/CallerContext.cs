using System.Net;
using System.Text.RegularExpressions;

namespace Carsua.Partners.Api;

/// <summary>What of the browser's request goes on to the API: the session cookie and the client IP, nothing else.</summary>
/// <remarks>Not a record: a generated <c>ToString</c> would print the session token.</remarks>
public sealed partial class CallerContext(string? sessionToken, IPAddress? clientIp)
{
    /// <summary><c>SESSION_COOKIE</c> in <c>apps/api/src/auth/session-cookie.ts</c>.</summary>
    public const string SessionCookie = "carsua_sid";

    public string? SessionToken { get; } = sessionToken;

    public IPAddress? ClientIp { get; } = clientIp;

    public static CallerContext From(HttpContext context, bool trustProxy)
    {
        var token = context.Request.Cookies[SessionCookie];
        return new CallerContext(
            token is not null && TokenPattern().IsMatch(token) ? token : null,
            ResolveClientIp(context, trustProxy));
    }

    private static IPAddress? ResolveClientIp(HttpContext context, bool trustProxy)
    {
        var address = context.Connection.RemoteIpAddress;
        if (trustProxy)
        {
            var first = context.Request.Headers["X-Forwarded-For"].ToString().Split(',')[0].Trim();
            if (IPAddress.TryParse(first, out var forwarded))
            {
                address = forwarded;
            }
        }

        return address is { IsIPv4MappedToIPv6: true } ? address.MapToIPv4() : address;
    }

    // The API's own check (`readSessionCookie`): anything else could not be a session and could break the header.
    [GeneratedRegex(@"\A[A-Za-z0-9_-]{20,100}\z")]
    private static partial Regex TokenPattern();
}
