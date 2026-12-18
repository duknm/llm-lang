# Handoff: LLM (Last-minute Language Model)

Cập nhật: 18/12/2026, sau giai đoạn 4 (đổi tên thành LLM, tạo lại migration, chạy thử thật lần đầu).

Đọc file này trước khi bắt đầu một phiên làm việc mới, dù là người hay AI agent. Thứ tự đọc tiếp theo: `AGENTS.md` → `CONTEXT.md` → `docs/CONVENTIONS.md`.

---

## 1. Dự án là gì

- Web **học ngoại ngữ**, miễn phí, giao diện chủ đề **mèo mun**. Người học đầu tiên là người thân, học cả **giao tiếp** lẫn **luyện thi**.
- Ngôn ngữ đầu tiên: **tiếng Trung** (mới bắt đầu, HSK 3.0, TOCFL, giản thể + phồn thể) và **tiếng Anh** (mới bắt đầu, TOEIC, IELTS). Sau mở rộng 15–20 ngôn ngữ.
- **Một người làm** cả backend lẫn frontend. **Không thu phí, không đặt mốc thời gian.**
- Repo copy từ CodeForge (web dạy code có chấm bài tự động, đồ án môn học). Phần chấm code, chế độ Mock và tên cũ đã gỡ; các giai đoạn còn lại ở mục 4 chuyển dần sang học ngoại ngữ.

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

Repo: `duknm/llm-lang`. Commit gốc `eab0f9e` (import từ CodeForge). Nhánh đang làm: `chore/rename-to-llm`.

**Code hiện có:** khóa học, chương, bài học Markdown, ghi danh, tiến độ (người học tự đánh dấu xong, có khóa tuần tự), trang quản lý cho Author/Admin, thống kê quản lý, hồ sơ (tài khoản + khóa đang học), cấp quyền. Không còn chấm code, chế độ Mock hay tên cũ: namespace/assembly là `Llm.*` (`Llm.Api.dll`), JWT Issuer/Audience `llm`, package frontend `llm-frontend`, khóa localStorage `llm_*`, sự kiện `llm:unauthorized`, compose `llm-dev`, DB dev `llm`, email tài khoản mẫu `@example.com`. **Migration:** chỉ một `InitialCreate` (6 bảng: `users`, `courses`, `chapters`, `lessons`, `enrollments`, `lesson_progress`), đã áp lên Postgres dev. **Còn của dự án cũ:** nội dung bài học seed vẫn là lập trình (C++, Python), icon `Code2`, vài placeholder (`sinhvien@hust.edu.vn`, "Nhập môn Java...") và 2 tài khoản seed `@hust.edu.vn`. Chưa có `Language`, `Word`, `ReviewCard`, `Quiz`.

**Chạy thử thật (18/12/2026, Postgres dev + `dotnet run` + `vite`):** đăng ký Learner, đăng xuất / đăng nhập lại, xem danh sách khóa, ghi danh và mở bài, đánh dấu hoàn thành (ghi `lesson_progress`, tiến độ 1/5), đăng nhập Author tạo khóa (Draft) và sửa slug/mô tả. Đều chạy được. Lỗi gặp: log API có một dòng `ERR Failed executing DbCommand ... __EFMigrationsHistory` ở lần khởi động đầu trên DB trống; đây là log bình thường của EF khi bảng lịch sử chưa có, sau đó migration và seed áp thành công.

**Tài liệu:** `AGENTS.md`, `CONTEXT.md`, `README.md`, `frontend/README.md`, `docs/CONVENTIONS.md` và file này đã khớp với code sau giai đoạn 4.

**Build/test (18/12/2026, Windows):**

| Lệnh | Mốc trước giai đoạn 3 | Sau giai đoạn 4 |
| --- | --- | --- |
| `dotnet build backend/App.sln` | 0 lỗi, 8 warning (`NU1903`) | 0 lỗi, 8 warning (`NU1903`, xem mục 5) |
| `dotnet test backend/App.sln` | 118 passed | 42 passed, 0 failed |
| `dotnet ef migrations has-pending-model-changes` | | Không có thay đổi |
| `npm run lint` (frontend) | Không lỗi | Không lỗi |
| `npm test` (frontend) | 2 file, 50 passed | 2 file, 14 passed, 0 failed |
| `npm run build` (frontend) | Cảnh báo chunk > 900 kB (Monaco) | Thành công, không cảnh báo chunk |

