using Carsua.Partners.Api;
using Carsua.Partners.Components;
using Carsua.Partners.Configuration;
using Carsua.Partners.Hosting;
using Carsua.Partners.Localization;
using Carsua.Partners.Logging;
using Carsua.Partners.Security;
using Microsoft.Extensions.Options;

if (args is [HealthProbe.Argument])
{
    return await HealthProbe.RunAsync();
}

var builder = WebApplication.CreateSlimBuilder(args);
builder.Logging.AddCarsuaConsole();
builder.Services.AddCarsuaShutdown();
builder.Services.AddPortalOptions();
builder.Services.AddCarsuaApi();
builder.Services.AddLocalization();
builder.Services.AddRazorComponents().AddInteractiveServerComponents();
builder.Services.AddPortalFormSecurity(builder.Configuration);

var app = builder.Build();
app.UseBlazorUnderPortalPath();
app.UseRouting();
app.UseRequestLocalization(PortalCultures.CreateOptions());
app.Use((context, next) =>
{
    var options = context.RequestServices.GetRequiredService<IOptions<PortalOptions>>().Value;
    // TLS ends at the proxy: without this the antiforgery cookie would not be marked Secure.
    if (options.TrustsProxy && context.Request.Headers["X-Forwarded-Proto"] == "https")
    {
        context.Request.Scheme = Uri.UriSchemeHttps;
    }

    PortalCultures.RememberChoice(context, secure: options.TrustsProxy);
    context.Response.OnStarting(() =>
    {
        // Pages show who is signed in: no cache may keep them.
        if (context.Response.ContentType?.StartsWith("text/html", StringComparison.Ordinal) == true)
        {
            context.Response.Headers.CacheControl = "no-store";
        }

        return Task.CompletedTask;
    });
    return next(context);
});
app.UseAntiforgery();
app.MapGet("/healthz", () => Results.Ok(new { status = "ok" }));
app.MapStaticAssets();
app.MapRazorComponents<App>().AddInteractiveServerRenderMode();
await app.RunAsync();
return 0;
