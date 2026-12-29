using System.Globalization;
using Microsoft.AspNetCore.Localization;

namespace Carsua.Partners.Localization;

/// <summary>ua / ru / en as in apps/web (<c>?lang=</c>); .NET calls Ukrainian <c>uk</c>.</summary>
public static class PortalCultures
{
    public const string QueryKey = "lang";
    public const string CookieName = "carsua_lang";

    /// <summary>The web's language codes, in the order of the switcher.</summary>
    public static IReadOnlyList<string> Languages { get; } = ["ua", "ru", "en"];

    public static string CurrentLanguage => CultureInfo.CurrentUICulture.TwoLetterISOLanguageName switch
    {
        "ru" => "ru",
        "en" => "en",
        _ => "ua",
    };

    public static RequestLocalizationOptions CreateOptions()
    {
        string[] cultures = ["uk", "ru", "en"];
        var options = new RequestLocalizationOptions()
            .SetDefaultCulture(cultures[0])
            .AddSupportedCultures(cultures)
            .AddSupportedUICultures(cultures);

        // ?lang= wins, then the choice remembered from it, then the browser.
        options.RequestCultureProviders =
        [
            new CustomRequestCultureProvider(context =>
                Task.FromResult(Result(context.Request.Query[QueryKey]) ?? Result(context.Request.Cookies[CookieName]))),
            new AcceptLanguageHeaderRequestCultureProvider(),
        ];
        return options;
    }

    public static void RememberChoice(HttpContext context, bool secure)
    {
        var language = context.Request.Query[QueryKey].ToString();
        if (Languages.Contains(language))
        {
            context.Response.Cookies.Append(CookieName, language, new CookieOptions
            {
                Path = "/partners",
                MaxAge = TimeSpan.FromDays(365),
                SameSite = SameSiteMode.Lax,
                HttpOnly = true,
                Secure = secure,
            });
        }
    }

    private static ProviderCultureResult? Result(string? language) => language switch
    {
        "ua" => new ProviderCultureResult("uk"),
        "ru" or "en" => new ProviderCultureResult(language),
        _ => null,
    };
}
