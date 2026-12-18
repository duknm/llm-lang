using CodeForge.Application.Judging;
using CodeForge.Domain.Enums;

namespace CodeForge.Application.Abstractions;

public interface IJudgeClient
{
    Task<JudgeExecution> ExecuteAsync(
        ProgrammingLanguage language, string sourceCode, IReadOnlyList<string> inputs,
        int timeLimitMs, int memoryLimitKb, CancellationToken ct);
}
