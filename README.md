# CodeForge — Nền tảng học lập trình và chấm bài tự động

CodeForge là đồ án học lập trình theo lộ trình khóa học, chương và bài học. Người học đọc bài, viết code bằng C17, C++, Python hoặc Java trong Monaco Editor, chạy thử với dữ liệu tự nhập và nộp bài để chấm.

## Chạy nhanh bằng Mock

Cần Node.js 22 và npm. Chế độ Mock dùng dữ liệu mẫu trong trình duyệt để trải nghiệm ba vai trò Learner, Author và Admin.

```powershell
cd frontend
npm ci
$env:VITE_USE_MOCK = 'true'
$env:VITE_ENABLE_P2 = 'true'
npm run dev
```

Vào **Đăng nhập** và chọn một tài khoản demo. Nút **Khôi phục dữ liệu mẫu** đưa dữ liệu Mock về trạng thái ban đầu. Trên điện thoại, nút này nằm trong menu điều hướng. Bản build production (không đặt `VITE_USE_MOCK=true`) tự ẩn nút chuyển sang Mock API. [Mở CodeForge](http://localhost:5173)

## Chạy bản demo bằng Docker Compose

Chạy các lệnh sau ở thư mục gốc trên laptop có Docker Desktop ở chế độ Linux containers. Tạo `.env` từ `.env.example` nếu cần, đặt mật khẩu PostgreSQL riêng và khóa ký JWT ngẫu nhiên dài tối thiểu 32 ký tự.

```powershell
docker pull gcc:14
docker pull python:3.12-slim
docker pull eclipse-temurin:21-jdk
docker compose up -d --build
docker compose ps
```

Mở [CodeForge trên laptop demo](http://127.0.0.1:8080). Nginx chuyển yêu cầu API sang `api:8080`. Lần đầu, API Development áp migration và nạp tài khoản cùng dữ liệu mẫu. PostgreSQL lưu dữ liệu trong volume của Compose. Để nạp thêm hai khóa học thực hành (idempotent, có thể chạy lại) sau khi API sẵn sàng, chạy:

```powershell
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
# Khóa Kỹ thuật lập trình cơ bản với C (7 chương, 32 bài học, 32 bài thực hành, 164 test cases)
Get-Content -Raw -Encoding utf8 backend/data/c-course-practice.sql | docker compose exec -T postgres sh -c 'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
# Khóa Luyện thi Học sinh giỏi Tin học & Thuật toán (8 chương, 65 bài tập, 665 test cases đánh đố)
Get-Content -Raw -Encoding utf8 backend/data/hsg-algorithms-course.sql | docker compose exec -T postgres sh -c 'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Bản demo dùng tài khoản mẫu có thông tin đăng nhập công khai và API cần Docker socket để chấm bài. Trình chiếu trực tiếp trên laptop qua địa chỉ loopback ở trên; không mở cổng công khai dài hạn ra Internet. Nếu cần chia sẻ tạm thời trong nội bộ để kiểm thử nhanh, có thể dùng [start-tunnel.ps1](start-tunnel.ps1) (yêu cầu sẵn `tools/cloudflared.exe`) và dừng ngay sau khi test bằng [stop-tunnel.ps1](stop-tunnel.ps1) hoặc `docker compose stop`.

## Chạy Live trên máy local

Cần thêm .NET SDK 10 và Docker Desktop đang chạy với Linux containers. Chạy từ thư mục gốc của repo.

**Cửa sổ 1 — PostgreSQL và backend**

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Đặt mật khẩu PostgreSQL cục bộ trong file `.env` và dùng cùng mật khẩu trong `ConnectionStrings__Default`. Thay các giá trị giữ chỗ trong hai lệnh `dotnet user-secrets` bằng cấu hình local của bạn.

```powershell
docker compose --env-file .env -f deploy/docker-compose.dev.yml up -d
docker pull gcc:14
docker pull python:3.12-slim
docker pull eclipse-temurin:21-jdk
dotnet user-secrets --project backend/src/Api set "ConnectionStrings:Default" "<giống ConnectionStrings__Default trong .env>"
dotnet user-secrets --project backend/src/Api set "Jwt:Secret" "<chuỗi ngẫu nhiên tối thiểu 32 ký tự>"
dotnet run --project backend/src/Api
```

PostgreSQL dev mở ở `127.0.0.1:5433`. API chạy ở `http://localhost:5000`. Trong môi trường Development, API tự áp migration và nạp dữ liệu mẫu khi database còn trống. [Swagger](http://localhost:5000/swagger) · [Kiểm tra trạng thái API](http://localhost:5000/health)

**Cửa sổ 2 — Frontend kết nối backend**

```powershell
cd frontend
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Kiểm tra các giá trị sau trong `frontend/.env`.

```dotenv
VITE_USE_MOCK=false
VITE_ENABLE_P2=false
VITE_API_BASE_URL=
VITE_PROXY_TARGET=http://localhost:5000
```

```powershell
npm run dev
```

Nếu thanh điều hướng trên desktop đang hiện **Mock API**, bấm nút đó để chuyển sang **Live API** rồi đăng nhập lại. Vite chuyển các yêu cầu `/api` sang backend. [Mở CodeForge](http://localhost:5173)

### Thử một luồng học

Với PostgreSQL mới, khởi động API ở môi trường Development một lần để tạo bảng và tài khoản mẫu. Hai tệp SQL dưới đây tra chủ sở hữu theo email `author@bkcode.vn`, có thể chạy lại an toàn trên cùng cơ sở dữ liệu:

- [c-course-practice.sql](backend/data/c-course-practice.sql): nạp khóa **Kỹ thuật lập trình cơ bản với C** gồm **7 chương, 32 bài học, 32 bài thực hành và 164 ca chấm** (mỗi chủ đề gồm bài mức rất dễ + bài nâng nhẹ, cuối mỗi chương có bài ôn tập tổng hợp `CREV01`–`CREV06`). [Đề cương khóa C](docs/c-programming-course-outline.md)
- [hsg-algorithms-course.sql](backend/data/hsg-algorithms-course.sql): nạp khóa **Luyện thi Học sinh giỏi Tin học & Thuật toán** (`luyen-thi-hsg-tin-hoc`) gồm **8 chương, 65 bài học/bài tập** (31 Dễ, 22 Trung bình, 12 Khó, phân loại theo 18 thẻ dạng bài) và **665 test cases** (80 mẫu + 585 ẩn có chủ đích đánh đố bẫy biên, tràn số 64-bit, tham lam sai và độ phức tạp).

Mở PowerShell ở thư mục gốc và chạy lệnh sau với PostgreSQL của Docker Compose dev:

```powershell
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Get-Content -Raw -Encoding utf8 backend/data/c-course-practice.sql | docker compose --env-file .env -f deploy/docker-compose.dev.yml exec -T postgres sh -c 'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
Get-Content -Raw -Encoding utf8 backend/data/hsg-algorithms-course.sql | docker compose --env-file .env -f deploy/docker-compose.dev.yml exec -T postgres sh -c 'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

1. Đăng nhập với vai trò **Learner**, mở một khóa học và bấm **Đăng ký khóa học** (bắt buộc ghi danh trước khi mở bài học), sau đó đọc bài đầu tiên.
2. Mở bài tập đính kèm (trang chi tiết bài tập yêu cầu đăng nhập). Trình soạn thảo nạp sẵn khung code khởi tạo sạch theo ngôn ngữ; đề bài có sẵn **Hướng dẫn chi tiết từng bước** và khung **Code mẫu tham khảo** thu gọn để đối chiếu. Chạy thử rồi nộp lời giải (với bài **SUM2**, input `3 5` cho kết quả `8`).
3. Theo dõi bài nộp từ `Pending` qua `Judging` đến `Done`. Kết quả `AC` được tính vào tiến độ và mở bài kế tiếp trong khóa có mở khóa tuần tự. Xem lại mã nguồn của mình ở **Lịch sử nộp bài**.

Backend gọi Docker CLI theo context hiện hành, chuẩn bị chương trình một lần và chạy mỗi test trong một container riêng. Để thử luồng quản lý, dùng Admin cấp quyền Author, sau đó dùng Author tạo khóa học, thêm chương và bài học rồi xuất bản để Learner xem được.

## Tình trạng tính năng

- **Live** hỗ trợ mọi tính năng trừ nhóm P2: tài khoản và phân quyền, khóa học và bài học (bắt buộc ghi danh trước khi học), kho bài tập có bộ lọc theo **khóa học** (`?course=<slug>`) và **thẻ dạng bài**, yêu cầu đăng nhập khi xem chi tiết bài tập, Monaco Editor 100% offline với khung code khởi tạo sạch, hướng dẫn từng bước và code mẫu thu gọn, chạy thử và nộp bài bằng C17, C++, Python hoặc Java, tiến độ và mở khóa tuần tự, lịch sử nộp bài, bảng xếp hạng, quản lý khóa học/chương/bài học, quản lý bài tập với test nhập tay hoặc file ZIP, kiểm tra lời giải mẫu, hồ sơ cá nhân, danh sách học viên, thống kê quản lý, cấp quyền Author và tự ẩn nút chuyển Mock API trên bản production.
- **Chống sao chép code mẫu 3 lớp (khóa `luyen-thi-hsg-tin-hoc`):** áp dụng riêng cho `Learner` (miễn trừ `Admin` và `Author` sở hữu bài), vẫn cho phép copy phần *Ví dụ mẫu*:
  1. Khóa sao chép khung code mẫu trên UI (ẩn nút Sao chép, bật `select-none`, chặn `copy`/`cut`/`contextmenu`/`dragstart`).
  2. Chặn dán (`Paste`) và kéo thả vào Monaco Editor kèm thanh cảnh báo.
  3. Kiểm tra trùng lặp code mẫu phía server (`SampleCodeSimilarityChecker` trong `SubmissionService.CreateAsync`): phát hiện copy nguyên văn, giữ comment hướng dẫn, hoặc đổi tên biến bằng so khớp cấu trúc token 5-gram (Jaccard ≥ 0.85, trả về `400 Bad Request`).
- **Nhóm P2:** thảo luận (F14) và lời giải mở sau khi AC (F15) đã có API Live; gợi ý AI (F16) mới chỉ có ở Mock. Vì `VITE_ENABLE_P2` bật cả ba cùng lúc, khi chạy Live hãy giữ `VITE_ENABLE_P2=false` cho tới khi có F16.

## Kiểm thử

Chạy backend từ thư mục gốc của repo.

```powershell
dotnet build backend/App.sln
dotnet test backend/App.sln
```

Bộ test backend (xUnit) hiện có **115 ca**, tất cả đều pass (bao gồm kiểm thử ghi danh, lọc bài theo khóa học và chống sao chép code mẫu HSG). GitHub Actions (`.github/workflows/backend-ci.yml`) tự chạy build và test mỗi khi có thay đổi trong `backend/`. Nếu API đang chạy bằng `dotnet run`, hãy dừng nó trước khi build, vì tiến trình API giữ khóa các file DLL trong `backend/src/Api/bin`.

Chạy frontend từ thư mục gốc trong cửa sổ riêng. Playwright dùng Google Chrome và khởi động Vite ở cổng 5173. Hãy dừng Vite Live trên cổng này trước khi chạy bộ Playwright Mock.

```powershell
cd frontend
$env:VITE_USE_MOCK = 'true'
$env:VITE_ENABLE_P2 = 'true'
npm run lint
npm test
npm run test:e2e
npm run build
```

Bộ kiểm thử unit & tích hợp giao diện (Vitest) hiện có **50 ca** trên 2 tệp test, tất cả đều pass. Lần rà soát trình duyệt gần nhất đã kiểm tra 14 màn hình trên Chrome ở desktop và mobile (23 ca Mock, 19 ca Live và 5 ca hồi quy giao diện).

## Cấu trúc thư mục

| Thư mục | Nội dung |
| --- | --- |
| [frontend/](frontend/) | React, Vite, TypeScript, Tailwind CSS, Monaco Editor offline và TanStack Query |
| [backend/](backend/) | ASP.NET Core 10, EF Core và PostgreSQL. `App.sln` gồm Api, Application, Domain và Infrastructure |
| [backend/data/](backend/data/) | Tệp SQL idempotent nạp khóa C (`c-course-practice.sql`) và khóa Luyện thi HSG (`hsg-algorithms-course.sql`) |
| [deploy/](deploy/) | Docker Compose cho PostgreSQL cục bộ |

[Hướng dẫn frontend](frontend/README.md) · [Kịch bản demo](docs/DEMO.md) · [Quy ước dự án](docs/CONVENTIONS.md) · [Bàn giao dự án](docs/HANDOFF.md)
