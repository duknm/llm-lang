// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

namespace Llm.Application.Courses.Dtos;

/// <summary>What happened to a question since an attempt. Only the prompt and the word were copied, not the answers.</summary>
public enum QuestionState
{
    Unchanged,

    /// <summary>
    /// Same prompt, but something was saved later (maybe the answers, maybe only the order), or the stored grade does
    /// not match the current answers.
    /// </summary>
    Edited,
    PromptChanged,
    Deleted,
}
