namespace Carsua.Partners.Components.Shared;

public sealed class CreateKeyForm
{
    /// <summary><c>PARTNER_KEY_NAME_MAX</c> in <c>packages/shared/src/partners.ts</c>.</summary>
    public const int NameMaxLength = 60;

    public string? Name { get; set; }
}
