using System.Text.RegularExpressions;

namespace Carsua.Partners.Logging;

/// <summary>
/// Partial masking of personal data in log text. A copy of <c>packages/shared/src/log-redact.ts</c> (the source of
/// truth), checked against the same fixture (<c>__fixtures__/log-lines.txt</c>). Same pass order, every pass idempotent.
/// The plate shapes here only decide what to hide in a log line (erring on the side of masking): never use them as
/// plate logic, that stays in TypeScript.
/// </summary>
public static partial class LogRedactor
{
    private const string Redacted = "[redacted]";

    public static string Redact(string text)
    {
        text = SecretHeader().Replace(text, m => $"{m.Groups[1].Value}{m.Groups[2].Value}{Redacted}");
        text = SecretParam().Replace(text, m => $"{m.Groups[1].Value}{m.Groups[2].Value}={Redacted}");
        text = PartnerKey().Replace(text, Redacted);
        text = SharePath().Replace(text, m => $"{m.Groups[1].Value}{Redacted}");
        text = IdPath().Replace(text, m => m.Groups[2].Value.Contains('*')
            ? m.Value
            : $"{m.Groups[1].Value}{MaskAnyIdentifier(m.Groups[2].Value)}");
        text = IdParam().Replace(text, m => m.Groups[3].Value.Contains('*')
            ? m.Value
            : $"{m.Groups[1].Value}{m.Groups[2].Value}{MaskAnyIdentifier(m.Groups[3].Value)}");
        text = BarePath().Replace(text, m => MaskIdentifier(m.Groups[1].Value) is { } masked ? $"/{masked}" : m.Value);
        text = Email().Replace(text, m => MaskEmail(m.Groups[1].Value, m.Groups[2].Value));
        text = Ipv6().Replace(text, m => MaskIpv6(m.Value) ?? m.Value);
        text = Ipv4().Replace(text, m => MaskIpv4(m.Value) ?? m.Value);
        text = VinText().Replace(text, m => m.Value.Any(char.IsAsciiDigit) && m.Value.Any(char.IsAsciiLetter)
            ? Keep(m.Value, 3, 4)
            : m.Value);
        return PlateText().Replace(text, m => FullPlate().IsMatch(Compact(m.Value)) ? Keep(Compact(m.Value), 2, 2) : m.Value);
    }

    private static string Compact(string value) => Spacing().Replace(value, string.Empty);

    /// <summary>Stars everything but the first and last characters; a short value is starred whole.</summary>
    private static string Keep(string value, int head, int tail) =>
        value.Length <= head + tail
            ? new string('*', value.Length)
            : $"{value[..head]}{new string('*', value.Length - head - tail)}{value[^tail..]}";

    private static string? MaskIdentifier(string raw)
    {
        var text = Uri.UnescapeDataString(raw);
        if (Vin().IsMatch(Compact(text))) return Keep(Compact(text), 3, 4);
        var plate = Compact(text).Replace("-", string.Empty);
        return FullPlate().IsMatch(plate) || OtherPlate().IsMatch(plate) ? Keep(Compact(text), 2, 2) : null;
    }

    private static string MaskAnyIdentifier(string raw) => MaskIdentifier(raw) ?? Keep(raw, 2, 2);

    private static string MaskEmail(string local, string domain)
    {
        var labels = domain.Split('.');
        var tld = labels.Length > 1 ? $".{labels[^1]}" : string.Empty;
        return $"{local[0]}***@{domain[0]}***{tld}";
    }

    private static string? MaskIpv4(string ip)
    {
        var octets = ip.Split('.');
        return octets.Length == 4 && octets.All(o => byte.TryParse(o, out _))
            ? $"{octets[0]}.{octets[1]}.{octets[2]}.0"
            : null;
    }

