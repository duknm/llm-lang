using System.Text;
using CodeForge.Application.Problems.Dtos;
using FluentValidation;

namespace CodeForge.Application.Problems.Validators;

public class UpsertProblemRequestValidator : AbstractValidator<UpsertProblemRequest>
{
    public UpsertProblemRequestValidator()
    {
        RuleFor(x => x.Code).NotEmpty().WithMessage("Vui lòng nhập mã bài tập.")
            .Matches("^[A-Za-z0-9_-]{1,20}$")
            .WithMessage("Mã bài tập dài tối đa 20 ký tự, chỉ gồm chữ, số, dấu gạch ngang và gạch dưới.");
        RuleFor(x => x.Title).NotEmpty().WithMessage("Vui lòng nhập tên bài tập.")
            .MaximumLength(200).WithMessage("Tên bài tập tối đa 200 ký tự.");
        RuleFor(x => x.StatementMarkdown).NotEmpty().WithMessage("Vui lòng nhập đề bài.");
        RuleFor(x => x.Difficulty).NotNull().WithMessage("Vui lòng chọn độ khó.")
            .IsInEnum().WithMessage("Độ khó không hợp lệ.");
        RuleFor(x => x.TimeLimitMs).InclusiveBetween(100, 10000)
            .WithMessage("Giới hạn thời gian phải từ 100 đến 10000 ms.");
        RuleFor(x => x.MemoryLimitKb).InclusiveBetween(16384, 262144)
            .WithMessage("Giới hạn bộ nhớ phải từ 16384 đến 262144 KB.");
        RuleFor(x => x.Tags).Must(tags => tags is null || tags.Count <= 10).WithMessage("Tối đa 10 tag.")
            .Must(tags => tags is null || tags.All(tag => !string.IsNullOrWhiteSpace(tag) && tag.Trim().Length <= 50))
            .WithMessage("Mỗi tag không được để trống và tối đa 50 ký tự.");
        RuleFor(x => x.TestCases).Must(tests => tests is null || tests.Count <= TestZipReader.MaxTests)
            .WithMessage($"Tối đa {TestZipReader.MaxTests} test.")
            .Must(tests => tests is null || tests.Sum(t =>
                (long)Encoding.UTF8.GetByteCount(t.Input ?? "") + Encoding.UTF8.GetByteCount(t.ExpectedOutput ?? ""))
                <= TestZipReader.MaxUncompressedBytes)
            .WithMessage("Tổng dung lượng bộ test tối đa 20 MB.");
    }
}
