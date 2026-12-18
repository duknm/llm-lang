using System.Text.Json.Serialization;

namespace CodeForge.Application.Dashboard.Dtos;

/// <summary>
/// One property per verdict so the JSON always has all seven keys. Names are fixed because the
/// camelCase policy would turn "AC" into "ac", while the frontend expects the verdict values.
/// </summary>
public record VerdictCounts(
    [property: JsonPropertyName("AC")] int AC,
    [property: JsonPropertyName("WA")] int WA,
    [property: JsonPropertyName("TLE")] int TLE,
    [property: JsonPropertyName("MLE")] int MLE,
    [property: JsonPropertyName("RE")] int RE,
    [property: JsonPropertyName("CE")] int CE,
    [property: JsonPropertyName("IE")] int IE);
