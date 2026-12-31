namespace Carsua.Partners.Api;

/// <summary>The fields of <c>sessionUserSchema</c> (<c>packages/shared/src/account.ts</c>) the portal shows.</summary>
public sealed record SessionUser(string Id, string? Email, string? Name, string? AvatarUrl);
