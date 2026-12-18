# Frontend của LLM

React + Vite + TypeScript + Tailwind CSS + TanStack Query. Giới thiệu dự án và cách chạy cả hệ thống: xem [README gốc](../README.md).

## Lệnh

```powershell
npm ci
npm run dev     # http://localhost:5173, proxy /api sang VITE_PROXY_TARGET
npm run lint    # kiểm tra kiểu TypeScript
npm test        # Vitest
npm run build   # build production vào dist/
```

## Cấu hình

Tạo `.env` từ `.env.example`. Chạy với backend local thì giữ `VITE_USE_MOCK=false` và `VITE_PROXY_TARGET=http://localhost:5000`. Không đưa bí mật nào vào biến `VITE_*`: mọi biến này đều lộ ra trình duyệt.

## Hợp đồng API

`src/types/api.ts` (kiểu dữ liệu) và `src/api/client.ts` (đường dẫn, method). Backend đổi API thì sửa hai file này trong cùng thay đổi.
