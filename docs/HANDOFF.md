# Handoff: Đồ án web dạy code

Cập nhật: 23h40 thứ Năm 10/12/2026 (Ngày 6), một ngày trước demo. Người viết: Đức (soạn cùng Claude).

Đọc file này trước khi bắt đầu một phiên làm việc mới, dù là người hay AI agent. Thứ tự đọc tiếp theo: `AGENTS.md` → `docs/CONVENTIONS.md` → `CONTEXT.md`. Chuẩn bị và kịch bản demo nằm trong `docs/DEMO.md`.

---

## 1. Dự án là gì

- Web full stack dạy code, làm **đồ án môn học**. Chạy trên laptop để demo, **không tốn tiền hosting**.
- Người học đi theo khóa học kiểu **Codelearn**. Bài tập được chấm tự động theo test như **VNOJ**.
- **Hạn demo: thứ Sáu 11/12/2026.** Từ thứ Năm 10/12 ngừng thêm tính năng, chỉ sửa bug.
- Kế hoạch đầy đủ (phạm vi, kiến trúc, API, timeline, rủi ro): tài liệu Claude Doc **"Kế hoạch 7 ngày: Web dạy code full stack"**
  https://claude.ai/artifact/QgiUjtBjE4i4Gi6SQakZvR

| Người | Vai trò | Công cụ AI chính | Phụ trách |
| --- | --- | --- | --- |
| Đức | BE lead + hạ tầng | Claude Code (+ VS Code) | `backend/`, `deploy/` |
| Moi | FE lead | Antigravity | `frontend/` |
| Miz | Tester + soạn nội dung | Antigravity + Gemini | `docs/test-plan.md`, `frontend/e2e/`, nội dung demo |

## 2. Các quyết định đã chốt

Muốn đổi điểm nào thì báo cả nhóm và sửa file này cùng tài liệu liên quan.

| # | Quyết định | Lý do |
| --- | --- | --- |
| D1 | Backend ASP.NET Core trên **.NET 10 (LTS)**, EF Core, PostgreSQL | Đức quen .NET; .NET 8 hết hỗ trợ từ 10/11/2026 |
| D2 | Frontend React + Vite + TypeScript, Tailwind, TanStack Query, Monaco (component tự viết, không dùng shadcn/ui) | Moi đã làm xong theo cách này |
| D3 | **Chấm code bằng container Docker dùng một lần, không dùng Judge0.** `DockerJudgeClient` gọi **lệnh `docker` CLI**, không dùng thư viện Docker.DotNet. Mỗi lần chấm tạo một **volume tạm**: một container biên dịch vào volume, rồi **mỗi test chạy trong một container riêng** gắn volume ở chế độ chỉ đọc; xong thì xóa cả container lẫn volume | Judge0 cần Linux có cgroup v1, không chạy trên Windows/WSL. Gọi CLI dùng được context Docker hiện hành của máy, không phải cấu hình named pipe hay socket |
| D4 | Không VPS. **Postgres chạy bằng Docker Compose** (`deploy/docker-compose.dev.yml`), **API chạy trực tiếp trên máy bằng `dotnet run`**, frontend chạy bằng Vite. Không có `docker-compose.yml` cho cả hệ thống | API phải gọi được lệnh `docker` để tạo container chấm. Đưa API vào container thì phải mount Docker socket và cài Docker CLI trong image, phức tạp hơn mà không cần cho demo trên laptop |
| D5 | 3 role: **Learner** (Người học), **Author** (Tác giả), **Admin** (Quản trị) | Tên trung tính, không ngầm ý học sinh / giáo viên |
| D6 | Author chỉ sửa nội dung có `OwnerId` là mình; Admin sửa tất cả và cấp quyền Author | Theo kiểu policy trong repo `digital-sat` |
| D7 | Kiến trúc 4 project Api / Application / Domain / Infrastructure; Controller → Service → DbContext, **không Repository** | Giống dự án .NET cũ của Đức |
| D8 | API kiểu REST `/api/...`, JSON camelCase, trả thẳng DTO, lỗi theo `ProblemDetails` | Dễ đọc, khớp frontend |
| D9 | Không AutoMapper; FluentValidation cho dữ liệu đầu vào; một `GlobalExceptionHandler` | Đơn giản, ít phụ thuộc |
| D10 | Quy tắc cho AI agent nằm trong `AGENTS.md`; `CLAUDE.md` chỉ chứa `@AGENTS.md` | Claude Code và Antigravity dùng chung một bộ |
| D11 | Agent **không tự commit / push**; người đọc diff rồi mới commit | Tránh code không ai hiểu |
| D12 | API contract chốt trước 12h trưa thứ Bảy 05/12 | Để Moi code frontend song song |
| D13 | **Hợp đồng API = `frontend/src/api/client.ts` + `frontend/src/types/api.ts`** | Frontend xong trước backend |
| D14 | **Image chấm phải pull sẵn**: `gcc:14` (C17 và C++17), `python:3.12-slim`, `eclipse-temurin:21-jdk`. Container chấm chạy với `--pull=never` | Không để lần nộp đầu tiên phải tải image vài trăm MB. Thiếu image thì lần chấm đó báo lỗi hệ thống chấm, không tự tải |
| D15 | **P2 làm sau khi P0/P1 đã xong:** F15 Lời giải và F14 Thảo luận đã có backend (nhánh `feat/be-p2`); F16 Gợi ý AI chưa làm. Live vẫn chạy `VITE_ENABLE_P2=false`, vì cờ này bật cả 3 tính năng một lúc | P0, P1 đã xong và đã kiểm thử Live ngày 10/12 nên còn thời gian cho P2. Bật cờ khi chưa có F16 thì nút Gợi ý sẽ báo lỗi |
| D16 | **CI backend bằng GitHub Actions** (`.github/workflows/backend-ci.yml`): restore, build Release với `-warnaserror -warnnotaserror:NU1903`, test. Chạy khi push lên mọi nhánh và PR vào `main`, chỉ khi đổi `backend/**` hoặc chính file workflow | Đúng tiêu chí "PR đỏ thì không merge" của kế hoạch. Loại riêng NU1903 vì đó là lỗ hổng đã biết của package gián tiếp (xem mục 5); mọi warning khác vẫn làm CI đỏ |

