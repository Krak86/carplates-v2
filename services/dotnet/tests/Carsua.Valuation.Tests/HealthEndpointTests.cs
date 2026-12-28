using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Carsua.Valuation.Tests;

public sealed class HealthEndpointTests
{
    [Fact]
    public async Task StaysHealthyWithoutADatabase()
    {
        // Port 1 on loopback: refused at once.
        await using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(host => host.UseSetting("DATABASE_URL", "postgres://u:p@127.0.0.1:1/none"));
        using var client = factory.CreateClient();

        var health = await client.GetFromJsonAsync<HealthResponse>("/healthz", TestContext.Current.CancellationToken);

        Assert.Equal(new HealthResponse("ok", "down"), health);
    }
}
