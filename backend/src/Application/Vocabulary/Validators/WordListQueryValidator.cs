// LỊCH SỬ THAY ĐỔI
// 2026-12-23: tạo file

using FluentValidation;
using Llm.Application.Common;
using Llm.Application.Vocabulary.Dtos;

namespace Llm.Application.Vocabulary.Validators;

public class WordListQueryValidator : AbstractValidator<WordListQuery>
{
    public WordListQueryValidator()
    {
        RuleFor(x => x.DueBefore).NotNull().WithMessage(ErrorMessages.LocalDayRequired);
    }
}