**Phạm vi P0** (phải có lúc demo):
- F1 Auth và 3 role
- F2 Khóa học → chương → bài học
- F3 Bài tập
- F4 Monaco editor (C17 / C++ / Python / Java)
- F5 Run và Submit
- F6 Kết quả từng test
- F7 Tiến độ
- F8 Lịch sử nộp bài
- F9 Bảng xếp hạng
- F10 Khu quản lý nội dung cho Author / Admin
- F17 Cấp quyền Author

P1, P2 và những phần đã cắt: xem mục 2 của tài liệu kế hoạch.

### Chỗ code khác với `docs/CONVENTIONS.md` mục 3.10

CONVENTIONS mục 3.10 viết theo kế hoạch ban đầu và chưa được sửa. Code thật đang chạy như sau:

- **Gọi `docker` CLI**, không dùng Docker.DotNet. Không có thư mục `deploy/judge/` hay file `run.sh`: script đo thời gian và bộ nhớ nằm ngay trong `DockerJudgeClient.cs`.
- **Mỗi test một container** (dùng chung volume đã biên dịch), không phải một container chạy hết các test.
- **Hàng đợi là bảng `submissions`.** `JudgeWorker` cứ mỗi giây hỏi DB lấy bài `Pending` cũ nhất, không dùng `Channel`. Vì vậy khởi động lại API thì bài `Pending` vẫn được chấm tiếp.
- **Bài kẹt ở `Judging` quá 5 phút** được chuyển sang `Done` với verdict `IE`, không đưa về `Pending`, vì kế hoạch đã chốt là không chấm lại tự động.
- **Giới hạn 2 lần chấm cùng lúc** đặt trong `DockerJudgeClient` (`SemaphoreSlim(2, 2)`), dùng chung cho chạy thử, nộp bài và kiểm tra lời giải mẫu. Worker xử lý từng bài nộp một. Không có cấu hình `Judge__MaxConcurrency`.
- **Thêm C17** (`gcc -O2 -std=c17`), dùng chung image `gcc:14` với C++.

## 3. Trạng thái hiện tại

Cập nhật 10/12/2026. Repo: https://github.com/rpttminhmoi/DoAn1.

**Trên `main`:**
- PR #1 (`feat/be-core`): Auth và 3 role, khóa học → chương → bài học, đọc bài tập, tiến độ, seed từ dữ liệu Mock.
- PR #2: chấm bài bằng Docker (`/api/run`, `/api/submissions`, worker), lịch sử nộp bài, bảng xếp hạng, quản lý khóa học / chương / bài học, cấp quyền Author.
- PR #3: khóa **Kỹ thuật lập trình cơ bản với C** (7 chương, 20 bài học, 20 bài thực hành), nạp bằng `backend/data/c-course-practice.sql`. Có thể chạy lại file này trên cùng DB; chủ sở hữu là `author@bkcode.vn`. Lệnh nạp nằm trong `README.md`.

