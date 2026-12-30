// LỊCH SỬ THAY ĐỔI
// 2026-12-30: chạy được cả khi không có trình duyệt (test của Function)
// 2026-12-29: thêm navigator.locks giả
// 2026-12-29: findBy và waitFor chờ tới 5 giây: máy CI chậm hơn máy của người viết
// 2026-12-29: thêm File.arrayBuffer (chuyển từ words.test.tsx)
// 2026-12-28: thêm scrollIntoView giả
// 2026-12-28: thêm window.scrollTo giả
// 2026-12-23: thêm ResizeObserver giả

import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

// Only a test that is about to fail waits this long. One second, the default, is too short on a busy machine.
configure({ asyncUtilTimeout: 5000 });

class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length() {
    return this.store.size;
  }
  clear() {
    this.store.clear();
  }
  getItem(key: string) {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  key(index: number) {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.store.delete(key);
  }
  setItem(key: string, value: string) {
    this.store.set(key, String(value));
  }
}

// Every browser has this, but jsdom does not. Nothing has a size there anyway.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Every browser has this, but jsdom does not.
File.prototype.arrayBuffer ??= function (this: File) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(this);
  });
};

// Every browser has this, but jsdom does not. Here everyone waits for everyone before them, whatever the name and mode.
if (!navigator.locks) {
  let last: Promise<unknown> = Promise.resolve();
  Object.defineProperty(navigator, 'locks', {
    value: {
      request: (_name: string, ...rest: unknown[]) => {
        const result = last.then(rest.at(-1) as () => unknown);
        last = result.catch(() => undefined);
        return result;
      },
    },
    configurable: true,
  });
}

// The tests of functions/ run in Node, without a page.
if (typeof window !== 'undefined') {
  // jsdom only prints an error. The router calls it on every page.
  window.scrollTo = () => {};

  // jsdom does not have it at all.
  Element.prototype.scrollIntoView ??= () => {};
}

const memStorage = new MemoryStorage();
Object.defineProperty(globalThis, 'localStorage', {
  value: memStorage,
  writable: true,
  configurable: true,
});
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'localStorage', {
    value: memStorage,
    writable: true,
    configurable: true,
  });
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});
