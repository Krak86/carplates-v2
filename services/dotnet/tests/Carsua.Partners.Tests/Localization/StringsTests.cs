using System.Globalization;
using Carsua.Partners.Resources;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Localization;
using Xunit;

namespace Carsua.Partners.Tests.Localization;

public sealed class StringsTests
{
    [Fact]
    public void EveryLanguageHasEveryString()
    {
        using var provider = new ServiceCollection().AddLogging().AddLocalization().BuildServiceProvider();
        var localizer = provider.GetRequiredService<IStringLocalizer<Strings>>();

        // Ukrainian is the neutral resource: there is no "uk" satellite to read without parents.
        var ukrainian = Read(localizer, "");
        Assert.NotEmpty(ukrainian);
        foreach (var culture in (string[])["ru", "en"])
        {
            var other = Read(localizer, culture);
            Assert.Equal(ukrainian.Keys.Order(), other.Keys.Order());
            Assert.All(other.Values, value => Assert.DoesNotContain('—', value));
        }

        Assert.All(ukrainian.Values, value => Assert.DoesNotContain('—', value));
    }

    private static Dictionary<string, string> Read(IStringLocalizer localizer, string culture)
    {
        CultureInfo.CurrentUICulture = new CultureInfo(culture);
        return localizer.GetAllStrings(includeParentCultures: false).ToDictionary(s => s.Name, s => s.Value);
    }
}
