// LỊCH SỬ THAY ĐỔI
// 2026-12-24: mặc định nền tối; chỉ lưu khi người dùng bấm đổi (khóa llm_theme_choice); localStorage lỗi thì vẫn chạy
// 2026-12-18: đổi khóa localStorage thành llm_theme

import React, { createContext, useContext, useEffect, useState } from 'react';

type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  toggleTheme: () => {},
});

/** Read by public/theme.js, before the first paint. */
const STORAGE_KEY = 'llm_theme_choice';

function setMeta(name: string, content: string) {
  document.querySelector(`meta[name="${name}"]`)?.setAttribute('content', content);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // index.html and public/theme.js have already put the right theme on the page.
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'light'
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    setMeta('color-scheme', theme);
    setMeta('theme-color', getComputedStyle(document.body).backgroundColor);
  }, [theme]);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Blocked or full: the choice lasts until the page is reloaded.
    }
  };

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
