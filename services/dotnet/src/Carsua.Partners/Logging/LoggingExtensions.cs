using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Console;

namespace Carsua.Partners.Logging;

public static class LoggingExtensions
{
    /// <summary>Replaces every provider with the masked JSON console.</summary>
    public static ILoggingBuilder AddCarsuaConsole(this ILoggingBuilder logging)
    {
        logging.ClearProviders();
        logging.AddConsole(options => options.FormatterName = RedactingJsonFormatter.FormatterName);
        logging.AddConsoleFormatter<RedactingJsonFormatter, ConsoleFormatterOptions>();
        // Per-request lines of the framework would log every URL and every health probe.
        logging.AddFilter("Microsoft.AspNetCore", LogLevel.Warning);
        return logging;
    }
}
