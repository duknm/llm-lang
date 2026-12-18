using CodeForge.Application.Abstractions;
using CodeForge.Application.Judging;
using CodeForge.Domain.Enums;

namespace CodeForge.Application.Tests.TestSupport;

/// <summary>Returns a fixed execution and remembers what it was asked to run.</summary>
public sealed class RecordingJudge(JudgeExecution execution) : IJudgeClient
{
    public IReadOnlyList<string> Inputs { get; private set; } = [];
    public int TimeLimitMs { get; private set; }
    public int MemoryLimitKb { get; private set; }

    public Task<JudgeExecution> ExecuteAsync(ProgrammingLanguage language, string sourceCode,
        IReadOnlyList<string> inputs, int timeLimitMs, int memoryLimitKb, CancellationToken ct)
    {
        Inputs = inputs;
        TimeLimitMs = timeLimitMs;
        MemoryLimitKb = memoryLimitKb;
        return Task.FromResult(execution);
    }
}
