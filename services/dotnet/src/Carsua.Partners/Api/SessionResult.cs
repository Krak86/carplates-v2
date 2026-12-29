namespace Carsua.Partners.Api;

public sealed record SessionResult(SessionStatus Status, SessionUser? User)
{
    public static SessionResult Anonymous { get; } = new(SessionStatus.Anonymous, null);

    public static SessionResult Unavailable { get; } = new(SessionStatus.Unavailable, null);

    public static SessionResult SignedIn(SessionUser user) => new(SessionStatus.SignedIn, user);
}
