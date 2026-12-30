// LỊCH SỬ THAY ĐỔI
// 2026-12-30: LanguageCode được để rỗng
// 2026-12-25: thêm luật cho Visibility
// 2026-12-23: thêm luật cho LanguageCode, Track
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)

using Llm.Application.Courses.Dtos;
using FluentValidation;

namespace Llm.Application.Courses.Validators;

public class UpsertCourseRequestValidator : AbstractValidator<UpsertCourseRequest>
{
    public UpsertCourseRequestValidator()
    {
        RuleFor(x => x.Slug).NotEmpty().WithMessage("Vui lòng nhập đường dẫn khóa học.")
            .MaximumLength(200).WithMessage("Đường dẫn khóa học tối đa 200 ký tự.")
            .Matches("^[a-zA-Z0-9]+(-[a-zA-Z0-9]+)*$")
            .WithMessage("Đường dẫn khóa học chỉ dùng chữ, số và dấu gạch ngang.");
        RuleFor(x => x.Title).NotEmpty().WithMessage("Vui lòng nhập tên khóa học.")
            .MaximumLength(200).WithMessage("Tên khóa học tối đa 200 ký tự.");
        RuleFor(x => x.Description).MaximumLength(2000).WithMessage("Mô tả khóa học tối đa 2000 ký tự.");
        RuleFor(x => x.Level).NotNull().WithMessage("Vui lòng chọn cấp độ khóa học.")
            .IsInEnum().WithMessage("Cấp độ khóa học không hợp lệ.");
        RuleFor(x => x.ThumbnailUrl).MaximumLength(500).WithMessage("Đường dẫn ảnh tối đa 500 ký tự.");
        // Empty is a choice too: no language.
        RuleFor(x => x.LanguageCode).NotNull().WithMessage("Vui lòng chọn ngôn ngữ của khóa học, hoặc chọn không gắn ngôn ngữ.");
        RuleFor(x => x.Track).MaximumLength(50).WithMessage("Môn hoặc kỳ thi tối đa 50 ký tự.");
        RuleFor(x => x.Visibility).IsInEnum().WithMessage("Chế độ hiển thị của khóa học không hợp lệ.");
        RuleFor(x => x.OrderIndex).GreaterThanOrEqualTo(0).WithMessage("Thứ tự khóa học phải từ 0 trở lên.");
    }
}