Số test giảm từ giai đoạn 3 vì test của phần chấm code đã xóa cùng code, và test frontend chạy trên Mock được viết lại thành vài ca dùng `fetch` giả.

## 4. Thứ tự giai đoạn

| Giai đoạn | Việc |
| --- | --- |
| 1–2 (xong) | Lấy mốc build/test, thêm `.gitattributes`, viết lại tài liệu |
| 3 (xong) | Gỡ chấm code + Mock: `Problem`, `TestCase`, `Submission`, `SubmissionTestResult`, `Verdict`, Judge (`IJudgeClient`, `DockerJudgeClient`, `LocalProcessJudgeClient`, `JudgeWorker`, Run), `ProblemComment`, Leaderboard, chống sao chép code mẫu, Monaco Editor; chế độ Mock (`mockEngine.ts`, `seedData.ts`, cờ `VITE_USE_MOCK`, `VITE_ENABLE_P2`); test liên quan; file chỉ phục vụ chấm/demo cũ (`docker-compose.yml`, `Dockerfile`, `run_demo.py`, `start-tunnel.ps1`, `stop-tunnel.ps1`, `backend/data/*.sql`, `frontend/e2e/codeforge.spec.ts`) ; sửa `docs/CONVENTIONS.md` cho khớp |
| 4 (xong) | Đổi tên thành LLM (namespace, assembly, package, `.env.example`, compose, README, câu chữ chấm code trên giao diện và seed); email mẫu chuyển sang `example.com`; tạo lại migration thành một `InitialCreate`; chạy thử thật lần đầu với Postgres dev |
| **5** | **Sửa bảo mật:** không seed tài khoản mẫu ở Production; Admin đầu tiên lấy từ biến môi trường; rate limit đăng nhập / đăng ký |
| **6** | **Lõi từ vựng + FSRS:** `Language`, `Word`, `ReviewCard`, `ts-fsrs` |

Sau giai đoạn 6 (chưa xếp thứ tự): `Quiz` và quy tắc tiến độ mới, Công khai / Riêng tư cho khóa học, chọn dạng chữ trong hồ sơ, giao diện mèo mun, deploy Cloudflare Pages + Render + Neon, Gemini.

## 5. Hạn chế / nợ đã biết

- **`NU1903`:** `Microsoft.Bcl.Cryptography` 10.0.2 có lỗ hổng mức high, vào gián tiếp qua `Microsoft.IdentityModel.JsonWebTokens`. Cách sửa: thêm `PackageReference` ghim bản đã vá (cần người dùng đồng ý vì là thêm package), rồi bỏ `-warnnotaserror:NU1903` trong CI.
- **CI** chỉ build + test; frontend CI chưa chạy `npm run lint`.
- **Seed Development** tạo tài khoản mẫu với mật khẩu công khai; giai đoạn 5 xử lý. Seed còn 2 Learner email `@hust.edu.vn` (trông như email thật) và placeholder `sinhvien@hust.edu.vn` / `ban@hust.edu.vn` ở trang đăng ký / đăng nhập; nên đổi sang `example.com` cùng giai đoạn 5.
- **`UserSecretsId`** đổi thành `llm-api-dev`: user-secrets đặt trước đây (`codeforge-api-dev`) không còn được đọc. Đặt lại, hoặc nạp `.env` bằng `set -a; . ./.env; set +a` trước `dotnet run`.
- **Docker cũ:** container `codeforge-dev-postgres-1` (đã dừng) và volume `codeforge-dev_pgdata` vẫn còn trên máy dev; không còn dùng, tự xóa khi chắc không cần (`docker rm`, `docker volume rm`).
- `localStorage` đổi khóa sang `llm_*`: trình duyệt từng chạy bản cũ sẽ mất phiên đăng nhập và lựa chọn giao diện một lần.
- API chưa có CORS. Khi tách frontend (Cloudflare Pages) và API (Render), cần cấu hình CORS với danh sách origin lấy từ biến môi trường.
- Đã gỡ toàn bộ rate limiter; giai đoạn 5 thêm lại cho đăng nhập/đăng ký.
- **Test frontend mỏng:** 2 file, 14 ca (utils, HTTP client, 4 luồng UI bằng `fetch` giả). Chưa có test cho trang quản lý, hồ sơ, cấp quyền.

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
