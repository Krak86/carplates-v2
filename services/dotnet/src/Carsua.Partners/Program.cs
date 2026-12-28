using Carsua.Partners.Components;
using Carsua.Shared.Hosting;
using Carsua.Shared.Logging;

if (args is [HealthProbe.Argument])
{
    return await HealthProbe.RunAsync();
}

var builder = WebApplication.CreateSlimBuilder(args);
builder.Logging.AddCarsuaConsole();
builder.Services.AddCarsuaShutdown();
builder.Services.AddRazorComponents();

var app = builder.Build();
app.UseAntiforgery();
app.MapGet("/healthz", () => Results.Ok(new { status = "ok" }));
app.MapRazorComponents<App>();
await app.RunAsync();
return 0;