- PR #4 (`feat/be-manage-problems`, merge lúc 22:41 ngày 10/12, commit merge `0820324`):
  - Quản lý bài tập: `GET/POST /api/manage/problems`, `PUT/DELETE /api/manage/problems/{id}`.
  - Upload test: `POST /api/manage/problems/{id}/tests` nhận file `.zip` gồm các cặp `1.in` + `1.out` (hoặc `.ans`). Giới hạn: file tối đa 10 MB, giải nén tối đa 20 MB, tối đa 100 test.
  - Kiểm tra lời giải mẫu: `POST /api/manage/problems/{id}/validate` chạy lời giải với toàn bộ test, không lưu thành bài nộp.
  - Ghi danh: `POST /api/courses/{slug}/enroll`. Gọi lại nhiều lần không tạo bản ghi trùng.
  - Hồ sơ: `GET /api/users/me/profile`.
  - Danh sách học viên: `GET /api/manage/courses/{id}/learners`.
  - Thống kê quản lý: `GET /api/manage/stats`. Author chỉ thấy số liệu nội dung của mình, Admin thấy toàn hệ thống.

**PR đang mở:**
- **PR #5** (`feat/be-manage-problems`, commit `cd8a8ed`): chỉ tài liệu (README, HANDOFF, `docs/DEMO.md` gồm kịch bản demo, câu hỏi thường gặp, kết quả thử code độc). Commit này push sau khi PR #4 đã merge nên phải mở PR riêng.
- **PR #6** (`feat/be-p2`, có cả commit tài liệu ở trên):
  - `244bd53` CI backend (D16). Lần chạy đầu trên GitHub: xanh.
  - `b9e7773` F15 Lời giải: `GET /api/problems/{code}/editorial`. Chủ bài, Admin, hoặc người đã có bài nộp AC (Done) mới xem được, còn lại 403; bài không có lời giải 404; bài ẩn 404 với người không có quyền. Dùng cột `EditorialMarkdown` có sẵn, không migration.
  - `44191b5` F14 Thảo luận: `GET/POST /api/problems/{code}/comments`, `DELETE /api/comments/{id}`. Bình luận một cấp, 1–2000 ký tự sau trim, khách đọc được, đăng cần đăng nhập, giới hạn 10 bình luận/phút/người. Người viết, chủ bài tập hoặc Admin xóa được (giống Mock). `commentCount` đếm thật ở chi tiết bài và danh sách quản lý. **Có migration `AddProblemComments`** (chỉ thêm bảng `problem_comments`); API tự áp khi khởi động ở Development.

**Kiểm thử:**
- Backend (nhánh `feat/be-p2`): build như CI 0 lỗi (chỉ còn warning `NU1903`), `dotnet test` **104/104 pass**.
- Ngày 10/12 đã kiểm thử Live trên máy demo (qua giao diện và gọi API trực tiếp): mở khóa tuần tự, chấm đủ verdict bằng C/C++/Python/Java, quản lý bài tập + upload ZIP + kiểm tra lời giải, ghi danh, hồ sơ, học viên, thống kê (Admin và Author), F15, F14, phân quyền giữa các Author.
- Đã thử code độc vào bộ chấm (fork bomb, gọi mạng, ghi file, in output lớn, `sleep`, bom lúc biên dịch, mã nguồn quá dài, xem bài nộp của người khác): không lọt. Bảng kết quả ở `docs/DEMO.md` mục 5.
- Frontend: README ghi Vitest 39 ca; lần cập nhật này không chạy lại.

