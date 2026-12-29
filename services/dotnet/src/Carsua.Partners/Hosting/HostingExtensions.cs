using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Carsua.Partners.Hosting;

public static class HostingExtensions
{
    /// <summary>Kept under the containers' <c>stop_grace_period</c> (30 s).</summary>
    public static IServiceCollection AddCarsuaShutdown(this IServiceCollection services) =>
        services.Configure<HostOptions>(options => options.ShutdownTimeout = TimeSpan.FromSeconds(25));
}