    private static string? MaskIpv6(string ip)
    {
        var halves = ip.ToLowerInvariant().Split("::");
        if (halves.Length > 2) return null;
        var head = halves[0].Length > 0 ? halves[0].Split(':') : [];
        var tail = halves.Length == 2 && halves[1].Length > 0 ? halves[1].Split(':') : [];
        string[] groups = [.. head, .. tail];
        if (!groups.All(g => g.Length is >= 1 and <= 4 && g.All(char.IsAsciiHexDigit))) return null;
        if (halves.Length == 1 ? groups.Length != 8 : groups.Length > 7) return null;
        string[] full = halves.Length == 1 ? groups : [.. head, .. Enumerable.Repeat("0", 8 - groups.Length), .. tail];
        var kept = full.Take(3).Select(g => g.TrimStart('0') is { Length: > 0 } trimmed ? trimmed : "0");
        return $"{string.Join(':', kept)}::";
    }

    [GeneratedRegex("""\b(authorization|set-cookie|cookie)(["']?\s*[:=]\s*["']?)[^\r\n"'}]*""", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex SecretHeader();

    [GeneratedRegex("""(^|[?&;\s"'])((?:access_|refresh_|id_)?token|code|password|secret|api_?key|sig|signature)=[^&\s"'#]*""", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex SecretParam();

    /// <summary>A partner API key anywhere in a line, header name or not.</summary>
    [GeneratedRegex("(?<![A-Za-z0-9_])cua_[A-Za-z0-9_-]{20,}")]
    private static partial Regex PartnerKey();

    [GeneratedRegex("(/api/shares/)[A-Za-z0-9_-]{20,}")]
    private static partial Regex SharePath();

    [GeneratedRegex("""(/(?:api/(?:plate|vin|card|ria-check)|og)/)([^/?#\s"'\\]*[0-9][^/?#\s"'\\]*)""")]
    private static partial Regex IdPath();

    [GeneratedRegex("""(^|[?&;\s"'])((?:plate|vin|q|query)=)([^&\s"'#]+)""", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex IdParam();

    [GeneratedRegex("""(?<=^|[\s"'])/([^/?#\s"'\\]*[0-9][^/?#\s"'\\]*)(?=[?#\s"'\\]|$)""")]
    private static partial Regex BarePath();

    [GeneratedRegex(@"(?<![A-Za-z0-9_.%+-])([A-Za-z0-9_.%+-]+)@([A-Za-z0-9-][A-Za-z0-9.-]*\.[A-Za-z]{2,})(?![A-Za-z0-9_-])")]
    private static partial Regex Email();

    [GeneratedRegex(@"(?<![A-Za-z0-9_:.])(?:(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}|(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{0,4}::(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{0,4})(?![A-Za-z0-9_:.])", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Ipv6();

    [GeneratedRegex(@"(?<![0-9.])(?:[0-9]{1,3}\.){3}[0-9]{1,3}(?![0-9]|\.[0-9])")]
    private static partial Regex Ipv4();

    [GeneratedRegex("(?<![A-Za-z0-9])[A-HJ-NPR-Z0-9]{17}(?![A-Za-z0-9])", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex VinText();

    [GeneratedRegex("^[A-HJ-NPR-Z0-9]{17}$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Vin();

    [GeneratedRegex(@"(?<![\p{L}0-9])[\p{L}0-9]{2}(?: ?[\p{L}0-9]{4} ?[\p{L}0-9]{2})(?![\p{L}0-9])")]
    private static partial Regex PlateText();

    /// <summary>The 8-character shapes.</summary>
    [GeneratedRegex(@"^(?:\p{L}{2}[0-9]{4}\p{L}{2}|[0-9]{2}\p{L}{2}[0-9]{4}|\p{L}{4}[0-9]{4})$")]
    private static partial Regex FullPlate();

    /// <summary>Soviet and short-series shapes, only tried on a URL segment or parameter.</summary>
    [GeneratedRegex(@"^(?:[0-9]{4,5}\p{L}{2,3}|\p{L}[0-9]{4}\p{L}{2}|\p{L}{1,3}[0-9]{3,6}\p{L}{0,3})$")]
    private static partial Regex OtherPlate();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spacing();
}
