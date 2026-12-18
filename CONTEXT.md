# Thuật ngữ và bẫy của dự án

Dùng đúng các tên dưới đây trong code, test và tài liệu. Muốn đổi tên một khái niệm thì sửa file này trước.

## Thuật ngữ

| Thuật ngữ | Trong code | Nghĩa |
| --- | --- | --- |
| Khóa học | `Course` | Một lộ trình học, gồm nhiều chương. Có chủ sở hữu (`OwnerId`) và trạng thái `Draft` / `Published`. |
| Chương | `Chapter` | Nhóm bài học trong một khóa, có thứ tự (`OrderIndex`). |
| Bài học | `Lesson` | Nội dung Markdown, có thể kèm video và gắn tối đa một bài tập. |
| Bài tập | `Problem` | Đề bài chấm tự động. Có mã ngắn dễ đọc (`Code`, vd `SUM2`), giới hạn thời gian (ms) và bộ nhớ (KB). |
| Test | `TestCase` | Một cặp input / output mong đợi. `IsSample = true` thì hiện trong đề; còn lại là **test ẩn**. |
| Chạy thử | Run | Chạy code với input người học tự nhập. **Không lưu DB, không tính điểm.** |
| Bài nộp | `Submission` | Một lần nộp code để chấm với toàn bộ test. Luôn được lưu lại. |
| Trạng thái bài nộp | `SubmissionStatus` | `Pending` → `Judging` → `Done`. Chỉ đi một chiều. |
| Kết quả | `Verdict` | `AC`, `WA`, `TLE`, `MLE`, `RE`, `CE`, `IE` (lỗi hệ thống chấm, không phải lỗi của người học). |
| Người học | `Learner` | Role mặc định khi đăng ký. |
| Tác giả | `Author` | Được Admin cấp quyền. Tạo và sửa nội dung **của chính mình**. |
| Quản trị | `Admin` | Mọi quyền, kể cả sửa nội dung của người khác và cấp quyền Author. |
| Chủ sở hữu | `OwnerId` | Người tạo khóa học / bài tập. Quyết định ai được sửa. |
| Tiến độ | `LessonProgress` | Bài học đã hoàn thành. Bài học có gắn bài tập thì chỉ tính xong khi có bài nộp `AC`. |
| Đăng ký khóa | `Enrollment` | Người học tham gia một khóa (P1). |
| Bình luận | `ProblemComment` | Thảo luận một cấp dưới bài tập (P2). Người viết, chủ bài tập hoặc Admin được xóa. |

## Bẫy và quy tắc bất biến

- **Test ẩn không bao giờ rời khỏi server khi người xem không phải chủ bài hoặc Admin.** Mọi DTO trả cho Learner chỉ chứa test có `IsSample = true`. Viết DTO mới thì kiểm tra lại điểm này.
- **API không bao giờ tự chạy code của người học.** Mọi lần chạy đều đi qua `IJudgeClient`. Bản hiện tại là `DockerJudgeClient`: mỗi lần chấm tạo một container riêng rồi xóa.
- **Mọi container chấm đều có đủ giới hạn:** không mạng, RAM 256 MB (Java: `-Xmx192m`), tối đa 64 tiến trình, giới hạn thời gian mỗi test, output tối đa 1 MB. Thiếu một giới hạn là lỗ hổng. Thêm ngôn ngữ mới thì kiểm tra lại đủ danh sách này.
- **Container luôn bị xóa**, kể cả khi chấm lỗi hoặc timeout (xóa trong `finally`). Sau một buổi test mà `docker ps -a` còn container chấm sót lại là bug.
- **Một bài nộp chỉ được chấm một lần.** Worker chuyển `Pending → Judging` bằng một câu update có điều kiện `WHERE Status = Pending`. Không bật retry tự động cho việc chấm.
- **Verdict tổng** = verdict của test sai **đầu tiên** theo `OrderIndex`, hoặc `AC` nếu qua hết. Gặp `CE` thì dừng, không chạy test nào.
- **So output:** đổi `\r\n` thành `\n`, bỏ khoảng trắng cuối mỗi dòng và các dòng trống ở cuối, rồi so chính xác. Không bỏ qua chữ hoa / chữ thường.
- **Đọc verdict từ mã thoát của từng test** (script chấm ghi lại): biên dịch lỗi → `CE`; mã 124 (bị `timeout` ngắt) → `TLE`; mã 137 (bị ngắt vì vượt RAM) → `MLE`; mã khác 0 → `RE`; còn lại so output → `AC` / `WA`. Mã 137 cũng có thể do bị ngắt vì lý do khác, chấp nhận được với đồ án.
- **Thời gian chạy đo trong container** (script ghi lại thời điểm trước và sau mỗi test), không đo từ phía API, vì thời gian mở container không phải lỗi của người học.
- **Lần chấm đầu sau khi khởi động có thể chậm** nếu image chưa có sẵn. Luôn `docker pull` trước, không để lần nộp đầu tiên phải đi tải image.
- **Giờ trong DB luôn là UTC.** Frontend đổi sang giờ Việt Nam khi hiển thị. Không dựa vào múi giờ của container.
- **Khóa `Draft` không hiện với Learner**, kể cả khi gọi thẳng API bằng slug.
- **Bảng xếp hạng:** đếm số bài **khác nhau** đã AC (nộp AC 5 lần một bài vẫn tính 1). Bằng điểm thì ai đạt AC cuối cùng sớm hơn đứng trên.
