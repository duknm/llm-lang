// LỊCH SỬ THAY ĐỔI
// 2026-12-28: theo tên nút mới của trang bài học và khóa học; Learner không có link tới /manage thay vì không có chữ
// 2026-12-23: bài học có language, words
// 2026-12-23: thêm languageCode, track, quiz vào dữ liệu mẫu
// 2026-12-23: thêm ca trang đăng nhập hiện thông báo 429
// 2026-12-18: viết lại bằng fetch giả (bỏ Mock): trang chủ, chặn Learner ở /manage, hoàn thành bài học, ghi danh khóa học; gỡ ca bài tập / chạy thử / nộp bài

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { setStoredToken } from '@/api/client';
import { fakeApi } from '@/test/fakeApi';
import type { CourseDetail, CourseSummary, LessonDetail, User } from '@/types/api';

const learner: User = {
  id: 'u-learner',
  email: 'learner@example.test',
  displayName: 'Moi',
  role: 'Learner',
  createdAt: '2026-01-01T00:00:00Z',
};

function course(overrides: Partial<CourseSummary> = {}): CourseSummary {
  return {
    id: 'c-1',
    ownerId: 'u-author',
    ownerName: 'Miz',
    slug: 'tieng-trung-hsk1',
    title: 'Tiếng Trung HSK 1',
    description: 'Phát âm và 150 từ đầu tiên',
    level: 'Beginner',
    languageCode: 'zh',
    languageName: 'Tiếng Trung',
    track: 'HSK',
    status: 'Published',
    orderIndex: 1,
    chapterCount: 1,
    lessonCount: 2,
    completedLessons: 0,
    progressPercent: 0,
    isEnrolled: true,
    sequentialLock: true,
    ...overrides,
  };
}

function courseDetail(overrides: Partial<CourseSummary> = {}): CourseDetail {
  const summary = course(overrides);
  return {
    ...summary,
    chapters: [
      {
        id: `${summary.id}-ch-1`,
        courseId: summary.id,
        title: 'Chương 1: Phát âm',
        orderIndex: 1,
        lessons: [
          {
            id: `${summary.id}-l-1`,
            chapterId: `${summary.id}-ch-1`,
            title: 'Bài 1: Thanh điệu',
            orderIndex: 1,
            isCompleted: false,
            isLocked: false,
          },
          {
            id: `${summary.id}-l-2`,
            chapterId: `${summary.id}-ch-1`,
            title: 'Bài 2: Vận mẫu',
            orderIndex: 2,
            isCompleted: false,
            isLocked: true,
          },
        ],
      },
    ],
  };
}

function lessonDetail(id: string, title: string, overrides: Partial<LessonDetail> = {}): LessonDetail {
  return {
    id,
    chapterId: 'c-lesson-ch-1',
    courseId: 'c-lesson',
    courseSlug: 'khoa-hoc-bai',
    courseTitle: 'Khóa học bài',
    chapterTitle: 'Chương 1: Phát âm',
    title,
    contentMarkdown: `Nội dung ${title}`,
    orderIndex: 1,
    quiz: null,
    language: null,
    words: [],
    isCompleted: false,
    ...overrides,
  };
}

