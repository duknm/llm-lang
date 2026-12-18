using CodeForge.Domain.Enums;

namespace CodeForge.Application.Judging;

public record JudgeCaseResult(Verdict Verdict, string Stdout, string Stderr, int TimeMs, int MemoryKb);
