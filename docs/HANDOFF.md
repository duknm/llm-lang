# Handoff: LLM (Last-minute Language Model)

Cập nhật: 23/12/2026, sau giai đoạn 5 (bảo mật trước khi deploy).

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

Repo: `duknm/llm-lang`. Commit gốc `eab0f9e` (import từ CodeForge). Nhánh đang làm: `fix/auth-security`.

**Code hiện có:** khóa học, chương, bài học Markdown, ghi danh, tiến độ (người học tự đánh dấu xong, có khóa tuần tự), trang quản lý cho Author/Admin, thống kê quản lý, hồ sơ (tài khoản + khóa đang học), cấp quyền. Không còn chấm code, chế độ Mock hay tên cũ: namespace/assembly là `Llm.*` (`Llm.Api.dll`), JWT Issuer/Audience `llm`, package frontend `llm-frontend`, khóa localStorage `llm_*`, sự kiện `llm:unauthorized`, compose `llm-dev`, DB dev `llm`, email tài khoản mẫu `@example.com`. **Migration:** chỉ một `InitialCreate` (6 bảng: `users`, `courses`, `chapters`, `lessons`, `enrollments`, `lesson_progress`), đã áp lên Postgres dev. **Còn của dự án cũ:** nội dung bài học seed vẫn là lập trình (C++, Python), icon `Code2`, vài placeholder ("Nhập môn Java..."). Chưa có `Language`, `Word`, `ReviewCard`, `Quiz`.

**Bảo mật (giai đoạn 5):**
- `DbInitializer` chạy lúc khởi động: migration khi Development hoặc `Database__AutoMigrate=true`; dữ liệu mẫu **chỉ** ở Development; sau đó `AdminBootstrapper` tạo Admin đầu tiên từ `Bootstrap__*` nếu DB chưa có Admin.
- Email bootstrap đã thuộc tài khoản thường thì bỏ qua và log cảnh báo, không nâng quyền: đăng ký đang mở nên tài khoản đó có thể của người khác.
- Rate limit theo IP: đăng nhập 10 lần/phút, đăng ký 5 lần/giờ, đếm cả lần thành công. IPv6 gom theo /64; không có IP thì gom chung một nhóm `unknown`. Bộ đếm nằm trong RAM của từng instance.

**Chạy thử thật (23/12/2026, Postgres dev):** Development trên DB `llm` giữ nguyên dữ liệu, trên DB trống seed đủ 6 user / 3 khóa; Production trên DB trống với `AutoMigrate` + `Bootstrap__*` chỉ có đúng 1 Admin và 0 khóa, đăng nhập được, khởi động lại không tạo thêm; đăng nhập sai liên tục nhận 429 tiếng Việt cả qua API lẫn giao diện. Lần khởi động đầu trên DB trống có một dòng `ERR Failed executing DbCommand ... __EFMigrationsHistory`; đây là log bình thường của EF khi bảng lịch sử chưa có.

**Tài liệu:** `AGENTS.md`, `CONTEXT.md`, `README.md`, `frontend/README.md`, `docs/CONVENTIONS.md` và file này đã khớp với code sau giai đoạn 5.

**Build/test (23/12/2026, Windows):**

| Lệnh | Sau giai đoạn 4 | Sau giai đoạn 5 |
| --- | --- | --- |
| `dotnet build backend/App.sln` | 0 lỗi, 8 warning (`NU1903`) | 0 lỗi, 0 warning |
| `dotnet test backend/App.sln` | 42 passed | 77 passed, 0 failed |
| `dotnet list backend/App.sln package --vulnerable --include-transitive` | `Microsoft.Bcl.Cryptography` 10.0.2 (high) | Không có |
| `npm run lint` (frontend) | Không lỗi | Không lỗi |
| `npm test` (frontend) | 14 passed | 2 file, 15 passed, 0 failed |
| `npm run build` (frontend) | Thành công | Thành công |

### Biến môi trường khi deploy API (Render)

| Biến | Giá trị |
| --- | --- |
| `ASPNETCORE_ENVIRONMENT` | `Production` (mặc định khi không đặt). **Không đặt `Development`**: sẽ seed tài khoản có mật khẩu công khai |
| `ConnectionStrings__Default`, `Jwt__Secret` | Bí mật, xem `.env.example` |
| `Database__AutoMigrate` | `true` để tự áp migration. Không seed dữ liệu mẫu |
| `Bootstrap__AdminEmail`, `Bootstrap__AdminPassword` | Admin đầu tiên, mật khẩu 12–100 ký tự. Chỉ có tác dụng khi DB chưa có Admin; tạo xong nên xóa biến mật khẩu. Không thấy Admin thì xem cảnh báo `First admin not created` trong log |
| `Proxy__ForwardLimit` | Số proxy đứng trước API, số nguyên >= 1. Không đặt thì là `1`; giá trị sai (kể cả chuỗi rỗng) thì API dừng lúc khởi động |

