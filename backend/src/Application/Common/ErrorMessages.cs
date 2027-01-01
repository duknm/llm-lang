// LỊCH SỬ THAY ĐỔI
// 2027-01-01: đổi câu báo khi câu trong sổ câu sai vừa được sửa
// 2026-12-31: thêm thông báo của sổ câu sai
// 2026-12-30: thêm CourseLanguageInUse; sửa câu của khóa không gắn ngôn ngữ
// 2026-12-29: thêm thông báo bài tập về nhà
// 2026-12-29: thêm thông báo đặt lại, đổi mật khẩu và xóa tài khoản
// 2026-12-28: thêm thông báo nhập chương trùng tên, dữ liệu gửi lên quá lớn
// 2026-12-28: thêm thông báo bài đọc của quiz, trang soạn quiz bản cũ
// 2026-12-26: thêm thông báo chọn dạng chữ
// 2026-12-25: thêm thông báo mã mời
// 2026-12-24: thêm thông báo không tìm thấy chương, chuyển bài sang khóa khác
// 2026-12-24: thêm thông báo từ lạ khi lưu từ của bài, khóa chưa có ngôn ngữ khi thêm vào Ôn tập
// 2026-12-23: thêm thông báo không tìm thấy người học của khóa, lần làm quiz
// 2026-12-23: thêm thông báo hai nơi cùng sửa danh sách từ
// 2026-12-23: thêm thông báo ngôn ngữ khóa học và quiz
// 2026-12-23: thêm thông báo từ vựng và ôn tập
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
    public const string AdminRoleFixed = "Không thể thay đổi vai trò của Quản trị viên.";
    public const string AdminPasswordFixed =
        "Không đặt lại được mật khẩu của Quản trị viên. Quản trị viên tự đổi mật khẩu ở trang Hồ sơ.";
    public const string AdminNotDeletable = "Không xóa được tài khoản Quản trị viên.";
    public const string UserDeleteConflict =
        "Chưa xóa được vì tài khoản này vừa có thay đổi, ví dụ người này vừa tạo thêm khóa học. Vui lòng thử lại.";
    public const string NotLoggedIn = "Vui lòng đăng nhập để thực hiện thao tác này.";
    public const string NoPermission = "Bạn không có quyền thực hiện thao tác này.";

    public const string RequestTooLarge = "Dữ liệu gửi lên quá lớn.";
    public const string TooManyRequests = "Bạn đã thử quá nhiều lần. Vui lòng đợi một lúc rồi thử lại.";

    public const string CourseNotFound = "Không tìm thấy khóa học.";
    public const string CourseNotEnrolled = "Bạn cần đăng ký khóa học trước khi học bài này.";
    public const string InviteCodeInvalid = "Mã mời không đúng hoặc không còn dùng được.";
    public const string InviteCodeNeedsPrivate = "Khóa học đang ở chế độ Công khai nên không dùng mã mời.";
    public const string ChapterNotFound = "Không tìm thấy chương.";
    public const string ImportChaptersExistFormat =
        "Khóa học đã có chương {0} nên chưa nhập gì. Nếu bạn vừa nhập file này thì lần trước đã lưu xong.";
    public const string LessonNotFound = "Không tìm thấy bài học.";
    public const string LessonCourseFixed = "Không chuyển được bài học sang khóa học khác. Hãy chọn chương trong cùng khóa học.";
    public const string LearnerNotFound = "Không tìm thấy người học này trong khóa học.";
    public const string AttemptNotFound = "Không tìm thấy lần làm quiz này.";

    public const string LessonWordsEditConflict = "Danh sách từ vừa được sửa ở nơi khác. Vui lòng mở lại rồi lưu.";

    public const string LessonWordUnknown = "Có từ không thuộc bài học này. Vui lòng mở lại danh sách từ.";
    public const string LessonWordsNeedLanguage =
        "Khóa học này không gắn ngôn ngữ nên không thêm từ vào Ôn tập được. Muốn thêm thì tác giả cần chọn ngôn ngữ cho khóa học.";

    public const string LessonLockedFormat = "Bạn cần hoàn thành \"{0}\" trước khi mở bài học này.";

    public const string CourseLanguageInUse =
        "Khóa học đã có từ vựng nên không bỏ ngôn ngữ được, vì thẻ ôn lấy ngôn ngữ và giọng đọc từ khóa học. Hãy xóa từ vựng của các bài trước.";
    public const string LanguageNotFound = "Ngôn ngữ của khóa học không tồn tại.";

    public const string WordFormLanguageNotFound = "Không tìm thấy ngôn ngữ này.";
    public const string WordFormUnavailable = "Ngôn ngữ này chỉ có một dạng chữ nên không có lựa chọn.";
    public const string WordFormInvalid = "Dạng chữ đã chọn không hợp lệ.";

    public const string LessonRequiresQuiz = "Bài học này có quiz. Bạn cần làm đạt quiz để hoàn thành bài.";
    public const string QuizNotFound = "Bài học này chưa có quiz.";
    public const string QuizChanged = "Quiz vừa được cập nhật. Vui lòng tải lại câu hỏi rồi nộp lại.";
    public const string QuizEditConflict = "Quiz vừa được sửa ở nơi khác. Vui lòng mở lại rồi lưu.";
    public const string QuizEditorOutdated =
        "Quiz này có bài đọc hoặc giới hạn thời gian mà trang đang mở chưa biết. Vui lòng tải lại trang rồi sửa.";
    public const string QuizPassageUnknown = "Có bài đọc không thuộc quiz này. Vui lòng mở lại quiz.";
    public const string QuizQuestionUnknown = "Có câu hỏi không thuộc quiz này. Vui lòng mở lại quiz.";

    public const string AssignmentNotFound = "Không tìm thấy bài tập này. Có thể bài đã được thu hồi.";
    public const string AssignmentQuizNotFound = "Bài tập này chưa có đề.";
    public const string AssignmentClosed = "Bài tập này đã hết hạn nộp.";
    public const string AssignmentAttemptsUsedUp = "Bạn đã dùng hết số lần làm bài tập này.";
    public const string AssignmentEditConflict = "Bài tập hoặc lớp học vừa có thay đổi ở nơi khác. Vui lòng mở lại rồi lưu.";
    public const string AssignmentDueInPast = "Hạn nộp phải sau thời điểm hiện tại.";
    public const string AssignmentDueTooFarFormat = "Hạn nộp không được cách hôm nay quá {0} ngày.";
    public const string AssignmentLearnerUnknown = "Có người không còn trong lớp. Vui lòng chọn lại học viên.";
    public const string AssignmentNeedsLearner = "Vui lòng chọn ít nhất một học viên.";

    public const string MistakeNotFound = "Câu này không còn trong sổ câu sai của bạn.";
    public const string MistakeChanged = "Câu này vừa được người dạy sửa. Bạn làm lại ở phiên sau nhé.";
    public const string MistakeAnswerIdInvalid = "Mã của lượt trả lời không hợp lệ.";

    public const string WordListNotFound = "Không tìm thấy bộ từ.";
    public const string ReviewCardNotFound = "Không tìm thấy thẻ ôn tập.";
    public const string ReviewCardChanged = "Thẻ này vừa được ôn ở nơi khác. Vui lòng tải lại danh sách.";
    public const string ReviewStateInvalid = "Kết quả ôn tập không hợp lệ.";
    public const string ReviewInFuture = "Thời điểm ôn đang ở tương lai. Hãy kiểm tra đồng hồ trên thiết bị.";
    public const string ReviewTooEarly = "Thời điểm ôn sớm hơn lần ôn trước. Hãy kiểm tra đồng hồ trên thiết bị.";
    public const string LocalDayRequired = "Thiếu mốc thời gian của ngày hôm nay.";
    public const string LocalDayInvalid = "Mốc thời gian của ngày hôm nay không hợp lệ. Hãy kiểm tra đồng hồ trên thiết bị.";

    public const string EmailInvalid = "Email không đúng định dạng.";
    public const string EmailRequired = "Vui lòng nhập email.";
    public const string PasswordRequired = "Vui lòng nhập mật khẩu.";
    public const string PasswordTooShort = "Mật khẩu phải có tối thiểu 6 ký tự.";
    public const string PasswordTooLong = "Mật khẩu tối đa 100 ký tự.";
    public const string AdminPasswordTooShortFormat = "Mật khẩu của Quản trị viên phải có tối thiểu {0} ký tự.";
    public const string CurrentPasswordRequired = "Vui lòng nhập mật khẩu hiện tại.";
    public const string CurrentPasswordWrong = "Mật khẩu hiện tại không đúng.";
    public const string NewPasswordSame = "Mật khẩu mới phải khác mật khẩu hiện tại.";
    public const string PasswordChangeConflict =
        "Mật khẩu của tài khoản này vừa được đổi ở nơi khác nên lần đổi này không được lưu.";
    public const string DisplayNameTooLong = "Tên hiển thị tối đa 100 ký tự.";
}
