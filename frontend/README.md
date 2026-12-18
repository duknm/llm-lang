# CodeForge Frontend (Phần của Moi — FE Lead)

Frontend cho ứng dụng **Học lập trình trực tuyến & Chấm code tự động**, theo phạm vi của Moi trong kế hoạch 7 ngày. Chế độ Mock cho phép chạy demo giao diện và mô phỏng kết quả chấm trên trình duyệt.

## 1. Chạy trên máy phát triển

```powershell
cd frontend
npm ci
npm run dev
```

Mở trình duyệt tại `http://localhost:5173`.
*(Trình soạn thảo Monaco Editor đã được đóng gói chạy local 100% offline, không phụ thuộc mạng hay CDN khi đi demo đồ án).*

## 2. Chạy bộ kiểm thử tự động (Vitest + Playwright E2E)

```powershell
# Kiểm thử unit và tích hợp giao diện
npm test

# Kiểm thử kịch bản demo trên Chrome
npm run test:e2e

# Đóng gói bản Production (TypeScript + Vite)
npm run build
```

## 3. Hai chế độ API (Mock API & Live ASP.NET Core API)

- **Mặc định (`Mock API`)**: Chạy độc lập ngay trên trình duyệt mà chưa cần Backend của Đức, có sẵn:
  - 3 tài khoản mẫu đăng nhập 1-click ở `/login`:
    - **Learner**: `learner@bkcode.vn` / `Learner@123`
    - **Author**: `author@bkcode.vn` / `Author@123`
    - **Admin**: `admin@bkcode.vn` / `Admin@123`
  - 2 khóa học đã xuất bản + 1 khóa học Nháp, 7 bài tập đủ độ khó, bộ test mẫu & ẩn, mô phỏng bất đồng bộ `Pending -> Judging -> Done` cho polling mỗi 1 giây và parser `.zip` (`1.in`/`1.out`).

### Ghép với Backend .NET của Đức

Tạo `frontend/.env` từ `.env.example` và đặt cấu hình sau để kiểm tra các luồng bắt buộc qua Vite.

```dotenv
VITE_USE_MOCK=false
VITE_ENABLE_P2=false
VITE_API_BASE_URL=
VITE_PROXY_TARGET=http://localhost:5000
```

Thay `VITE_PROXY_TARGET` bằng địa chỉ Backend đang chạy rồi khởi động lại Vite. Chọn **Live API** trên thanh điều hướng nếu trình duyệt đã lưu chế độ Mock. Đăng nhập lại bằng tài khoản do Backend cấp.

- Kiểm tra F1–F9 theo thứ tự đăng nhập, mở khóa học và bài học, Run, Submit, nhận kết quả chấm qua polling, xem lịch sử và bảng xếp hạng.
- Kiểm tra F10/F17 bằng tài khoản Author và Admin. Form sửa chương gửi `PUT /api/manage/chapters/{id}` với `courseId`, `title` và `orderIndex`.
- Đối chiếu đường dẫn, kiểu dữ liệu và phản hồi lỗi trong `src/api/client.ts` và `src/types/api.ts` với Swagger của bản Backend đang dùng.
