// LỊCH SỬ THAY ĐỔI
// 2026-12-23: thêm thông báo vượt giới hạn yêu cầu (429)
// 2026-12-18: đổi namespace sang Llm.* (đổi tên dự án thành LLM)
// 2026-12-18: bỏ thông báo lỗi của bài tập, lời giải, bình luận

namespace Llm.Application.Common;

/// <summary>User-facing error messages (Vietnamese).</summary>
public static class ErrorMessages
{
    public const string InvalidCredentials = "Email hoặc mật khẩu không chính xác.";
    public const string EmailAlreadyUsed = "Email đã được sử dụng.";
    public const string UserNotFound = "Không tìm thấy người dùng.";
    public const string NotLoggedIn = "Vui lòng đăng nhập để thực hiện thao tác này.";
    public const string NoPermission = "Bạn không có quyền thực hiện thao tác này.";

    public const string TooManyRequests = "Bạn đã thử quá nhiều lần. Vui lòng đợi một lúc rồi thử lại.";

    public const string CourseNotFound = "Không tìm thấy khóa học.";
    public const string CourseNotEnrolled = "Bạn cần đăng ký khóa học trước khi học bài này.";
    public const string LessonNotFound = "Không tìm thấy bài học.";

    public const string LessonLockedFormat = "Bạn cần hoàn thành \"{0}\" trước khi mở bài học này.";

    public const string EmailInvalid = "Email không đúng định dạng.";
    public const string EmailRequired = "Vui lòng nhập email.";
    public const string PasswordRequired = "Vui lòng nhập mật khẩu.";
    public const string PasswordTooShort = "Mật khẩu phải có tối thiểu 6 ký tự.";
    public const string PasswordTooLong = "Mật khẩu tối đa 100 ký tự.";
    public const string DisplayNameTooLong = "Tên hiển thị tối đa 100 ký tự.";
}
