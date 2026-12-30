// LỊCH SỬ THAY ĐỔI
// 2026-12-30: lời báo không kèm khoảng trắng quanh đáp án
// 2026-12-30: tạo file, đọc và so các câu trả lời là số

using System.Numerics;
using System.Text.RegularExpressions;

namespace Llm.Application.Quizzes;

/// <summary>
/// Reads what was typed as an exact number: "0,5", "0.5", "1/2" and "2/4" are the same. Never uses double or decimal.
/// The frontend has the same reader (numberAnswer.ts), only for hints. Both run number-cases.json.
/// </summary>
public static class NumberAnswer
{
    public const int MaxNumbers = 6;

    private const string Group = "[1-9][0-9]{0,2}";

    // [0-9], because \d also takes the digits of other scripts. \z, because $ also matches before a line end.
    private static readonly Regex Signed = new(@"^([-\u2212\u2013+]?) ?([0-9].*)\z");
    private static readonly Regex Plain = new(@"^([0-9]+)(?:[.,]([0-9]+))?\z");
    private static readonly Regex Mixed = new(@"^([1-9][0-9]*) ([1-9][0-9]*)\z");
    private static readonly Regex Whole = new(@"^[1-9][0-9]*\z");

    /// <summary>With separators between groups of three. One comma alone is always a decimal sign.</summary>
    private static readonly Regex[] Grouped =
    [
        new($@"^({Group}(?:\.[0-9]{{3}})+)(?:,([0-9]+))?\z"),
        new($@"^({Group}(?:,[0-9]{{3}}){{2,}})\z"),
        new($@"^({Group}(?:,[0-9]{{3}})+)\.([0-9]+)\z"),
        new($@"^({Group}(?: [0-9]{{3}})+)(?:[.,]([0-9]+))?\z"),
    ];

    /// <summary>In lowest terms, with a positive denominator.</summary>
    private readonly record struct Fraction(BigInteger Numerator, BigInteger Denominator)
    {
        public static Fraction Of(BigInteger numerator, BigInteger denominator)
        {
            var divisor = BigInteger.GreatestCommonDivisor(numerator, denominator);
            return new Fraction(numerator / divisor, denominator / divisor);
        }

        public override string ToString() => $"{Numerator}/{Denominator}";
    }

    /// <summary>
    /// Every number in the text, each with all its meanings as "numerator/denominator" in lowest terms: "1.234" may be 1234
    /// or 1,234. Null when it cannot be read.
    /// </summary>
    public static IReadOnlyList<IReadOnlyList<string>>? Read(string text) =>
        ReadNumbers(text)?.Select(meanings => meanings.Select(m => m.ToString()).ToList()).ToList();

    /// <summary>The same numbers in any order. A number with several meanings counts when one of them is right.</summary>
    public static bool Matches(string answer, string given)
    {
        if (ReadNumbers(answer) is not { } expected || ReadNumbers(given) is not { } numbers || expected.Count != numbers.Count)
            return false;

        var isUsed = new bool[expected.Count];
        return MatchFrom(0);

        bool MatchFrom(int index)
        {
            if (index == numbers.Count)
                return true;
            for (var i = 0; i < expected.Count; i++)
            {
                if (isUsed[i] || !expected[i].Intersect(numbers[index]).Any())
                    continue;
                isUsed[i] = true;
                if (MatchFrom(index + 1))
                    return true;
                isUsed[i] = false;
            }
            return false;
        }
    }

    /// <summary>
    /// The same for texts with the same numbers. With all meanings, so "1.234" is neither "1234" nor "1,234". Null when it
    /// cannot be read.
    /// </summary>
    public static string? KeyOf(string text) =>
        Read(text) is not { } numbers
            ? null
            : string.Join(';', numbers
                .Select(meanings => string.Join('|', meanings.Order(StringComparer.Ordinal))).Order(StringComparer.Ordinal));

