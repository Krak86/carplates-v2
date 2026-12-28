using Carsua.Shared.Data;
using Carsua.Shared.Hosting;
using Carsua.Shared.Logging;
using Carsua.Valuation;

if (args is [HealthProbe.Argument])
{
    return await HealthProbe.RunAsync();
}

var builder = WebApplication.CreateSlimBuilder(args);
builder.Logging.AddCarsuaConsole();
builder.Services.AddCarsuaShutdown().AddCarsuaDatabase();

var app = builder.Build();
app.MapHealth();
await app.RunAsync();
return 0;
