using Carsua.Partners.Logging;
using Xunit;

namespace Carsua.Partners.Tests.Logging;

public sealed class LogRedactorTests
{
    public static TheoryData<string, string> Fixture()
    {
        var rows = new TheoryData<string, string>();
        foreach (var line in File.ReadLines(Path.Combine(AppContext.BaseDirectory, "Fixtures", "log-lines.txt")))
        {
            if (line.Length == 0 || line.StartsWith('#')) continue;
            var columns = line.Split('\t');
            rows.Add(columns[0], columns[1]);
        }

        return rows;
    }

    [Theory]
    [MemberData(nameof(Fixture))]
    public void MasksLikeTheTypeScriptRedactor(string raw, string expected) =>
        Assert.Equal(expected, LogRedactor.Redact(raw));

    [Theory]
    [MemberData(nameof(Fixture))]
    public void IsIdempotent(string raw, string expected)
    {
        Assert.NotNull(raw);
        Assert.Equal(expected, LogRedactor.Redact(expected));
    }
}
