# LLMoon (Last-minute Language Moon)

Web học ngoại ngữ miễn phí, giao diện chủ đề mèo mun. Người học học theo khóa học → chương → bài học, làm quiz cuối mỗi bài và ôn từ vựng bằng flashcard lặp lại ngắt quãng (FSRS). Học được cả giao tiếp lẫn luyện thi.

**Ngôn ngữ đầu tiên**

| Ngôn ngữ | Trình độ bắt đầu | Luyện thi |
| --- | --- | --- |
| Tiếng Trung (giản thể và phồn thể) | Mới bắt đầu | HSK 3.0, TOCFL |
| Tiếng Anh | Mới bắt đầu | TOEIC, IELTS |

Sau mở rộng lên 15–20 ngôn ngữ. Ngôn ngữ là dữ liệu trong bảng `Language`, không viết cứng trong code.

**Vai trò:** học viên tự đăng ký (Learner); Author tạo khóa học và đặt Công khai / Riêng tư; Admin quản trị và cấp quyền Author.

> Dự án được chuyển từ một web dạy code cũ sang học ngoại ngữ. Phần chấm code đã gỡ hết, chỉ còn khóa học mẫu ở môi trường Development có nội dung lập trình; lộ trình nằm trong [docs/HANDOFF.md](docs/HANDOFF.md).

## Stack

| Phần | Công nghệ |
| --- | --- |
| Backend | ASP.NET Core 10, EF Core, PostgreSQL. 4 project: Api / Application / Domain / Infrastructure |
| Frontend | React, Vite, TypeScript, Tailwind CSS, TanStack Query |
| Flashcard | FSRS-6 qua thư viện `ts-fsrs` |
| AI | Gemini API, chỉ gọi từ backend (dự kiến) |
| Deploy | Cloudflare Pages (frontend), Cloudflare KV (hình), Render (API), Neon (PostgreSQL) |

## Chạy local

Cần .NET SDK 10, Node.js 24 và Docker Desktop (chỉ để chạy PostgreSQL). Chạy từ thư mục gốc của repo.

**Cửa sổ 1: PostgreSQL và backend**

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Đặt mật khẩu PostgreSQL trong `.env` và dùng cùng mật khẩu trong chuỗi kết nối bên dưới. Thay các giá trị trong `<...>` bằng cấu hình local của bạn, không commit.

```powershell
docker compose --env-file .env -f deploy/docker-compose.dev.yml up -d
dotnet user-secrets --project backend/src/Api set "ConnectionStrings:Default" "<giống ConnectionStrings__Default trong .env, bỏ dấu ngoặc kép>"
dotnet user-secrets --project backend/src/Api set "Jwt:Secret" "<chuỗi ngẫu nhiên tối thiểu 32 ký tự>"
dotnet run --project backend/src/Api
```

PostgreSQL mở ở `127.0.0.1:5433`. API chạy ở `http://localhost:5000`; ở môi trường Development, API tự áp migration khi khởi động. [Swagger](http://localhost:5000/swagger) · [Health](http://localhost:5000/health)

**Cửa sổ 2: frontend**

```powershell
cd frontend
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Trong `frontend/.env`, giữ `VITE_PROXY_TARGET=http://localhost:5000` để Vite chuyển các yêu cầu `/api` sang backend. Mở [http://localhost:5173](http://localhost:5173).

**Cửa sổ 3 (chỉ khi thử hình ảnh): kho hình**

Vite không chạy Function `frontend/functions/`, nên thiếu cửa sổ này thì web vẫn chạy nhưng không tải và không hiện hình. Kho nằm trên máy, trong `frontend/.wrangler/`, không cần tài khoản Cloudflare. Lần đầu `npx` tải `wrangler` về bộ nhớ đệm của npm.

```powershell
cd frontend
$env:WRANGLER_SEND_METRICS = 'false'
$env:CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = 'false'
npx wrangler@4.177.0 pages dev public --port 8788 --ip 127.0.0.1 --kv IMAGES --binding VITE_API_BASE_URL=http://127.0.0.1:5000 --compatibility-date=2026-12-23
```

Giữ dòng `CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV`: theo tài liệu, `wrangler` tự đọc `frontend/.env`, nơi `VITE_API_BASE_URL` để trống. Mở web bằng `localhost`, không bằng địa chỉ mạng nội bộ: trên `http` trình duyệt không cho chèn hình.

## Kiểm thử

```powershell
dotnet build backend/App.sln
dotnet test backend/App.sln
node --test scripts/*.test.mjs
```

```powershell
cd frontend
npm run lint
npm test
npm run build
```

Dừng API đang chạy bằng `dotnet run` trước khi build backend, vì tiến trình API giữ khóa các file DLL. Kết quả mốc gần nhất ghi trong [docs/HANDOFF.md](docs/HANDOFF.md).

## Thư mục

| Thư mục | Nội dung |
| --- | --- |
| [backend/](backend/) | ASP.NET Core API, `App.sln` |
| [frontend/](frontend/) | React + Vite |
| [deploy/](deploy/) | Docker Compose cho PostgreSQL local |
| [scripts/](scripts/) | Script sinh dữ liệu từ vựng (`node scripts/build-hsk-word-list.mjs`) |
| [docs/](docs/) | Bàn giao, tính năng, quy ước, deploy |

## Ghi công

- Từ vựng HSK 3.0 cấp 1: [complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary) (MIT); nghĩa tiếng Anh từ [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) (CC BY-SA 4.0); nghĩa tiếng Việt tự soạn với AI hỗ trợ, tham khảo [CVDICT](https://github.com/ph0ngp/CVDICT) của Phong Phan (CC BY-SA 4.0).
- Lịch ôn: [`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs) (MIT) và phụ thuộc `@open-spaced-repetition/srs-kit` (BSD-3-Clause).

Chi tiết và các thay đổi so với nguồn: [ATTRIBUTION.md](backend/src/Infrastructure/Persistence/ReferenceData/ATTRIBUTION.md).

[Bàn giao dự án](docs/HANDOFF.md) · [Tính năng](docs/FEATURES.md) · [Deploy](docs/DEPLOY.md) · [Viết file chương để nhập](docs/CONTENT-FORMAT.md) · [Thuật ngữ](CONTEXT.md) · [Quy ước code](docs/CONVENTIONS.md) · [Quy tắc cho AI agent](AGENTS.md)
