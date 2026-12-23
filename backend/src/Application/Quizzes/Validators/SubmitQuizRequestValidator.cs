// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using FluentValidation;
using Llm.Application.Quizzes.Dtos;

namespace Llm.Application.Quizzes.Validators;

public class SubmitQuizRequestValidator : AbstractValidator<SubmitQuizRequest>
{
    public SubmitQuizRequestValidator()
    {
        RuleFor(x => x.Answers).Cascade(CascadeMode.Stop)
            .NotEmpty().WithMessage("Thiếu câu trả lời.")
            .Must(answers => answers.Count <= UpsertQuizRequestValidator.MaxQuestions).WithMessage("Có quá nhiều câu trả lời.")
            .Must(answers => answers.All(a => a is not null)).WithMessage("Câu trả lời không hợp lệ.")
            .Must(answers => answers.DistinctBy(a => a.QuestionId).Count() == answers.Count)
            .WithMessage("Mỗi câu hỏi chỉ được trả lời một lần.")
            .Must(answers => answers.All(a => (a.Answer?.Length ?? 0) <= UpsertQuizQuestionRequestValidator.MaxAnswerLength))
            .WithMessage($"Mỗi câu trả lời tối đa {UpsertQuizQuestionRequestValidator.MaxAnswerLength} ký tự.")
            // PostgreSQL text cannot hold this character.
            .Must(answers => answers.All(a => a.Answer?.Contains('\0') != true)).WithMessage("Câu trả lời không hợp lệ.");
    }
}
