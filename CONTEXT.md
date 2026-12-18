# Thuật ngữ và bẫy của dự án

Dùng đúng các tên dưới đây trong code, test và tài liệu. Muốn đổi tên một khái niệm thì sửa file này trước.

Cột "Trạng thái": **có** = đã có trong code; **dự kiến** = đã chốt nhưng chưa code; **sẽ gỡ** = còn từ CodeForge, gỡ ở giai đoạn 3.

## Thuật ngữ

| Thuật ngữ | Trong code | Trạng thái | Nghĩa |
| --- | --- | --- | --- |
| Ngôn ngữ | `Language` | dự kiến | Một ngôn ngữ để học, là **một dòng dữ liệu** trong bảng `Language` (mã, tên, hệ chữ...). Không viết cứng. Bắt đầu với tiếng Trung (`zh`) và tiếng Anh (`en`). |
| Khóa học | `Course` | có | Một lộ trình học thuộc một `Language`, gồm nhiều chương. Có chủ sở hữu (`OwnerId`). Code hiện có trạng thái `Draft` / `Published`; dự kiến thêm chế độ **Công khai / Riêng tư** do Author đặt. |
| Chương | `Chapter` | có | Nhóm bài học trong một khóa, có thứ tự (`OrderIndex`). |
| Bài học | `Lesson` | có | Nội dung Markdown, có thể kèm video, kèm tối đa một `Quiz`. |
| Bài kiểm tra | `Quiz` | dự kiến | Bộ câu hỏi cuối một bài học, có ngưỡng đạt. Đạt quiz thì bài học tính là xong. |
| Từ vựng | `Word` | dự kiến | Một mục từ thuộc một `Language`: `Text` (dạng chính), `TextAlt` (dạng chữ thứ hai, nếu có), phiên âm, nghĩa, ví dụ. |
| Thẻ ôn tập | `ReviewCard` | dự kiến | Thẻ ôn của **một người học** với **một `Word`**, lưu trạng thái FSRS (độ ổn định, độ khó, hạn ôn kế tiếp...). Lịch ôn do thư viện `ts-fsrs` tính, không tự viết thuật toán. |
| Đăng ký khóa | `Enrollment` | có | Người học tham gia một khóa. |
| Tiến độ | `LessonProgress` | có | Bài học đã hoàn thành. **Bài học có quiz chỉ tính xong khi đạt quiz** (thay cho quy tắc "có bài nộp AC" của CodeForge). |
| Người học | `Learner` | có | Role mặc định. Học viên **tự đăng ký** tài khoản. |
| Tác giả | `Author` | có | Được Admin cấp quyền. Tạo và sửa khóa học **của chính mình**. |
| Quản trị | `Admin` | có | Mọi quyền, kể cả sửa nội dung của người khác và cấp quyền Author. |
| Chủ sở hữu | `OwnerId` | có | Người tạo khóa học. Quyết định ai được sửa. |

### Sẽ gỡ ở giai đoạn 3 (chấm code của CodeForge)

Không dùng các khái niệm này cho tính năng mới, không viết thêm code dựa vào chúng.

| Thuật ngữ | Trong code |
| --- | --- |
| Bài tập lập trình | `Problem` |
| Test | `TestCase`, `SubmissionTestResult` |
| Bài nộp | `Submission`, `SubmissionStatus` |
| Kết quả chấm | `Verdict` |
| Hệ thống chấm | Judge: `IJudgeClient`, `DockerJudgeClient`, `LocalProcessJudgeClient`, `JudgeWorker`, Run |
| Bình luận bài tập, bảng xếp hạng | `ProblemComment`, Leaderboard (phụ thuộc bài tập và bài nộp) |

## Quyết định đã chốt

- **Giản thể / phồn thể là hai biến thể chữ của cùng một `Language` (`zh`)**, không phải hai Language. Mỗi `Word` lưu cả hai dạng: `Text` và `TextAlt`. Người học chọn dạng hiển thị trong hồ sơ của mình.

## Bẫy và quy tắc bất biến

- **Không viết cứng ngôn ngữ.** Không `enum`, `switch` hay `if` theo mã ngôn ngữ. Thêm ngôn ngữ thứ 3 đến thứ 20 chỉ là thêm dữ liệu.
- **Không viết cứng hệ chữ.** Hiển thị `Text` hay `TextAlt` theo lựa chọn trong hồ sơ người học; từ không có `TextAlt` thì luôn hiện `Text`.
- **`ReviewCard` là dữ liệu của từng người.** Không bao giờ trả thẻ ôn của người này cho người khác, kể cả Author của khóa học.
- **Giờ trong DB luôn là UTC**, kể cả hạn ôn của FSRS. Frontend đổi sang giờ địa phương khi hiển thị.
- **Khóa `Draft` / Riêng tư không hiện với người không có quyền**, kể cả khi gọi thẳng API bằng slug: trả 404, không trả 403.
- **Author chỉ sửa nội dung có `OwnerId` là mình.** Kiểm tra trong service, không chỉ ẩn nút ở giao diện.
- **Tiến độ chỉ ghi khi đạt quiz**, kiểm tra ở backend. Frontend gửi "đã xong" không đủ để ghi tiến độ cho bài có quiz.
- **Gemini API (nếu có) chỉ gọi từ backend.** Key không bao giờ ra frontend.