**ForwardedHeaders chỉ an toàn khi API chỉ truy cập được qua proxy.** Với `Proxy__ForwardLimit = N`, API lấy mục thứ N tính từ phải của `X-Forwarded-For` làm IP của client (N = 1 là mục ngoài cùng bên phải), vì N mục cuối do N proxy đứng trước API ghi. Header có ít hơn N mục thì lấy mục ngoài cùng bên trái. Nếu API lộ trực tiếp ra Internet, client tự ghi được header này, giả mạo IP và vượt qua rate limit. Đặt `Proxy__ForwardLimit` cao hơn số proxy thật cũng gây lỗi tương tự.

Render không công bố số proxy, nên **phải kiểm tra sau lần deploy đầu**:
1. Máy A đăng nhập sai đến khi nhận 429. Máy B ở mạng khác (vd 4G) phải vẫn đăng nhập được. Nếu B cũng bị 429 thì mọi người đang chung một IP proxy: tăng `Proxy__ForwardLimit` thêm 1 rồi thử lại.
2. Khi A đang bị 429, gửi lại kèm header `X-Forwarded-For` giả: phải vẫn 429. Nếu không thì giá trị đang quá cao.

## 4. Thứ tự giai đoạn

| Giai đoạn | Việc |
| --- | --- |
| 1–2 (xong) | Lấy mốc build/test, thêm `.gitattributes`, viết lại tài liệu |
| 3 (xong) | Gỡ chấm code + Mock: `Problem`, `TestCase`, `Submission`, `SubmissionTestResult`, `Verdict`, Judge (`IJudgeClient`, `DockerJudgeClient`, `LocalProcessJudgeClient`, `JudgeWorker`, Run), `ProblemComment`, Leaderboard, chống sao chép code mẫu, Monaco Editor; chế độ Mock (`mockEngine.ts`, `seedData.ts`, cờ `VITE_USE_MOCK`, `VITE_ENABLE_P2`); test liên quan; file chỉ phục vụ chấm/demo cũ (`docker-compose.yml`, `Dockerfile`, `run_demo.py`, `start-tunnel.ps1`, `stop-tunnel.ps1`, `backend/data/*.sql`, `frontend/e2e/codeforge.spec.ts`) ; sửa `docs/CONVENTIONS.md` cho khớp |
| 4 (xong) | Đổi tên thành LLM (namespace, assembly, package, `.env.example`, compose, README, câu chữ chấm code trên giao diện và seed); email mẫu chuyển sang `example.com`; tạo lại migration thành một `InitialCreate`; chạy thử thật lần đầu với Postgres dev |
| 5 (xong) | Bảo mật trước khi deploy: không seed tài khoản mẫu ở Production; Admin đầu tiên lấy từ biến môi trường; rate limit đăng nhập / đăng ký; email mẫu còn lại sang `example.com`; vá `NU1903` |
| **6** | **Lõi từ vựng + FSRS:** `Language`, `Word`, `ReviewCard`, `ts-fsrs` |

Sau giai đoạn 6 (chưa xếp thứ tự): `Quiz` và quy tắc tiến độ mới, Công khai / Riêng tư cho khóa học, chọn dạng chữ trong hồ sơ, giao diện mèo mun, deploy Cloudflare Pages + Render + Neon, Gemini.

## 5. Hạn chế / nợ đã biết

- **Ghim `Microsoft.Bcl.Cryptography` 10.0.16** trong `Application.csproj` (GHSA-jhxf-6qff-p2jg). Bỏ dòng ghim khi `Microsoft.IdentityModel.*` tự kéo bản >= 10.0.16.
- **Runtime .NET <= 10.0.15 dính cùng lỗ hổng** (từ chối dịch vụ). Máy dev đang có 10.0.12, nên cập nhật. Khi deploy, build image mới từ `aspnet:10.0` và kiểm tra runtime >= 10.0.16.
- **CI** chỉ build + test; frontend CI chưa chạy `npm run lint`.
- **DB dev `llm`** được seed trước giai đoạn 5 nên vẫn giữ email cũ của 2 Learner mẫu; seed chỉ chạy trên DB trống.
- **`UserSecretsId`** đổi thành `llm-api-dev`: user-secrets đặt trước đây (`codeforge-api-dev`) không còn được đọc. Đặt lại, hoặc nạp `.env` bằng `set -a; . ./.env; set +a` trước `dotnet run`.
- **Docker cũ:** container `codeforge-dev-postgres-1` (đã dừng) và volume `codeforge-dev_pgdata` vẫn còn trên máy dev; không còn dùng, tự xóa khi chắc không cần (`docker rm`, `docker volume rm`).
- `localStorage` đổi khóa sang `llm_*`: trình duyệt từng chạy bản cũ sẽ mất phiên đăng nhập và lựa chọn giao diện một lần.
- API chưa có CORS. Khi tách frontend (Cloudflare Pages) và API (Render), cần cấu hình CORS với danh sách origin lấy từ biến môi trường.
- Rate limit chỉ đếm trong RAM: mất khi API khởi động lại, và không chung giữa nhiều instance. Người dùng chung một mạng cũng chung hạn mức đăng ký (5 lần/giờ).
- **Test frontend mỏng:** 2 file, 15 ca (utils, HTTP client, vài luồng UI bằng `fetch` giả). Chưa có test cho trang quản lý, hồ sơ, cấp quyền.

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
