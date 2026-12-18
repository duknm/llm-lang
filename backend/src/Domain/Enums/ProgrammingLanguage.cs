using System.Text.Json.Serialization;

namespace CodeForge.Domain.Enums;

public enum ProgrammingLanguage
{
    [JsonStringEnumMemberName("cpp")]
    Cpp,

    [JsonStringEnumMemberName("python")]
    Python,

    [JsonStringEnumMemberName("java")]
    Java,

    [JsonStringEnumMemberName("c")]
    C,
}