    /// <summary>Why the text cannot be an accepted answer, or null: each number needs exactly one meaning.</summary>
    public static string? FindProblem(string answer)
    {
        answer = answer.Trim();
        if (answer.Count(c => c == ';') >= MaxNumbers)
            return $"Đáp án \"{answer}\" có quá nhiều số, tối đa {MaxNumbers} số.";
        if (ReadNumbers(answer) is not { } numbers)
            return $"Đáp án \"{answer}\" không đọc được thành số. Viết như 0,5 hoặc 1/2 hoặc -3, không ghi đơn vị.";
        return numbers.FirstOrDefault(meanings => meanings.Count > 1) is { } unclear
            ? $"Đáp án \"{answer}\" có nhiều cách hiểu. Hãy viết {string.Join(" hoặc ", unclear.Select(Write))}."
            : null;
    }

    private static List<List<Fraction>>? ReadNumbers(string text)
    {
        var parts = QuizGrading.CleanLine(text).Split(';', StringSplitOptions.TrimEntries);
        if (parts.Length > MaxNumbers)
            return null;
        var numbers = parts.Select(ReadNumber).ToList();
        return numbers.All(meanings => meanings.Count > 0) ? numbers : null;
    }

    private static List<Fraction> ReadNumber(string text)
    {
        if (Signed.Match(text) is not { Success: true } match)
            return [];
        BigInteger sign = match.Groups[1].Value is "" or "+" ? 1 : -1;
        var sides = match.Groups[2].Value.Split('/', StringSplitOptions.TrimEntries);
        var meanings = new List<Fraction>();
        if (sides.Length == 1)
        {
            meanings.AddRange(ReadDecimal(sides[0]));
        }
        else if (sides.Length == 2)
        {
            var denominators = ReadDecimal(sides[1]).Where(d => !d.Numerator.IsZero).ToList();
            meanings.AddRange(
                from n in ReadDecimal(sides[0])
                from d in denominators
                select Fraction.Of(n.Numerator * d.Denominator, n.Denominator * d.Numerator));
            // "1 1/2"
            if (Mixed.Match(sides[0]) is { Success: true } mixed && Whole.IsMatch(sides[1]))
            {
                var (numerator, denominator) = (BigInteger.Parse(mixed.Groups[2].Value), BigInteger.Parse(sides[1]));
                if (numerator < denominator)
                    meanings.Add(Fraction.Of(BigInteger.Parse(mixed.Groups[1].Value) * denominator + numerator, denominator));
            }
        }
        return meanings.Select(m => m with { Numerator = sign * m.Numerator }).Distinct().ToList();
    }

    /// <summary>All meanings of a number without a sign or a fraction bar.</summary>
    private static IEnumerable<Fraction> ReadDecimal(string text) =>
        Grouped.Append(Plain).Select(pattern => pattern.Match(text)).Where(match => match.Success).Select(match =>
        {
            var digits = string.Concat(match.Groups[1].Value.Where(char.IsAsciiDigit));
            var decimals = match.Groups[2].Value;
            return Fraction.Of(BigInteger.Parse(digits + decimals), BigInteger.Pow(10, decimals.Length));
        });

    /// <summary>In a way that has only one meaning: as a decimal number when it ends, or else as a fraction.</summary>
    private static string Write(Fraction value)
    {
        var (twos, fives, rest) = (0, 0, value.Denominator);
        for (; rest.IsEven; rest /= 2)
            twos++;
        for (; rest % 5 == 0; rest /= 5)
            fives++;
        if (!rest.IsOne)
            return value.ToString();

        var length = Math.Max(twos, fives);
        var digits = BigInteger.Abs(value.Numerator * BigInteger.Pow(10, length) / value.Denominator)
            .ToString().PadLeft(length + 1, '0');
        return (value.Numerator.Sign < 0 ? "-" : "") + digits[..^length] + (length == 0 ? "" : $",{digits[^length..]}");
    }
}
