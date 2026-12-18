# Handoff: LLM (Last-minute Language Model)

Cập nhật: 18/12/2026, sau giai đoạn 3 (gỡ chấm code + Mock).

Đọc file này trước khi bắt đầu một phiên làm việc mới, dù là người hay AI agent. Thứ tự đọc tiếp theo: `AGENTS.md` → `CONTEXT.md` → `docs/CONVENTIONS.md`.

---

## 1. Dự án là gì

- Web **học ngoại ngữ**, miễn phí, giao diện chủ đề **mèo mun**. Người học đầu tiên là người thân, học cả **giao tiếp** lẫn **luyện thi**.
- Ngôn ngữ đầu tiên: **tiếng Trung** (mới bắt đầu, HSK 3.0, TOCFL, giản thể + phồn thể) và **tiếng Anh** (mới bắt đầu, TOEIC, IELTS). Sau mở rộng 15–20 ngôn ngữ.
- **Một người làm** cả backend lẫn frontend. **Không thu phí, không đặt mốc thời gian.**
- Repo copy từ CodeForge (web dạy code có chấm bài tự động, đồ án môn học). Phần chấm code và chế độ Mock đã gỡ; các giai đoạn còn lại ở mục 4 chuyển dần sang LLM.

## 2. Quyết định đã chốt

Muốn đổi điểm nào thì sửa file này cùng tài liệu liên quan.

| # | Quyết định |
| --- | --- |
| D1 | Backend ASP.NET Core trên .NET 10 (LTS), EF Core, PostgreSQL |
| D2 | Frontend React + Vite + TypeScript, Tailwind, TanStack Query |
| D3 | Kiến trúc 4 project Api / Application / Domain / Infrastructure; Controller → Service → DbContext, không Repository |
| D4 | API REST `/api/...`, JSON camelCase, trả thẳng DTO, lỗi theo `ProblemDetails`. Hợp đồng API = `frontend/src/types/api.ts` + `frontend/src/api/client.ts`; đổi API thì sửa luôn hai file này |
| D5 | 3 role: **Learner**, **Author**, **Admin**. Học viên **tự đăng ký**. Author tạo khóa học và đặt **Công khai / Riêng tư**; Author chỉ sửa khóa có `OwnerId` là mình; Admin sửa tất cả và cấp quyền Author |
| D6 | **Ngôn ngữ là dữ liệu** (bảng `Language`), không viết cứng |
| D7 | Giản thể / phồn thể là hai biến thể chữ của cùng `Language` `zh`. Mỗi `Word` lưu `Text` + `TextAlt`; người học chọn dạng hiển thị trong hồ sơ |
| D8 | Flashcard dùng **FSRS** qua thư viện `ts-fsrs` |
| D9 | **Bài học tính là xong khi đạt quiz của bài**, thay cho "có bài nộp AC" |
| D10 | Deploy: **Cloudflare Pages** (frontend) + **Render** (API) + **Neon** (PostgreSQL) |
| D11 | Gemini API (nếu thêm) **chỉ gọi từ backend**, key không ra frontend |
| D12 | Frontend **không có chế độ Mock** (đã gỡ ở giai đoạn 3). Chỉ tính là đã thử thật khi chạy với backend và database thật |
| D13 | Quy tắc cho AI agent nằm trong `AGENTS.md`; `CLAUDE.md` chỉ chứa `@AGENTS.md`. Agent không commit, push, tạo nhánh hay thao tác GitHub |
| D14 | Mỗi file code được sửa có khối "LỊCH SỬ THAY ĐỔI" ở đầu file (chi tiết trong `AGENTS.md`) |
| D15 | Line ending LF cho mọi file text (`.gitattributes`: `* text=auto eol=lf`) |

## 3. Trạng thái hiện tại

Repo: `duknm/llm-lang`. Commit gốc `eab0f9e` (import từ CodeForge). Nhánh đang làm: `chore/remove-judging`.

**Code hiện có:** khóa học, chương, bài học Markdown, ghi danh, tiến độ (người học tự đánh dấu xong, có khóa tuần tự), trang quản lý cho Author/Admin, thống kê quản lý, hồ sơ (tài khoản + khóa đang học), cấp quyền. Đã gỡ toàn bộ chấm code (Problem, TestCase, Submission, Judge, bình luận, bảng xếp hạng, Monaco) và chế độ Mock; migration `RemoveJudging` xóa các bảng tương ứng và cột `lessons.problem_id`. **Còn của CodeForge:** tên `CodeForge` / `BKCode` trong namespace, assembly, seed, email mẫu `@bkcode.vn`, tên package `bkcode-frontend`; nội dung bài học seed vẫn là lập trình. Chưa có `Language`, `Word`, `ReviewCard`, `Quiz`.

**Tài liệu:** `AGENTS.md`, `CONTEXT.md`, `README.md`, `frontend/README.md`, `docs/CONVENTIONS.md` và file này đã khớp với code sau giai đoạn 3.

**Build/test (18/12/2026, Windows):**

