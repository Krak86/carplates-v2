using System.Text.Json;
using Carsua.Partners.Logging;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Carsua.Partners.Tests.Logging;

public sealed class RedactingJsonFormatterTests
{
    [Fact]
    public void WritesOneMaskedJsonLine()
    {
        using var writer = new StringWriter();
        var entry = new LogEntry<string>(
            LogLevel.Error, "Plate AA1234BB", default, "lookup AA1234BB for someone@example.com",
            new InvalidOperationException("boom 203.0.113.42"), (state, _) => state);

        new RedactingJsonFormatter().Write(in entry, null, writer);

        var line = writer.ToString().TrimEnd();
        Assert.DoesNotContain('\n', line);
        using var json = JsonDocument.Parse(line);
        Assert.Equal("Error", json.RootElement.GetProperty("level").GetString());
        Assert.Equal("Plate AA****BB", json.RootElement.GetProperty("category").GetString());
        Assert.Equal("lookup AA****BB for s***@e***.com", json.RootElement.GetProperty("message").GetString());
        Assert.Contains("203.0.113.0", json.RootElement.GetProperty("exception").GetString());
        Assert.DoesNotContain("203.0.113.42", line);
    }
}
