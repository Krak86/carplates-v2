using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Carsua.Partners.Tests;

public sealed class AppTests
{
    [Theory]
    [InlineData("/healthz", "ok")]
    [InlineData("/partners", "carsua.app partners")]
    public async Task Answers(string path, string expected)
    {
        await using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var body = await client.GetStringAsync(path, TestContext.Current.CancellationToken);

        Assert.Contains(expected, body);
    }
}
