# Handoff: LLM (Last-minute Language Model)

Cập nhật: 18/12/2026, sau giai đoạn 1–2 (mốc + tài liệu).

Đọc file này trước khi bắt đầu một phiên làm việc mới, dù là người hay AI agent. Thứ tự đọc tiếp theo: `AGENTS.md` → `CONTEXT.md` → `docs/CONVENTIONS.md`.

---

## 1. Dự án là gì

- Web **học ngoại ngữ**, miễn phí, giao diện chủ đề **mèo mun**. Người học đầu tiên là người thân, học cả **giao tiếp** lẫn **luyện thi**.
- Ngôn ngữ đầu tiên: **tiếng Trung** (mới bắt đầu, HSK 3.0, TOCFL, giản thể + phồn thể) và **tiếng Anh** (mới bắt đầu, TOEIC, IELTS). Sau mở rộng 15–20 ngôn ngữ.
- **Một người làm** cả backend lẫn frontend. **Không thu phí, không đặt mốc thời gian.**
- Repo copy từ CodeForge (web dạy code có chấm bài tự động, đồ án môn học). Code hiện tại vẫn là CodeForge; các giai đoạn ở mục 4 chuyển dần sang LLM.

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
| D12 | Chế độ Mock của frontend **sẽ gỡ** (giai đoạn 3); tài liệu không nhắc nó như tính năng; thử trên Mock không tính là đã thử thật |
| D13 | Quy tắc cho AI agent nằm trong `AGENTS.md`; `CLAUDE.md` chỉ chứa `@AGENTS.md`. Agent không commit, push, tạo nhánh hay thao tác GitHub |
| D14 | Mỗi file code được sửa có khối "LỊCH SỬ THAY ĐỔI" ở đầu file (chi tiết trong `AGENTS.md`) |
| D15 | Line ending LF cho mọi file text (`.gitattributes`: `* text=auto eol=lf`) |

## 3. Trạng thái hiện tại

Repo: `duknm/llm-lang`. Commit gốc `eab0f9e` (import từ CodeForge). Nhánh đang làm: `chore/rename-llm`.

**Code vẫn là CodeForge:** chấm code (Problem, Submission, Judge bằng Docker), chế độ Mock ở frontend, tên `CodeForge` / `BKCode` trong namespace, assembly, seed, email mẫu `@bkcode.vn`, tên package `bkcode-frontend`. Chưa có `Language`, `Word`, `ReviewCard`, `Quiz`.

**Tài liệu đã viết lại cho LLM:** `AGENTS.md`, `CONTEXT.md`, `README.md`, `frontend/README.md`, file này. Đã xóa `docs/DEMO.md` và `docs/c-programming-course-outline.md` (của CodeForge). `docs/CONVENTIONS.md` **chưa sửa**, vẫn mô tả chấm code và cấu trúc cũ; sửa ở giai đoạn 3.

**Mốc build/test (18/12/2026, Windows, trước khi sửa tài liệu):**

| Lệnh | Kết quả |
| --- | --- |
| `dotnet build backend/App.sln` | Thành công, 0 lỗi, 8 warning (đều `NU1903`, xem mục 5) |
| `dotnet test backend/App.sln` | 118 passed, 0 failed, 0 skipped |
| `npm run lint` (frontend) | Thành công, không lỗi |
| `npm test` (frontend) | 2 file, 50 passed, 0 failed |
| `npm run build` (frontend) | Thành công; cảnh báo chunk > 900 kB (`monaco-vendor` ~4,7 MB) |

Line ending: sau khi thêm `.gitattributes`, `git ls-files --eol` cho 261/261 file text lưu LF trong index, không file nào cần renormalize.

## 4. Thứ tự giai đoạn

| Giai đoạn | Việc |
| --- | --- |
| 1–2 (xong) | Lấy mốc build/test, thêm `.gitattributes`, viết lại tài liệu |
| **3** | **Gỡ chấm code + Mock:** `Problem`, `TestCase`, `Submission`, `SubmissionTestResult`, `Verdict`, Judge (`IJudgeClient`, `DockerJudgeClient`, `LocalProcessJudgeClient`, `JudgeWorker`, Run), `ProblemComment`, Leaderboard, chống sao chép code mẫu, Monaco Editor; chế độ Mock (`mockEngine.ts`, `seedData.ts`, cờ `VITE_USE_MOCK`, `VITE_ENABLE_P2`); test liên quan; file chỉ phục vụ chấm/demo cũ (`docker-compose.yml`, `Dockerfile`, `run_demo.py`, `start-tunnel.ps1`, `stop-tunnel.ps1`, `backend/data/*.sql`, `frontend/e2e/codeforge.spec.ts`) — xem lại từng file trước khi xóa. Sửa `docs/CONVENTIONS.md` cho khớp, kèm bỏ mọi chỗ nhắc dự án công ty (`ICrmContext` ở mục 3.1, đoạn "Bài học từ dự án cũ" ở mục 3.11) |
| **4** | **Đổi tên CodeForge / BKCode thành LLM** (namespace, assembly, package, `.env.example`, compose, CI) và **tạo lại migration** từ đầu |
| **5** | **Sửa bảo mật:** không seed tài khoản mẫu ở Production; Admin đầu tiên lấy từ biến môi trường; rate limit đăng nhập / đăng ký; email mẫu chuyển sang `example.com` |
| **6** | **Lõi từ vựng + FSRS:** `Language`, `Word`, `ReviewCard`, `ts-fsrs` |

Sau giai đoạn 6 (chưa xếp thứ tự): `Quiz` và quy tắc tiến độ mới, Công khai / Riêng tư cho khóa học, chọn dạng chữ trong hồ sơ, giao diện mèo mun, deploy Cloudflare Pages + Render + Neon, Gemini.

## 5. Hạn chế / nợ đã biết

- **`NU1903`:** `Microsoft.Bcl.Cryptography` 10.0.2 có lỗ hổng mức high, vào gián tiếp qua `Microsoft.IdentityModel.JsonWebTokens`. Cách sửa: thêm `PackageReference` ghim bản đã vá (cần người dùng đồng ý vì là thêm package), rồi bỏ `-warnnotaserror:NU1903` trong CI.
- **CI (`.github/workflows/backend-ci.yml`, `frontend-ci.yml`)** còn từ CodeForge, chưa xem lại cho LLM.
- **`.env.example`** còn tên `codeforge` và cấu hình chấm (`Docker__Endpoint`, `Judge__Provider`); sửa ở giai đoạn 3–4.
- **Seed Development** tạo tài khoản mẫu với mật khẩu công khai; giai đoạn 5 xử lý.
- **Bundle frontend lớn** vì Monaco; hết khi gỡ Monaco ở giai đoạn 3.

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
