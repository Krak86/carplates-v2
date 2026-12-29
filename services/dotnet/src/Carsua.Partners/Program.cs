using Carsua.Partners.Api;
using Carsua.Partners.Components;
using Carsua.Partners.Configuration;
using Carsua.Partners.Localization;
using Carsua.Shared.Hosting;
using Carsua.Shared.Logging;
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
builder.Services.AddRazorComponents();

var app = builder.Build();
app.UseRequestLocalization(PortalCultures.CreateOptions());
app.Use((context, next) =>
{
    var options = context.RequestServices.GetRequiredService<IOptions<PortalOptions>>().Value;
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
app.MapRazorComponents<App>();
await app.RunAsync();
return 0;
