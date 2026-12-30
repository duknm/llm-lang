// LỊCH SỬ THAY ĐỔI
// 2026-12-30: chuyển /images sang Function chạy bằng wrangler ở máy
// 2026-12-18: gỡ chunk monaco-vendor và giới hạn cảnh báo chunk 900 kB

import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('react-markdown') || id.includes('remark-gfm') || id.includes('micromark')) {
            return 'markdown-vendor';
          }
          if (
            id.includes('node_modules/react') ||
            id.includes('react-router') ||
            id.includes('@tanstack/react-query')
          ) {
            return 'react-vendor';
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: loadEnv(mode, process.cwd()).VITE_PROXY_TARGET || 'http://localhost:5000',
        changeOrigin: true,
      },
      // The Function in functions/, run with wrangler: see README.
      '/images': 'http://127.0.0.1:8788',
    },
  },
}));