**Live đã có mọi tính năng P0, P1; trong P2 đã có F14, F15 (PR #6), còn F16 chỉ chạy ở Mock** (xem D15).

**Điểm khác kế hoạch / khác Mock (frontend và test cần biết):**
- **Id là Guid.** Seed dùng Guid cố định theo tiền tố: `1…` user, `2…` khóa, `3…` chương, `4…` bài học, `5…` bài tập, `6…` test. Ví dụ `l-cpp-1` trong Mock tương ứng `40000000-0000-0000-0000-000000000001`.
- **Postgres dev ở cổng 5433**, vì 5432 trên máy Đức đã có Postgres cài sẵn.
- **Tool manifest ở `backend/dotnet-tools.json`** (không phải `.config/`). Chạy `dotnet tool restore` trong `backend/` để có `dotnet-ef`.
- Khóa chưa xuất bản và bài tập ẩn trả **404** (Mock trả 403), theo CONVENTIONS.
- `POST /api/lessons/{id}/complete` với bài có gắn bài tập **không ghi tiến độ**, mà trả `{ completed: false }` cho tới khi có bài nộp AC. Bài không gắn bài tập thì ghi như Mock.
- `enrolledCourses` trong hồ sơ gồm khóa đã ghi danh **hoặc** đã có tiến độ, giống Mock. Lý do: người học trước khi có endpoint ghi danh không có bản ghi `Enrollment`.
- Thống kê quản lý: `totalAuthors` luôn là số Author của toàn hệ thống, kể cả khi Author xem (giống Mock).
- Lọc tag ở `GET /api/problems` so khớp chính xác. Danh sách công khai `GET /api/problems` không có `commentCount` (type `ProblemSummary` không có trường này, Mock cũng vậy).
- Lời giải (F15): bài không có lời giải trả 404, Mock thì tự sinh một đoạn hướng dẫn chung. Bình luận (F14): tối đa 2000 ký tự, Mock là 1000.

**Hạn chế đã biết** (đã chấp nhận, không sửa trước demo):
- **Thay bộ test làm mất chi tiết của bài nộp cũ.** Chỉ xảy ra khi bộ test thật sự đổi: upload `.zip`, hoặc lưu bài tập với `testCases` khác bộ hiện có (so theo thứ tự `input`, `expectedOutput`, `isSample`, sau khi đổi CRLF thành LF và bỏ khoảng trắng cuối dòng). Lưu lại đúng bộ test cũ thì test và Id được giữ nguyên. Khi thay, toàn bộ test cũ bị xóa; FK `submission_test_results → test_cases` là cascade nên bài nộp cũ mất kết quả từng test. Verdict, số test đạt, thời gian và bộ nhớ của bài nộp vẫn còn.
- **`GET /api/manage/problems` trả nội dung mọi test của mọi bài** (`allTestCases`), vì form sửa bài ở frontend cần. Bộ test càng lớn thì danh sách càng nặng. Muốn sửa phải tách endpoint lấy test của từng bài, tức là đổi hợp đồng API.
- **Chấm chậm khi bài có nhiều test**, vì mỗi test phải khởi động một container mới.
- **Chỉ 2 lần chấm cùng lúc cho cả hệ thống.** Lúc đông người, chạy thử có thể chờ quá 15 giây và nhận lỗi 503 "Hệ thống chấm đang bận"; bài nộp thì nằm `Pending` lâu hơn.
- **Phân biệt TLE với MLE khi mã thoát là 137** dựa vào thời gian chạy: chạy tới giới hạn thời gian thì tính TLE, chưa tới thì tính MLE. Trường hợp chương trình bị ngắt vì lý do khác cũng có thể bị tính là MLE (CONTEXT đã chấp nhận).
- **API điều khiển được Docker trên máy**, nên không được mở ra Internet ngoài buổi demo.
- **Repo chưa có `.gitattributes`.** Máy Windows đặt `core.autocrlf=true` sẽ checkout file thành CRLF; sửa file mà không chuyển về LF thì diff bị phình.

**Hợp đồng API (quan trọng nhất):** backend phải khớp đúng `frontend/src/api/client.ts` (đường dẫn, method, header `Authorization: Bearer <token>`) và `frontend/src/types/api.ts` (tên trường camelCase, kiểu dữ liệu, enum dạng chuỗi). Không sửa frontend cho khớp với backend, trừ khi frontend sai rõ ràng.

## 4. Việc tiếp theo

| Khi nào | Việc |
| --- | --- |
| Tối T5 10/12 hoặc sáng T6 | Moi merge PR #5 và PR #6 (PR #6 đã gồm commit của PR #5). Kiểm tra CI xanh. Quyết định có làm F16 không: cần API key Gemini (Google AI Studio, miễn phí), lưu bằng `dotnet user-secrets`, không commit; demo F16 cần Internet |
| Sáng T6 11/12 | Máy demo: `git switch main`, `git pull`, `dotnet build`, `dotnet test`. **Làm sạch DB** theo `docs/DEMO.md` mục 2 (DB hiện có tài khoản test `qa…`, `sec…`, `ed…`, `cm…@test.vn` và bình luận "rate test" dưới HELLO). Tập demo 2 lần, bấm giờ |
| Lúc demo | Chạy theo `docs/DEMO.md` mục 3. Có sự cố thì dùng phương án dự phòng ở mục 6 |

**Không bao giờ demo phần chấm bằng chế độ Mock** rồi nói là chấm thật. Nếu phải chuyển sang Mock thì nói rõ với thầy đó là bản giao diện.

## 5. Việc còn lại sau demo

1. **F16 Gợi ý AI** (`POST /api/problems/{code}/ai-hint`, type `AiHintRequest` / `AiHintResponse`): gọi Gemini qua HttpClient, key đọc từ cấu hình `Gemini:ApiKey` (user-secrets, không commit), system prompt chỉ gợi ý hướng đi, không đưa code; thiếu key hoặc lỗi thì 503 thân thiện; có timeout và rate limit. Xong thì bật `VITE_ENABLE_P2=true` ở Live, sửa README và `docs/DEMO.md` cho khớp.
2. **Thêm `.gitattributes`** (vd `* text=auto eol=lf`) rồi chạy `git add --renormalize .` một lần trong một PR riêng, để `core.autocrlf=true` trên Windows không làm phình diff nữa.
3. **Sửa cảnh báo NuGet `NU1903`**: package `Microsoft.Bcl.Cryptography` 10.0.2 có lỗ hổng mức high, vào repo gián tiếp qua `Microsoft.IdentityModel.JsonWebTokens` 8.25.0 (project `Application`). Đã xác nhận ngày 10/12: restore mới (`dotnet restore --force`, như trên CI) thì cả 4 project báo NU1903; máy dev không thấy chỉ vì restore đã được cache. Cách sửa: thêm `PackageReference` ghim bản đã vá, rồi bỏ `-warnnotaserror:NU1903` trong `backend-ci.yml`. Làm trong một PR riêng.
4. **Sửa `docs/CONVENTIONS.md` mục 3.10** cho khớp code thật (xem "Chỗ code khác với CONVENTIONS" ở mục 2).

## 6. Lưu ý quan trọng

- **Không đưa bất kỳ file nào từ dự án công ty cũ (TaxNet, ShopNet, CRM) vào repo nhóm.** Bản nén đã gửi có connection string, mật khẩu DB, JWT secret, license key và private key thật. Chỉ học cách tổ chức code. Không gửi bản nén đó cho ai khác.
- **Không mở API ra Internet** ngoài buổi demo: API điều khiển được Docker, tức gần như toàn quyền trên máy.
- **Judge0 không chạy trên Windows/WSL.** Đừng mất thời gian thử lại. Sau này lên VPS Linux thì có thể đổi, nhờ `IJudgeClient`.
- Hai agent không cùng sửa một thư mục cùng lúc. Claude Code sửa `backend/`, Antigravity sửa `frontend/`.
- Sửa file trên máy Windows thì giữ LF và kiểm tra `git diff --stat` trước khi commit (cho tới khi có `.gitattributes`).
- **Máy dev của Đức cũng là máy demo.** Thử nghiệm xong phải làm sạch DB (`docs/DEMO.md` mục 2) trước giờ demo.
- **Khi một PR đã merge, tạo nhánh mới từ `main` cho việc tiếp theo**, đừng push tiếp lên nhánh cũ (bài học từ commit tài liệu phải mở PR #5 riêng).

## 7. Câu hỏi còn mở

- [ ] Có bắt agent ghi khối "LỊCH SỬ THAY ĐỔI" ở đầu mỗi file code không? Chưa đưa vào `AGENTS.md` vì dễ conflict khi 3 người cùng sửa; nếu chọn có thì thêm một dòng.
- [ ] Máy nào làm máy demo: mặc định laptop của Đức. Cần ít nhất 8 GB RAM, nên có 16 GB.

## 8. Cập nhật file này thế nào

Sau mỗi buổi làm, người vừa làm sửa mục 3 (trạng thái), mục 4 (việc tiếp theo), mục 5 (việc còn lại) và mục 7 (câu hỏi còn mở) cho đúng hiện tại. **Ghi đè lên nội dung cũ, không viết nối thêm.** Lịch sử đã có trong git log. Quyết định mới thì thêm một dòng vào bảng ở mục 2.
