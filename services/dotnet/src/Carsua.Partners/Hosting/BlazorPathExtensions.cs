namespace Carsua.Partners.Hosting;

public static class BlazorPathExtensions
{
    /// <summary>
    /// Serves Blazor's script and circuit under <c>/partners/</c> too (the page's <c>&lt;base href&gt;</c>): the proxy
    /// then needs one path, and the circuit gets the <c>carsua_lang</c> cookie. Call it before <c>UseRouting</c>.
    /// </summary>
    public static IApplicationBuilder UseBlazorUnderPortalPath(this IApplicationBuilder app) =>
        app.Use((context, next) =>
        {
            if (context.Request.Path.StartsWithSegments("/partners", out var rest)
                && (rest.StartsWithSegments("/_framework") || rest.StartsWithSegments("/_blazor")))
            {
                context.Request.Path = rest;
            }

            return next(context);
        });
}
