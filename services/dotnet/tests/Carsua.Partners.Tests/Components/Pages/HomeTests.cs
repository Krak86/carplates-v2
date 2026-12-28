using Bunit;
using Carsua.Partners.Components.Pages;
using Xunit;

namespace Carsua.Partners.Tests.Components.Pages;

public sealed class HomeTests : BunitContext
{
    [Fact]
    public void ShowsOneHeading()
    {
        var page = Render<Home>();

        Assert.Equal("carsua.app partners", page.Find("h1").TextContent);
    }
}
