using System.Text.Json;
using Carsua.Partners.Api;
using Carsua.Partners.Components.Shared;
using Xunit;

namespace Carsua.Partners.Tests.Contracts;

/// <summary>The portal's records against <c>contracts/schemas</c>, generated from <c>partners.ts</c>.</summary>
public sealed class PartnerContractTests
{
    [Fact]
    public void ReadsEveryFieldOfAListedKey() =>
        AssertSameFields(typeof(PartnerKey), Read("partner-key-list-response").GetProperty("properties").GetProperty("keys").GetProperty("items"));

    [Fact]
    public void ReadsEveryFieldOfACreatedKey() =>
        AssertSameFields(typeof(CreatedPartnerKey), Read("partner-key-created-response"));

    [Fact]
    public void ReadsEveryFieldOfTheUsage()
    {
        var schema = Read("partner-usage-response");
        var key = schema.GetProperty("properties").GetProperty("keys").GetProperty("items");

        AssertSameFields(typeof(PartnerUsageResponse), schema);
        AssertSameFields(typeof(PartnerKeyUsage), key);
        AssertSameFields(typeof(PartnerUsageDay), key.GetProperty("properties").GetProperty("days").GetProperty("items"));
    }

    [Fact]
    public void SendsTheCreateRequestTheApiExpects()
    {
        var schema = Read("partner-key-create-request");

        AssertSameFields(typeof(CreateKeyRequest), schema);
        Assert.Equal(CreateKeyForm.NameMaxLength, schema.GetProperty("properties").GetProperty("name").GetProperty("maxLength").GetInt32());
    }

    private static void AssertSameFields(Type type, JsonElement schema) =>
        Assert.Equal(
            schema.GetProperty("required").EnumerateArray().Select(name => name.GetString()!).Order(),
            type.GetProperties().Select(property => JsonNamingPolicy.CamelCase.ConvertName(property.Name)).Order());

    private static JsonElement Read(string name)
    {
        using var document = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Fixtures", $"{name}.json")));
        return document.RootElement.Clone();
    }
}
