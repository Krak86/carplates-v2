using System.Text.Json.Serialization;

namespace Carsua.Partners.Api;

/// <summary><c>GET /api/auth/me</c>. <c>user</c> must be there: a body without it is not an answer.</summary>
public sealed record SessionResponse([property: JsonRequired] SessionUser? User);
