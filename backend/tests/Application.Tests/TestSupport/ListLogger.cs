// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using Microsoft.Extensions.Logging;

namespace Llm.Application.Tests.TestSupport;

/// <summary>Collects log entries so tests can check what was (and was not) logged.</summary>
public class ListLogger<T> : ILogger<T>
{
    public List<(LogLevel Level, string Message)> Entries { get; } = [];

    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
    public bool IsEnabled(LogLevel logLevel) => true;

    public void Log<TState>(
        LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
        Entries.Add((logLevel, formatter(state, exception) + exception));
}
