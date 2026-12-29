using Carsua.Partners.Configuration;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.DataProtection;

namespace Carsua.Partners.Security;

public static class FormSecurityExtensions
{
    public const string AntiforgeryCookie = "carsua_af";

    public static IServiceCollection AddPortalFormSecurity(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddAntiforgery(options =>
        {
            options.Cookie.Name = AntiforgeryCookie;
            options.Cookie.Path = "/partners";
            options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
        });
        services.AddSingleton<IAntiforgeryAdditionalDataProvider, SessionAntiforgeryData>();

        // The keys only protect form tokens. Without a directory they live in memory and a restart voids open forms.
        var protection = services.AddDataProtection().SetApplicationName("carsua-partners");
        var directory = configuration[PortalOptions.KeysDirectoryVariable];
        if (!string.IsNullOrEmpty(directory))
        {
            protection.PersistKeysToFileSystem(new DirectoryInfo(directory));
        }

        return services;
    }
}
