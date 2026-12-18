using CodeForge.Domain.Enums;

namespace CodeForge.Application.Judging;

public static class OutputComparer
{
    public static bool Matches(string actual, string expected) =>
        string.Equals(Normalize(actual), Normalize(expected), StringComparison.Ordinal);

    /// <summary>A test that ran fine but printed the wrong answer is WA; any other verdict stays as the judge reported it.</summary>
    public static Verdict Grade(JudgeCaseResult result, string expectedOutput) =>
        result.Verdict == Verdict.AC && !Matches(result.Stdout, expectedOutput) ? Verdict.WA : result.Verdict;

    private static string Normalize(string value) =>
        string.Join('\n', value.Replace("\r\n", "\n")
            .Split('\n').Select(line => line.TrimEnd())).TrimEnd('\n');
}
