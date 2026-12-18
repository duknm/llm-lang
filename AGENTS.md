# Hướng dẫn cho AI agent

File này áp dụng cho mọi agent làm việc trong repo: Claude Code, Antigravity, Gemini, Codex...
`CLAUDE.md` chỉ trỏ về file này, để mọi công cụ dùng chung một bộ quy tắc.

## Đọc trước khi sửa code

1. `docs/CONVENTIONS.md`: cấu trúc thư mục, cách đặt tên, API, xử lý lỗi, phân quyền, chấm bài. **Bắt buộc.**
2. `CONTEXT.md`: thuật ngữ của dự án và các bẫy đã biết. Đọc trước khi đụng tới chấm bài, phân quyền hoặc dữ liệu.
3. Mô tả task: mã tính năng (F1, F2...) và tiêu chí xong trong kế hoạch dự án.

## Nguyên tắc code

- **Bớt trước khi thêm.** Trước khi tạo file, class hay package mới, hỏi theo thứ tự: có cần thật không → service hoặc component hiện có nhận thêm được không → thư viện chuẩn hoặc tính năng sẵn của .NET / React / SQL có làm được không → chỉ khi cả ba đều không thì mới viết mới, với diff ngắn nhất.
- **Không tạo interface chỉ có một implementation**, trừ các boundary đã liệt kê trong `docs/CONVENTIONS.md` (`IAppDbContext`, `IJudgeClient`, `ICurrentUser`).
- **Không thêm package NuGet / npm** khi người dùng chưa đồng ý.
- **Sửa ở gốc lỗi**, không vá ở từng nơi gọi.
- **Dọn code chết ngay trong cùng thay đổi**: method không còn ai gọi, import thừa, file cũ đã được thay thế.
- **Đúng phạm vi.** Chỉ sửa những gì task cần. Thấy vấn đề ngoài phạm vi thì ghi lại và báo, không tự sửa.

## Phạm vi theo thư mục

- `backend/` do Đức phụ trách, `frontend/` do Moi phụ trách, `frontend/e2e/` và `docs/test-plan.md` do Miz phụ trách. Agent mở trong một thư mục không sửa thư mục kia, trừ khi người dùng yêu cầu.
- Đổi API (route, DTO, status code) thì phải nhắc trong báo cáo: "Cần regenerate client TypeScript ở frontend".

## Git

- **Không commit, push, merge hay rebase** trừ khi người dùng yêu cầu rõ ràng. Người dùng tự đọc diff rồi mới commit.
- Không dùng `git reset --hard`, `git clean`, `git checkout -- .` hay force push.
- Giữ nguyên mọi thay đổi chưa commit có sẵn trước khi agent bắt đầu.

## Database

- Chỉ chạy migration trên database local của máy đang code. Không đụng vào database trên máy demo khi người dùng chưa yêu cầu.
- Không chạy lệnh xóa dữ liệu (`dotnet ef database drop`, `DROP`, `TRUNCATE`) nếu người dùng chưa xác nhận đúng database đó.
- Không sửa migration đã merge vào `main`. Cần thay đổi thì tạo migration mới.

## Bí mật

- Không đọc, in hay ghi giá trị trong `.env`, `appsettings.*.json` local hay user-secrets.
- Không đưa connection string, key, token hay mật khẩu vào code, log, test hoặc câu trả lời.
- Cần thêm cấu hình mới: thêm key vào `.env.example` với giá trị giả, kèm một dòng mô tả.

## Kiểm tra trước khi báo xong

- Backend: `dotnet build` và `dotnet test` (chỉ sửa một phần thì dùng `--filter`). Đổi entity thì tạo migration và áp lên database local.
- Frontend: `npm run lint` và `npm run build`.
- Báo đúng lệnh đã chạy và kết quả (vd: "dotnet test: 42 passed, 0 failed"). **Chưa chạy thì không được nói là đã test.**

## Ngôn ngữ và cách trả lời

- Code, tên biến, tên file, commit message, comment trong code: **tiếng Anh**.
- Chữ trên giao diện và thông báo lỗi trả cho người dùng: **tiếng Việt**.
- Trả lời bằng ngôn ngữ người hỏi dùng. Ngắn gọn: diff hoặc code, lệnh đã chạy, kết quả, việc còn lại.
