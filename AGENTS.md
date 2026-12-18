# Hướng dẫn cho AI agent

File này áp dụng cho mọi agent làm việc trong repo: Claude Code, Antigravity, Gemini, Codex...
`CLAUDE.md` chỉ trỏ về file này, để mọi công cụ dùng chung một bộ quy tắc.

Dự án: **LLM (Last-minute Language Model)**, web học ngoại ngữ. Một người làm cả backend lẫn frontend.

## Đọc trước khi sửa code

1. `docs/HANDOFF.md`: dự án là gì, quyết định đã chốt, trạng thái hiện tại, giai đoạn đang làm.
2. `CONTEXT.md`: thuật ngữ và các bẫy đã biết. Đọc trước khi đụng tới tiến độ, phân quyền hoặc dữ liệu.
3. `docs/CONVENTIONS.md`: cấu trúc thư mục, đặt tên, API, xử lý lỗi, phân quyền. **Bắt buộc.**
   File này vẫn còn phần chấm code và chế độ Mock của dự án cũ (CodeForge), sẽ sửa ở giai đoạn 3. Chỗ nào mâu thuẫn với `docs/HANDOFF.md` hoặc `CONTEXT.md` thì theo hai file đó.
4. Mô tả task: phạm vi, tiêu chí xong.

## Nguyên tắc code

- **Bớt trước khi thêm.** Trước khi tạo file, class hay package mới, hỏi theo thứ tự: có cần thật không → service hoặc component hiện có nhận thêm được không → thư viện chuẩn hoặc tính năng sẵn của .NET / React / SQL có làm được không → chỉ khi cả ba đều không thì mới viết mới, với diff ngắn nhất.
- **Không tạo interface chỉ có một implementation**, trừ các boundary đã liệt kê trong `docs/CONVENTIONS.md` (`IAppDbContext`, `ICurrentUser`; `IJudgeClient` sẽ gỡ ở giai đoạn 3).
- **Không thêm package NuGet / npm** khi người dùng chưa đồng ý.
- **Sửa ở gốc lỗi**, không vá ở từng nơi gọi.
- **Dọn code chết ngay trong cùng thay đổi**: method không còn ai gọi, import thừa, file cũ đã được thay thế.
- **Đúng phạm vi.** Chỉ sửa những gì task cần. Thấy vấn đề ngoài phạm vi thì ghi lại và báo, không tự sửa.
- **Ngôn ngữ học là dữ liệu** (bảng `Language`), không viết cứng bằng `enum`, `switch` hay `if` theo mã ngôn ngữ.
- **Gemini API (nếu dùng) chỉ gọi từ backend.** Key không bao giờ nằm trong frontend, bundle hay biến `VITE_*`.

## Khối "LỊCH SỬ THAY ĐỔI"

Mỗi file code được sửa có một khối comment ở đầu file, ghi lịch sử thay đổi:

- Viết **tiếng Việt**, dòng **mới nhất ở trên**, mỗi dòng: `YYYY-MM-DD: đổi gì`.
- Tạo khối nếu file chưa có; sửa file thì thêm một dòng mới ở trên cùng của khối.
- Bỏ qua file tự sinh (migration, `*.Designer.cs`, `AppDbContextModelSnapshot.cs`, `package-lock.json`, `dist/`) và file không cho comment (JSON, `.env*`...).

```csharp
// LỊCH SỬ THAY ĐỔI
// 2026-12-20: thêm kiểm tra quiz đạt trước khi ghi tiến độ
// 2026-12-18: tạo file
```

```ts
// LỊCH SỬ THAY ĐỔI
// 2026-12-20: đổi kiểu trả về của getCourse
```

## API

- Hợp đồng API là `frontend/src/types/api.ts` + `frontend/src/api/client.ts`.
- **Đổi API (route, DTO, status code) thì sửa luôn hai file trên trong cùng thay đổi**, và nhắc trong báo cáo.

## Git

- **Không commit, merge hay rebase** trừ khi người dùng yêu cầu rõ ràng. Người dùng tự đọc diff rồi mới commit.
- **Không push, không tạo nhánh, không thao tác GitHub** (PR, issue, release, workflow, cài đặt repo).
- Không dùng `git reset --hard`, `git clean`, `git checkout -- .` hay force push.
- Giữ nguyên mọi thay đổi chưa commit có sẵn trước khi agent bắt đầu.
- Nhánh (người dùng tự tạo): `feat/<tên>`, `fix/<tên>`, `chore/<tên>`.
- Commit message theo Conventional Commits: `feat(scope): ...`, `fix(scope): ...`, `chore(scope): ...`. Agent chỉ đề xuất, người dùng tự commit.

## Database

- Chỉ chạy migration trên database local của máy đang code. Không đụng vào database trên Neon (Production) khi người dùng chưa yêu cầu.
- Không chạy lệnh xóa dữ liệu (`dotnet ef database drop`, `DROP`, `TRUNCATE`) nếu người dùng chưa xác nhận đúng database đó.
- Không sửa migration đã merge vào `main`. Cần thay đổi thì tạo migration mới (trừ giai đoạn 4, khi người dùng đã chốt tạo lại migration).

## Bí mật

- Không đọc, in hay ghi giá trị trong `.env`, `appsettings.*.json` local hay user-secrets.
- Không đưa connection string, key, token hay mật khẩu vào code, log, test hoặc câu trả lời.
- Cần thêm cấu hình mới: thêm key vào `.env.example` với giá trị giả, kèm một dòng mô tả.

## Kiểm tra trước khi báo xong

- Backend: `dotnet build backend/App.sln` và `dotnet test backend/App.sln` (chỉ sửa một phần thì dùng `--filter`). Đổi entity thì tạo migration và áp lên database local.
- Frontend (trong `frontend/`): `npm run lint`, `npm test`, `npm run build`.
- Báo đúng lệnh đã chạy và kết quả (vd: "dotnet test: 118 passed, 0 failed"). **Chưa chạy thì không được nói là đã test.**
- **Thử trên chế độ Mock của frontend không tính là đã thử thật.** Chỉ tính khi chạy với backend thật và database thật.

## Ngôn ngữ và cách trả lời

- Code, tên biến, tên file, commit message, comment trong code: **tiếng Anh**. Ngoại lệ duy nhất: khối "LỊCH SỬ THAY ĐỔI" viết tiếng Việt.
- Chữ trên giao diện và thông báo lỗi trả cho người dùng: **tiếng Việt**.
- Tài liệu trong repo: tiếng Việt.
- Trả lời bằng ngôn ngữ người hỏi dùng. Ngắn gọn: diff hoặc code, lệnh đã chạy, kết quả, việc còn lại.
