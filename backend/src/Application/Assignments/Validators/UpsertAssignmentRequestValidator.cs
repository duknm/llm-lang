// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file

using FluentValidation;
using Llm.Application.Assignments.Dtos;
using Llm.Application.Common;
using Llm.Application.Courses;
using static Llm.Application.Common.StorableText;

namespace Llm.Application.Assignments.Validators;

/// <summary>Whether the due time lies ahead is checked by the service: an edit may keep one that has passed.</summary>
public class UpsertAssignmentRequestValidator : AbstractValidator<UpsertAssignmentRequest>
{
    public const int MaxAttemptsLimit = 20;

    public UpsertAssignmentRequestValidator()
    {
        RuleFor(x => x.Title).NotEmpty().WithMessage("Vui lòng nhập tên bài tập.")
            .MaximumLength(200).WithMessage("Tên bài tập tối đa 200 ký tự.")
            .Must(IsStorable).WithMessage("Tên bài tập có ký tự không hợp lệ.");
        RuleFor(x => x.Note).MaximumLength(500).WithMessage("Lời dặn tối đa 500 ký tự.")
            .Must(IsStorable).WithMessage("Lời dặn có ký tự không hợp lệ.");
        RuleFor(x => x.DueAt).NotNull().WithMessage("Vui lòng chọn hạn nộp.");
        RuleFor(x => x.MaxAttempts).InclusiveBetween(1, MaxAttemptsLimit)
            .WithMessage($"Số lần làm phải từ 1 đến {MaxAttemptsLimit}, hoặc không giới hạn.");
        When(x => !x.IsForWholeClass, () =>
            RuleFor(x => x.LearnerIds).Cascade(CascadeMode.Stop)
                .NotEmpty().WithMessage(ErrorMessages.AssignmentNeedsLearner)
                .Must(ids => ids!.Count <= CourseProgressService.MaxLearners)
                .WithMessage($"Chỉ chọn được tối đa {CourseProgressService.MaxLearners} học viên."));
    }
}
