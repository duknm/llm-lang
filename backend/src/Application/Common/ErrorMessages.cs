namespace CodeForge.Application.Common;

/// <summary>User-facing error messages (Vietnamese).</summary>
public static class ErrorMessages
{
    public const string InvalidCredentials = "Email hoặc mật khẩu không chính xác.";
    public const string EmailAlreadyUsed = "Email đã được sử dụng.";
    public const string UserNotFound = "Không tìm thấy người dùng.";
    public const string NotLoggedIn = "Vui lòng đăng nhập để thực hiện thao tác này.";
    public const string NoPermission = "Bạn không có quyền thực hiện thao tác này.";

    public const string CourseNotFound = "Không tìm thấy khóa học.";
    public const string CourseNotEnrolled = "Bạn cần đăng ký khóa học trước khi học bài này.";
    public const string LessonNotFound = "Không tìm thấy bài học.";
    public const string ProblemNotFound = "Không tìm thấy bài tập.";

    public const string EditorialNotFound = "Bài tập này chưa có lời giải.";
    public const string EditorialLocked = "Bạn cần nộp bài đạt kết quả AC trước khi xem lời giải chi tiết của bài này.";

    public const string CommentNotFound = "Không tìm thấy bình luận.";
    public const string CommentDeleteForbidden = "Bạn không có quyền xóa bình luận này.";

    public const string LessonLockedFormat = "Bạn cần hoàn thành \"{0}\" trước khi mở bài học này.";

    public const string EmailInvalid = "Email không đúng định dạng.";
    public const string EmailRequired = "Vui lòng nhập email.";
    public const string PasswordRequired = "Vui lòng nhập mật khẩu.";
    public const string PasswordTooShort = "Mật khẩu phải có tối thiểu 6 ký tự.";
    public const string PasswordTooLong = "Mật khẩu tối đa 100 ký tự.";
    public const string DisplayNameTooLong = "Tên hiển thị tối đa 100 ký tự.";
}
