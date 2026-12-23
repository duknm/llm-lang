// LỊCH SỬ THAY ĐỔI
// 2026-12-24: tạo file, áp nền sáng đã chọn trước lần vẽ đầu tiên

// Loaded by index.html before anything is painted, so the wrong theme never flashes. Not inline: a
// Content-Security-Policy would block that. The page is dark by default; ThemeContext saves the choice.
try {
  // Older versions stored "light" here for everyone, chosen or not.
  localStorage.removeItem('llm_theme');
  if (localStorage.getItem('llm_theme_choice') === 'light') {
    document.documentElement.classList.remove('dark');
    document.querySelector('meta[name="color-scheme"]').content = 'light';
    // `page` in tailwind.config.js.
    document.querySelector('meta[name="theme-color"]').content = '#FBF6EC';
  }
} catch {
  // The browser blocks localStorage: stay dark.
}
