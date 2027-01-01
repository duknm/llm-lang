// LỊCH SỬ THAY ĐỔI
// 2027-01-01: .paper: màu của tờ in, đen trên trắng ở cả hai nền
// 2026-12-28: thêm màn hình short (thấp: bàn phím ảo đang mở, điện thoại nằm ngang)
// 2026-12-28: thêm chuyển động của cửa sổ trượt từ dưới lên
// 2026-12-24: bảng màu theo vai trò (chủ đề mèo mun) thay hẳn màu mặc định của Tailwind, mỗi màu có giá trị cho nền sáng và nền tối; chuyển động của mèo

/**
 * The only place where colors are defined: role -> [light, dark]. Pages use the role (`bg-surface`, `text-ink-muted`),
 * without a `dark:` twin. Changing a value? Text needs a contrast of 4.5:1 on page, surface and raised, in both themes.
 * `page` is repeated in index.html (dark) and public/theme.js (light), which run before any CSS.
 */
const palette = {
  page: ['#FBF6EC', '#14110F'],
  surface: ['#FFFDF8', '#1E1A17'],
  raised: ['#F1E9DA', '#2B2622'],

  line: ['#E3D8C6', '#3A332D'],
  // Edges that must be seen, such as those of inputs: 3:1.
  'line-strong': ['#8C8071', '#8A7E70'],

  ink: ['#211C17', '#F6F0E6'],
  'ink-soft': ['#4F463C', '#D6CCBE'],
  'ink-muted': ['#6A5F53', '#ABA091'],

  // Amber, the eyes of the cat: what can be clicked, what is selected, and progress. Never a warning.
  accent: ['#F2B134', '#F2B134'],
  'accent-hover': ['#E09E1C', '#FFC65C'],
  'on-accent': ['#1A1511', '#1A1511'],
  'accent-text': ['#875200', '#F7BE4B'],
  'accent-soft': ['#FBEBC3', '#382A10'],

  // Status. -fill goes under white text.
  success: ['#04704F', '#5FD3A2'],
  'success-soft': ['#E0F3E6', '#10291F'],
  'success-line': ['#A5D6BC', '#1F5A43'],
  'success-fill': ['#04704F', '#04704F'],
  danger: ['#B4193A', '#FF9BA6'],
  'danger-soft': ['#FCE6E6', '#3A161B'],
  'danger-line': ['#EFB4B9', '#7A2B38'],
  'danger-fill': ['#C21F41', '#C21F41'],
  // Close to amber, so it always comes with an icon.
  warning: ['#A63C0B', '#FF9A66'],
  'warning-soft': ['#FCE5D8', '#3B1D10'],
  'warning-line': ['#EDB799', '#7D3D1F'],
  'warning-fill': ['#B0410E', '#B0410E'],
  info: ['#1F5FA8', '#8FC1F5'],
  'info-soft': ['#E2EDF8', '#14263A'],
  'info-fill': ['#1F5FA8', '#1F5FA8'],

  // The cat stays black in both themes; its rim keeps it visible on the dark one.
  cat: ['#211C17', '#0B0908'],
  'cat-rim': ['#211C17', '#A3978A'],
};

/** Channels instead of a finished color, so that opacity works: `bg-page/90`. */
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');
const variables = (theme) =>
  Object.fromEntries(Object.entries(palette).map(([role, values]) => [`--color-${role}`, channels(values[theme])]));

/** What is printed: black on white in both themes. */
const paperVariables = {
  ...variables(0),
  ...Object.fromEntries(['ink', 'ink-soft', 'ink-muted', 'line', 'line-strong'].map((role) => [`--color-${role}`, '0 0 0'])),
  ...Object.fromEntries(['page', 'surface', 'raised'].map((role) => [`--color-${role}`, '255 255 255'])),
};

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    // Replaces the colors of Tailwind, so a class such as `bg-red-500` does nothing.
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      inherit: 'inherit',
      white: '#FFFFFF',
      black: '#000000',
      ...Object.fromEntries(
        Object.keys(palette).map((role) => [role, `rgb(var(--color-${role}) / <alpha-value>)`])
      ),
    },
    extend: {
      // By height, so `max-*` variants do not exist any more. Nothing uses them.
      screens: { short: { raw: '(max-height: 500px)' } },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
      },
      // Only used with `motion-safe:`.
      keyframes: {
        blink: { '0%, 94%, 100%': { transform: 'scaleY(1)' }, '97%': { transform: 'scaleY(0.1)' } },
        breathe: { '0%, 100%': { transform: 'scaleY(1)' }, '50%': { transform: 'scaleY(1.03)' } },
        sheet: { from: { transform: 'translateY(100%)' } },
      },
      animation: {
        blink: 'blink 5s ease-in-out infinite',
        breathe: 'breathe 4s ease-in-out infinite',
        sheet: 'sheet 0.2s ease-out',
      },
    },
  },
  plugins: [({ addBase }) => addBase({ ':root': variables(0), '.dark': variables(1), '.paper': paperVariables })],
};