| Lệnh | Mốc trước giai đoạn 3 | Sau giai đoạn 3 |
| --- | --- | --- |
| `dotnet build backend/App.sln` | 0 lỗi, 8 warning (`NU1903`) | 0 lỗi, 8 warning (`NU1903`, xem mục 5) |
| `dotnet test backend/App.sln` | 118 passed | 42 passed, 0 failed |
| `npm run lint` (frontend) | Không lỗi | Không lỗi |
| `npm test` (frontend) | 2 file, 50 passed | 2 file, 14 passed, 0 failed |
| `npm run build` (frontend) | Cảnh báo chunk > 900 kB (Monaco) | Thành công, không cảnh báo chunk |

Số test giảm vì test của phần chấm code đã xóa cùng code, và test frontend chạy trên Mock được viết lại thành vài ca dùng `fetch` giả.

## 4. Thứ tự giai đoạn

| Giai đoạn | Việc |
| --- | --- |
| 1–2 (xong) | Lấy mốc build/test, thêm `.gitattributes`, viết lại tài liệu |
| 3 (xong) | Gỡ chấm code + Mock: `Problem`, `TestCase`, `Submission`, `SubmissionTestResult`, `Verdict`, Judge (`IJudgeClient`, `DockerJudgeClient`, `LocalProcessJudgeClient`, `JudgeWorker`, Run), `ProblemComment`, Leaderboard, chống sao chép code mẫu, Monaco Editor; chế độ Mock (`mockEngine.ts`, `seedData.ts`, cờ `VITE_USE_MOCK`, `VITE_ENABLE_P2`); test liên quan; file chỉ phục vụ chấm/demo cũ (`docker-compose.yml`, `Dockerfile`, `run_demo.py`, `start-tunnel.ps1`, `stop-tunnel.ps1`, `backend/data/*.sql`, `frontend/e2e/codeforge.spec.ts`) ; sửa `docs/CONVENTIONS.md` cho khớp |
| **4** | **Đổi tên CodeForge / BKCode thành LLM** (namespace, assembly, package, `.env.example`, compose, CI) và **tạo lại migration** từ đầu |
| **5** | **Sửa bảo mật:** không seed tài khoản mẫu ở Production; Admin đầu tiên lấy từ biến môi trường; rate limit đăng nhập / đăng ký; email mẫu chuyển sang `example.com` |
| **6** | **Lõi từ vựng + FSRS:** `Language`, `Word`, `ReviewCard`, `ts-fsrs` |

Sau giai đoạn 6 (chưa xếp thứ tự): `Quiz` và quy tắc tiến độ mới, Công khai / Riêng tư cho khóa học, chọn dạng chữ trong hồ sơ, giao diện mèo mun, deploy Cloudflare Pages + Render + Neon, Gemini.

## 5. Hạn chế / nợ đã biết

- **`NU1903`:** `Microsoft.Bcl.Cryptography` 10.0.2 có lỗ hổng mức high, vào gián tiếp qua `Microsoft.IdentityModel.JsonWebTokens`. Cách sửa: thêm `PackageReference` ghim bản đã vá (cần người dùng đồng ý vì là thêm package), rồi bỏ `-warnnotaserror:NU1903` trong CI.
- **CI** chỉ build + test; frontend CI chưa chạy `npm run lint`.
- **`.env.example`** còn tên `codeforge`; đổi ở giai đoạn 4.
- **Seed Development** tạo tài khoản mẫu với mật khẩu công khai; giai đoạn 5 xử lý.
- API chưa có CORS. Khi tách frontend (Cloudflare Pages) và API (Render), cần cấu hình CORS với danh sách origin lấy từ biến môi trường.
- Đã gỡ toàn bộ rate limiter; giai đoạn 5 thêm lại cho đăng nhập/đăng ký.
- **Test frontend mỏng:** 2 file, 14 ca (utils, HTTP client, 4 luồng UI bằng `fetch` giả). Chưa có test cho trang quản lý, hồ sơ, cấp quyền.
- **Migration `RemoveJudging` chưa áp lên DB local** (Postgres dev không chạy lúc làm giai đoạn 3). Áp bằng `dotnet ef database update` khi bật Postgres dev, hoặc để giai đoạn 4 tạo lại migration từ đầu.

## 6. Lưu ý quan trọng

- Không đưa code hay file từ dự án công ty vào repo.
- Không đưa bí mật vào repo, kể cả `.env`, user-secrets, connection string của Neon.
- Không chạy migration hay lệnh xóa dữ liệu trên Neon khi chưa xác nhận đúng database.

## 7. Câu hỏi còn mở

- [ ] Kỳ thi (HSK 3.0, TOCFL, TOEIC, IELTS) lưu thế nào: nhãn trên khóa học, hay bảng riêng?
- [ ] "Hôm nay cần ôn" của FSRS tính theo múi giờ của người học hay giờ server?
- [ ] Bài học không có quiz thì tính xong thế nào: người học tự đánh dấu như hiện tại, hay bắt buộc mọi bài có quiz?

## 8. Cập nhật file này thế nào

Sau mỗi buổi làm, sửa mục 3 (trạng thái), mục 4 (giai đoạn), mục 5 (nợ) và mục 7 (câu hỏi còn mở) cho đúng hiện tại. **Ghi đè lên nội dung cũ, không viết nối thêm.** Lịch sử đã có trong git log. Quyết định mới thì thêm một dòng vào bảng ở mục 2.
