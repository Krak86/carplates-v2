namespace Carsua.Partners.Tests.Support;

/// <summary>A signed-in partner's usage answers. Synthetic values only.</summary>
public static class UsageApi
{
    public const string SitePrefix = "cua_siteaaaa";

    private const string Me = """{"user":{"id":"1","email":"partner@example.com","name":"Test Partner","role":"user"}}""";

    /// <summary>Three keys: one busy, one unused, one revoked long ago.</summary>
    public const string ThreeKeys = """
        {"from":"2026-11-30","to":"2026-12-29","keys":[
          {"id":"a","name":"My site","prefix":"cua_siteaaaa","dailyQuota":10000,"createdAt":"2026-11-01T10:00:00.000Z",
           "revokedAt":null,"today":7,"days":[{"day":"2026-12-29","count":7},{"day":"2026-12-01","count":1200}]},
          {"id":"b","name":"Unused","prefix":"cua_unusedaa","dailyQuota":10000,"createdAt":"2026-11-02T10:00:00.000Z",
           "revokedAt":null,"today":0,"days":[]},
          {"id":"c","name":"Old revoked","prefix":"cua_revokeda","dailyQuota":10000,"createdAt":"2026-09-01T10:00:00.000Z",
           "revokedAt":"2026-10-01T10:00:00.000Z","today":0,"days":[]}
        ]}
        """;

    public static StubApi Answering(string usage) => new(request =>
        StubApi.Answer(request.RequestUri!.AbsolutePath == "/api/auth/me" ? Me : usage));
}
