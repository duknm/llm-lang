/// <reference types="vite/client" />

// LỊCH SỬ THAY ĐỔI
// 2026-12-18: gỡ VITE_USE_MOCK và VITE_ENABLE_P2

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_PROXY_TARGET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
