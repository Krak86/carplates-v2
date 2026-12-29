using System.Security.Cryptography;
using System.Text;
using Carsua.Partners.Api;
using Microsoft.AspNetCore.Antiforgery;

namespace Carsua.Partners.Security;

/// <summary>Ties a form token to the carsua session it was rendered for.</summary>
/// <remarks>
/// The portal has no ASP.NET identity to bind to, and a sibling subdomain can plant cookies: without this an attacker
/// could plant their own antiforgery cookie and submit their own token with the visitor's session.
/// </remarks>
public sealed class SessionAntiforgeryData : IAntiforgeryAdditionalDataProvider
{
    public string GetAdditionalData(HttpContext context)
    {
        var token = context.Request.Cookies[CallerContext.SessionCookie];
        return string.IsNullOrEmpty(token) ? "" : Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
    }

    public bool ValidateAdditionalData(HttpContext context, string additionalData) =>
        CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(additionalData),
            Encoding.UTF8.GetBytes(GetAdditionalData(context)));
}