describe('UI flows with a fake API', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Home page, lists courses from the API and toggles dark mode', async () => {
    const user = userEvent.setup();
    fakeApi({ 'GET /api/courses': [course()] });
    render(<App />);

    expect(await screen.findByText('Tiếng Trung HSK 1')).toBeInTheDocument();
    expect(screen.queryByText('Bài tập')).not.toBeInTheDocument();
    expect(screen.queryByText(/Mock API|Live API/)).not.toBeInTheDocument();

    await user.click(screen.getByTitle(/Chuyển sang giao diện tối/i));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('renders Markdown math in text, tables and display blocks while preserving code', () => {
    const content = [
      'Cho $a$ và $b$ với $-10^{15} \\le a, b \\le 10^{15}$.',
      '',
      '| Kiểu | Khoảng giá trị |',
      '| --- | --- |',
      '| long long | $\\pm 9.22 \\times 10^{18}$ |',
      '',
      '$$',
      '\\frac{a+b}{2}',
      '$$',
      '',
      'Giá: \\$5. Mã: `$raw$`.',
      '',
      '```text',
      '$raw$',
      '```',
    ].join('\n');
    const { container } = render(<MarkdownRenderer content={content} />);

    const paragraph = container.querySelector('p');
    expect(paragraph?.querySelectorAll('math')).toHaveLength(3);
    expect(paragraph).toHaveTextContent('≤');
    const cell = screen.getByRole('table').querySelector('td:last-child');
    expect(cell?.querySelector('math')).toHaveTextContent('±');
    expect(cell?.querySelector('math')).toHaveTextContent('×');
    expect(container.querySelectorAll('.katex-display math mfrac')).toHaveLength(1);
    expect(screen.getByText(/Giá: \$5/)).toBeInTheDocument();
    expect(container.querySelector('p > code')).toHaveTextContent('$raw$');
    expect(container.querySelector('pre > code')).toHaveTextContent('$raw$');
    expect(screen.getByTitle('Sao chép đoạn code')).toBeInTheDocument();
  });

  it('blocks a Learner from /manage with a 403 screen and hides manage links', async () => {
    setStoredToken('jwt-learner');
    const calls = fakeApi({ 'GET /api/auth/me': learner });
    window.history.pushState({}, '', '/manage');
    render(<App />);

    expect(await screen.findByText(/Không có quyền truy cập \(403\)/i)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Khóa học' }).length).toBeGreaterThan(0);
    expect(document.querySelector('a[href^="/manage"], a[href^="/admin"]')).toBeNull();
    expect(calls.some((c) => c.path.startsWith('/api/manage'))).toBe(false);
  });

  it('marks a lesson complete with POST /api/lessons/{id}/complete and moves to the next lesson', async () => {
    const user = userEvent.setup();
    setStoredToken('jwt-learner');
    const calls = fakeApi({
      'GET /api/auth/me': learner,
      'GET /api/courses/khoa-hoc-bai': courseDetail({ id: 'c-lesson', slug: 'khoa-hoc-bai' }),
      'GET /api/lessons/c-lesson-l-1': lessonDetail('c-lesson-l-1', 'Bài 1: Thanh điệu', {
        nextLessonId: 'c-lesson-l-2',
        nextLessonTitle: 'Bài 2: Vận mẫu',
      }),
      'POST /api/lessons/c-lesson-l-1/complete': { completed: true },
      'GET /api/lessons/c-lesson-l-2': lessonDetail('c-lesson-l-2', 'Bài 2: Vận mẫu', {
        orderIndex: 2,
        prevLessonId: 'c-lesson-l-1',
      }),
    });
    window.history.pushState({}, '', '/lessons/c-lesson-l-1');
    render(<App />);

    await screen.findByRole('heading', { level: 1, name: 'Bài 1: Thanh điệu' });
    await user.click(screen.getByRole('button', { name: /^Đã học, bài sau/ }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Bài 2: Vận mẫu' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/lessons/c-lesson-l-2');
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.path)).toEqual([
      '/api/lessons/c-lesson-l-1/complete',
    ]);
  });

  it('shows the Vietnamese rate limit message on the login page when the API answers 429', async () => {
    const user = userEvent.setup();
    const detail = 'Bạn đã thử quá nhiều lần. Vui lòng đợi một lúc rồi thử lại.';
    fakeApi({
      'POST /api/auth/login': () =>
        new Response(JSON.stringify({ title: 'Quá nhiều yêu cầu', status: 429, detail }), {
          status: 429,
          headers: { 'Content-Type': 'application/problem+json' },
        }),
    });
    window.history.pushState({}, '', '/login');
    render(<App />);

    await user.type(await screen.findByPlaceholderText('ban@example.com'), 'learner@example.com');
    await user.type(screen.getByPlaceholderText('••••••••'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(await screen.findByText(detail)).toBeInTheDocument();
    expect(window.location.pathname).toBe('/login');
  });

  it('requires enrolling in a course before showing Start Learning or opening lessons', async () => {
    const user = userEvent.setup();
    setStoredToken('jwt-learner');
    let enrolled = false;
    const calls = fakeApi({
      'GET /api/auth/me': learner,
      'GET /api/courses/khoa-ghi-danh': () =>
        courseDetail({ id: 'c-enroll', slug: 'khoa-ghi-danh', isEnrolled: enrolled }),
      'POST /api/courses/khoa-ghi-danh/enroll': () => {
        enrolled = true;
        return { enrolled: true };
      },
    });
    window.history.pushState({}, '', '/courses/khoa-ghi-danh');
    const { container } = render(<App />);

    const enrollBtn = await screen.findByRole('button', { name: /Đăng ký khóa học/i });
    expect(screen.queryByRole('link', { name: /Bắt đầu học/i })).not.toBeInTheDocument();
    expect(screen.getAllByText('Cần đăng ký')).toHaveLength(2);
    expect(container.querySelector('a[href^="/lessons/"]')).toBeNull();

    await user.click(enrollBtn);

    expect(await screen.findByRole('link', { name: 'Bắt đầu học: Bài 1: Thanh điệu' })).toBeInTheDocument();
    expect(screen.queryByText('Cần đăng ký')).not.toBeInTheDocument();
    await waitFor(() => expect(container.querySelector('a[href^="/lessons/"]')).not.toBeNull());
    expect(calls.some((c) => c.method === 'POST' && c.path === '/api/courses/khoa-ghi-danh/enroll')).toBe(true);
  });
});
