// LỊCH SỬ THAY ĐỔI
// 2026-12-25: tạo file

using System.Globalization;
using System.Security.Cryptography;

namespace Llm.Application.Courses;

/// <summary>Codes that let people into a private course.</summary>
public static class InviteCode
{
    public const int Length = 10;

    /// <summary>Without characters that are easily confused: 0 and O, 1, I and L.</summary>
    public const string Alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

    public static string Generate() => RandomNumberGenerator.GetString(Alphabet, Length);

    /// <summary>What someone typed, as it is stored: upper case, no spaces or dashes. Null when it cannot be a code.</summary>
    public static string? Normalize(string typed)
    {
        var code = string.Concat(typed.Where(c =>
            !char.IsWhiteSpace(c) && char.GetUnicodeCategory(c) != UnicodeCategory.DashPunctuation)).ToUpperInvariant();
        return code.Length == Length && code.All(Alphabet.Contains) ? code : null;
    }
}
