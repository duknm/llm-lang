import { describe, expect, it, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { RunOutputDiff } from '@/components/RunOutputDiff';
import { apiClient, setApiMode, setStoredToken } from '@/api/client';
import { ApiError, resetMockDb } from '@/api/mockEngine';

describe('CodeForge Full UI & Routing Integration Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    setApiMode('mock');
    resetMockDb();
    window.history.pushState({}, '', '/');
  });

  it('renders Home page, toggles Dark/Light mode, and lists published courses', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(/Học lập trình từ gốc/i)).toBeInTheDocument();
    expect(await screen.findByText(/C\+\+ Cơ bản & Lập trình thi đấu nhập môn/i)).toBeInTheDocument();
    // Draft course must not appear on Home
    expect(screen.queryByText(/Cấu trúc dữ liệu & Giải thuật nâng cao/i)).not.toBeInTheDocument();

    // Toggle Dark mode
    const themeBtn = screen.getByTitle(/Chuyển sang giao diện tối/i);
    await user.click(themeBtn);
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

  it('completes Learner UI flow: Quick Login -> Problem SUM2 -> Run Code -> View Submissions Lock', async () => {
    const user = userEvent.setup();
    window.history.pushState({}, '', '/login');
    render(<App />);

    // Quick login as Moi (Learner)
    const moiBtn = await screen.findByText(/Moi \(Người học\)/i);
    await user.click(moiBtn);

    // Redirected to /courses; Manage & Admin links must be hidden for Learner
    expect(await screen.findByRole('heading', { name: /Danh sách khóa học/i })).toBeInTheDocument();
    expect(screen.queryByText(/Quản lý nội dung/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Cấp quyền/i)).not.toBeInTheDocument();

    // Navigate to Problems -> open SUM2
    await user.click(screen.getAllByText('Bài tập')[0]);
    const sum2Link = await screen.findByText('SUM2');
    await user.click(sum2Link);

    expect(await screen.findByText(/Tổng hai số nguyên lớn/i)).toBeInTheDocument();

    // Run code with default sample input (3 5 -> 8)
    const runBtn = screen.getByRole('button', { name: /Chạy thử \(Run\)/i });
    await user.click(runBtn);
    expect(await screen.findByText(/Khớp hoàn toàn Ví dụ mẫu #1/i)).toBeInTheDocument();

    // Visit Submissions -> verify own submission has "Xem code" and others show "Đã khóa"
    await user.click(screen.getAllByText('Lịch sử nộp')[0]);
    expect(await screen.findByRole('heading', { name: /Lịch sử nộp bài/i })).toBeInTheDocument();
    const lockBadges = await screen.findAllByText(/Đã khóa/i);
    expect(lockBadges.length).toBeGreaterThan(0);

    const viewCodeBtns = screen.getAllByRole('button', { name: /Xem code/i });
    await user.click(viewCodeBtns[0]);
    expect(await screen.findByText(/Mã nguồn đã nộp/i)).toBeInTheDocument();
  });

  it('retries the result of an accepted submission without submitting again', async () => {
    const user = userEvent.setup();
    const auth = await apiClient.login('learner@bkcode.vn', 'Learner@123');
    setStoredToken(auth.accessToken);
    window.history.pushState({}, '', '/problems/SUM2');
    const submit = vi.spyOn(apiClient, 'createSubmission');
    const getResult = vi.spyOn(apiClient, 'getSubmissionById').mockRejectedValue(new Error('Mất kết nối'));

    try {
      render(<App />);
      await screen.findByTitle('Đăng xuất');
      const editor = await screen.findByTestId('code-editor');
      fireEvent.change(editor, {
        target: {
          value: '#include <iostream>\nint main(){ long long a, b; std::cin >> a >> b; std::cout << a + b; return 0; }',
        },
      });
      await user.click(await screen.findByRole('button', { name: /Nộp bài \(Submit\)/i }));
      const retry = await screen.findByRole(
        'button',
        { name: 'Kiểm tra lại kết quả' },
        { timeout: 4000 }
      );
      expect(screen.getByRole('alert')).toHaveTextContent('Mất kết nối');

      getResult.mockRestore();
      await user.click(retry);
      expect(await screen.findByText(/AC · Đúng hoàn toàn/i, {}, { timeout: 4000 })).toBeInTheDocument();
      expect(submit).toHaveBeenCalledTimes(1);
    } finally {
      getResult.mockRestore();
      submit.mockRestore();
    }
  }, 12_000);

  it('blocks Learner from accessing /manage route with 403 screen', async () => {
    const user = userEvent.setup();
    window.history.pushState({}, '', '/login');
    render(<App />);

    await user.click(await screen.findByText(/Moi \(Người học\)/i));
    await screen.findByRole('heading', { name: /Danh sách khóa học/i });

    // Force navigate to /manage by history + remount
    window.history.pushState({}, '', '/manage');
    render(<App />);
    expect(await screen.findByText(/Không có quyền truy cập \(403\)/i)).toBeInTheDocument();
  });

  it('preserves submission history filters after signing in', async () => {
    const user = userEvent.setup();
    window.history.pushState({}, '', '/submissions?problem=SUM2&onlyMine=true');
    render(<App />);

    await user.click(await screen.findByText(/Moi \(Người học\)/i));
    expect(await screen.findByRole('heading', { name: 'Lịch sử nộp bài' })).toBeInTheDocument();
    expect(window.location.search).toBe('?problem=SUM2&onlyMine=true');
  });

  it('completes Admin UI flow: Login -> Promote Learner to Author -> Verify Manage Studio', async () => {
    const user = userEvent.setup();
    window.history.pushState({}, '', '/login');
    render(<App />);

    await user.click(await screen.findByText(/Đức \(Quản trị\)/i));
    expect(await screen.findByRole('heading', { name: /Danh sách khóa học/i })).toBeInTheDocument();

    // Admin sees both Manage and Role links
    await user.click(screen.getAllByText('Cấp quyền')[0]);
    expect(
      await screen.findByRole('heading', { name: /Quản lý tài khoản & Cấp quyền Author/i })
    ).toBeInTheDocument();

    const promoteBtns = await screen.findAllByRole('button', { name: /Nâng lên Author/i });
    await user.click(promoteBtns[0]);

    await waitFor(() => {
      expect(screen.getByText(/Đã cập nhật vai trò/i)).toBeInTheDocument();
    });

    // Open Manage Content Studio
    await user.click(screen.getAllByText('Quản lý nội dung')[0]);
    expect(await screen.findByRole('heading', { name: /Khu quản lý nội dung/i })).toBeInTheDocument();
    // Admin sees draft course of Author 2 as well
    expect(await screen.findByText(/Cấu trúc dữ liệu & Giải thuật nâng cao/i)).toBeInTheDocument();

    // Switch to Analytics Dashboard tab
    await user.click(screen.getByRole('button', { name: /Thống kê/i }));
    expect(await screen.findByText(/Phân bố trạng thái chấm/i)).toBeInTheDocument();
    expect(await screen.findByText(/Tỉ trọng ngôn ngữ lập trình/i)).toBeInTheDocument();
  });

  it('recovers course editing and saves a lesson with a problem from the public catalog', async () => {
    const user = userEvent.setup();
    const courseTitle = 'C++ Cơ bản & Lập trình thi đấu nhập môn';
    const managedProblems = vi.spyOn(apiClient, 'getManageProblems')
      .mockRejectedValue(new ApiError(404, 'Not Found'));
    const loadCourse = vi.spyOn(apiClient, 'getManageCourseDetail')
      .mockRejectedValue(new ApiError(503, 'Tạm thời không tải được khóa học'));
    const getProblems = apiClient.getProblems;
    const publicProblems = vi.spyOn(apiClient, 'getProblems')
      .mockImplementation((params) => getProblems({ ...params, pageSize: 1 }));
    const saveLesson = vi.spyOn(apiClient, 'upsertLesson');

    try {
      window.history.pushState({}, '', '/login');
      render(<App />);
      await user.click(await screen.findByText(/Đức \(Quản trị\)/i));
      await user.click((await screen.findAllByText('Quản lý nội dung'))[0]);
      await user.click(await screen.findByRole('heading', { name: courseTitle }));

      const retry = await screen.findByRole('button', { name: 'Thử tải lại khóa học' }, { timeout: 4000 });
      expect(screen.getByRole('alert')).toHaveTextContent('Tạm thời không tải được khóa học');
      loadCourse.mockRestore();
      await user.click(retry);
      await user.click((await screen.findAllByRole('button', { name: 'Thêm bài học' }))[0]);

      const editor = within(await screen.findByRole('dialog', { name: 'Thêm bài học mới' }));
      const problem = await editor.findByRole('option', { name: /\[SUM2\]/ }, { timeout: 4000 });
      expect(publicProblems).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }));
      await user.type(editor.getByRole('textbox', { name: 'Tiêu đề bài học' }), 'Luyện tập tính tổng');
      await user.selectOptions(editor.getByRole('combobox', { name: 'Gắn bài tập thực hành' }), problem);
      await user.click(editor.getByRole('button', { name: 'Lưu bài học' }));

      expect(await screen.findByText('Đã lưu bài học.')).toBeInTheDocument();
      expect(saveLesson).toHaveBeenCalledWith(null, expect.objectContaining({ problemId: 'p-sum2' }));
    } finally {
      managedProblems.mockRestore();
      loadCourse.mockRestore();
      publicProblems.mockRestore();
      saveLesson.mockRestore();
    }
  }, 12_000);

  it('compares Run stdout against Sample Test ignoring trailing spaces and highlights line diffs', () => {
    const samples = [
      { id: 'tc1', problemId: 'p1', input: '3 5', expectedOutput: '8\nOK', isSample: true, orderIndex: 1 },
    ];

    const { rerender } = render(
      <RunOutputDiff
        customInput="3 5"
        sampleTestCases={samples}
        runResult={{ verdict: 'OK', stdout: '8   \nOK\n\n', stderr: '', timeMs: 12, memoryKb: 3400 }}
      />
    );
    expect(screen.getByText(/Khớp hoàn toàn Ví dụ mẫu #1/i)).toBeInTheDocument();

    rerender(
      <RunOutputDiff
        customInput="3 5"
        sampleTestCases={samples}
        runResult={{ verdict: 'OK', stdout: '8\nWRONG\n', stderr: '', timeMs: 12, memoryKb: 3400 }}
      />
    );
    expect(screen.getByText(/Lệch kết quả với Ví dụ mẫu #1 \(khác từ dòng 2\)/i)).toBeInTheDocument();
    expect(screen.getByText('Output của bạn')).toBeInTheDocument();
    expect(screen.getByText('Output mẫu #1')).toBeInTheDocument();
  });

  it('preserves meaningful spaces when matching a string exercise sample', () => {
    render(
      <RunOutputDiff
        customInput="lap C "
        sampleTestCases={[
          { id: 'tc1', problemId: 'p1', input: 'lap C', expectedOutput: '5', isSample: true, orderIndex: 1 },
        ]}
        runResult={{ verdict: 'OK', stdout: '6', stderr: '', timeMs: 5, memoryKb: 2048 }}
      />
    );
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.queryByText(/Lệch kết quả với Ví dụ mẫu/)).not.toBeInTheDocument();
  });

  it('shows a timeout even when the partial Run output matches the sample', () => {
    render(
      <RunOutputDiff
        customInput="3 5"
        sampleTestCases={[
          { id: 'tc1', problemId: 'p1', input: '3 5', expectedOutput: '8', isSample: true, orderIndex: 1 },
        ]}
        runResult={{ verdict: 'TLE', stdout: '8', stderr: '', timeMs: 1001, memoryKb: 3400 }}
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Chạy thử vượt giới hạn thời gian (TLE).');
    expect(screen.queryByText(/Khớp hoàn toàn Ví dụ mẫu/)).not.toBeInTheDocument();
  });

  it('shows AC requirement notice on LessonPage when completeLesson returns { completed: false }', async () => {
    const user = userEvent.setup();
    const { accessToken } = await apiClient.login('learner@bkcode.vn', 'Learner@123');
    setStoredToken(accessToken);

    const completeSpy = vi.spyOn(apiClient, 'completeLesson').mockResolvedValue({ completed: false });
    try {
      window.history.pushState({}, '', '/lessons/l-cpp-2');
      render(<App />);

      const advanceBtn = await screen.findByRole('button', { name: /Hoàn thành & Qua bài tiếp/i });
      await user.click(advanceBtn);

      expect(
        await screen.findByText(/Cần nộp bài tập đính kèm đạt AC trước khi mở khóa bài học tiếp theo/i)
      ).toBeInTheDocument();
      expect(window.location.pathname).toBe('/lessons/l-cpp-2');
    } finally {
      completeSpy.mockRestore();
    }
  });

  it('renders graceful 404 fallback UI on ProfilePage and LeaderboardPage', async () => {
    const { accessToken } = await apiClient.login('learner@bkcode.vn', 'Learner@123');
    setStoredToken(accessToken);

    const profileSpy = vi
      .spyOn(apiClient, 'getMyProfile')
      .mockRejectedValue(new ApiError(404, 'Not Found'));
    const boardSpy = vi
      .spyOn(apiClient, 'getLeaderboard')
      .mockRejectedValue(new ApiError(404, 'Not Found'));

    try {
      window.history.pushState({}, '', '/profile');
      const { unmount } = render(<App />);
      expect(
        await screen.findByText(/Thống kê hồ sơ chi tiết đang chờ Backend hoàn thiện/i)
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Moi (Learner)' })).toBeInTheDocument();
      unmount();

      window.history.pushState({}, '', '/leaderboard');
      render(<App />);
      expect(
        await screen.findByText(/Bảng xếp hạng đang được cập nhật ở phía Backend/i)
      ).toBeInTheDocument();
    } finally {
      profileSpy.mockRestore();
      boardSpy.mockRestore();
    }
  });

  it('redirects guests away from problem detail page to login', async () => {
    window.history.pushState({}, '', '/problems/HELLO');
    render(<App />);

    expect(await screen.findByRole('heading', { name: /Đăng nhập vào CodeForge/i })).toBeInTheDocument();
    expect(screen.queryByText(/Xin chào thế giới lập trình/i)).not.toBeInTheDocument();
  });

  it('requires enrolling in a course before showing Start Learning or opening lessons', async () => {
    const user = userEvent.setup();
    const { accessToken } = await apiClient.login('learner@bkcode.vn', 'Learner@123');
    setStoredToken(accessToken);

    window.history.pushState({}, '', '/courses/python-co-ban');
    render(<App />);

    const enrollBtn = await screen.findByRole('button', { name: /Đăng ký khóa học/i });
    expect(screen.queryByRole('button', { name: /Bắt đầu học ngay/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Cần đăng ký/i }).length).toBeGreaterThan(0);

    await user.click(enrollBtn);

    expect(await screen.findByRole('button', { name: /Bắt đầu học ngay/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cần đăng ký/i })).not.toBeInTheDocument();
  });

  it('loads clean starter templates without solution code when switching languages', async () => {
    const user = userEvent.setup();
    const { accessToken } = await apiClient.login('learner@bkcode.vn', 'Learner@123');
    setStoredToken(accessToken);

    window.history.pushState({}, '', '/problems/SUM2');
    const { unmount } = render(<App />);

    const editor = (await screen.findByTestId('code-editor')) as HTMLTextAreaElement;
    expect(editor.value).not.toContain('a + b');

    const langSelect = screen.getByRole('combobox');
    await user.selectOptions(langSelect, 'python');
    expect((screen.getByTestId('code-editor') as HTMLTextAreaElement).value).not.toContain('a + b');

    await user.selectOptions(langSelect, 'java');
    expect((screen.getByTestId('code-editor') as HTMLTextAreaElement).value).not.toContain('a + b');
    unmount();

    window.history.pushState({}, '', '/problems/HELLO');
    render(<App />);
    const helloEditor = (await screen.findByTestId('code-editor')) as HTMLTextAreaElement;
    expect(helloEditor.value).not.toContain('Hello, CodeForge!');
  });

  it('shows step-by-step instructions and toggles collapsible sample code on ProblemDetailPage', async () => {
    const user = userEvent.setup();
    const { accessToken } = await apiClient.login('learner@bkcode.vn', 'Learner@123');
    setStoredToken(accessToken);

    window.history.pushState({}, '', '/problems/SUM2');
    render(<App />);

    expect(await screen.findByRole('heading', { name: /Hướng dẫn chi tiết từng bước/i })).toBeInTheDocument();
    const toggleBtn = screen.getByRole('button', { name: /Xem code mẫu tham khảo & giải thích chi tiết/i });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('heading', { name: /Giải thích chi tiết từng dòng code/i })).not.toBeInTheDocument();

    await user.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByRole('heading', { name: /Giải thích chi tiết từng dòng code/i })).toBeInTheDocument();
  });

  it('hides code copy button and applies select-none when MarkdownRenderer disableCodeCopy is enabled', () => {
    const { container } = render(<MarkdownRenderer content={'```cpp\nint x = 1;\n```'} disableCodeCopy />);
    expect(screen.queryByTitle('Sao chép đoạn code')).not.toBeInTheDocument();
    expect(container.querySelector('pre')).toHaveClass('select-none');
  });

  it('blocks sample copy and editor paste on HSG course problems while allowing paste on normal courses', async () => {
    const user = userEvent.setup();
    const { accessToken } = await apiClient.login('learner@bkcode.vn', 'Learner@123');
    setStoredToken(accessToken);

    const hsgProblemSpy = vi.spyOn(apiClient, 'getProblemByCode').mockResolvedValue({
      id: 'hsg-eggs-id',
      ownerId: 'author-id',
      ownerName: 'Author',
      code: 'EGGS',
      title: 'Đóng hộp trứng',
      statementMarkdown: [
        '## Đề bài',
        'Tính tổng số trứng.',
        '',
        '## Code mẫu C++17 tham khảo',
        '```cpp',
        'long long n; cin >> n; cout << n * 12;',
        '```',
      ].join('\n'),
      difficulty: 'Easy',
      timeLimitMs: 1000,
      memoryLimitKb: 262144,
      tags: ['Số học cơ bản', 'HSG Tin học'],
      isPublic: true,
      isSolved: false,
      sampleTestCases: [
        { id: 'tc-1', problemId: 'hsg-eggs-id', input: '2', expectedOutput: '24', isSample: true, orderIndex: 1 },
      ],
      linkedLessonContext: {
        lessonId: 'hsg-lesson-1',
        lessonTitle: 'Bài 1: Nhập xuất & Số học',
        lessonPosition: 1,
        totalCourseLessons: 65,
        courseId: 'hsg-course-id',
        courseTitle: 'Luyện thi Học sinh giỏi Tin học & Thuật toán',
        courseSlug: 'luyen-thi-hsg-tin-hoc',
        isLessonCompleted: false,
        prevLessonId: null,
        prevLessonTitle: null,
        nextLessonId: null,
        nextLessonTitle: null,
      },
    });

    try {
      window.history.pushState({}, '', '/problems/EGGS');
      const { unmount } = render(<App />);

      const toggleBtn = await screen.findByRole('button', { name: /Xem code mẫu tham khảo & giải thích chi tiết/i });
      expect(screen.getByText(/đã khóa sao chép code mẫu/i)).toBeInTheDocument();
      await user.click(toggleBtn);

      expect(screen.queryByTitle('Sao chép đoạn code')).not.toBeInTheDocument();
      const samplePre = screen.getByText(/long long n; cin >> n;/).closest('pre');
      expect(samplePre).not.toBeNull();
      expect(samplePre).toHaveClass('select-none');

      const copyPrevented = !fireEvent.copy(samplePre!);
      expect(copyPrevented).toBe(true);
      expect(await screen.findByRole('alert')).toHaveTextContent(/không cho phép sao chép code mẫu/i);

      const hsgEditor = screen.getByTestId('code-editor');
      const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
      hsgEditor.dispatchEvent(pasteEvent);
      expect(pasteEvent.defaultPrevented).toBe(true);
      expect(await screen.findByRole('alert')).toHaveTextContent(/không cho phép dán \(Paste\)/i);
      unmount();
    } finally {
      hsgProblemSpy.mockRestore();
    }

    window.history.pushState({}, '', '/problems/SUM2');
    render(<App />);
    const sum2Editor = await screen.findByTestId('code-editor');
    const normalPasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    sum2Editor.dispatchEvent(normalPasteEvent);
    expect(normalPasteEvent.defaultPrevented).toBe(false);
    expect(screen.queryByText(/không cho phép dán \(Paste\)/i)).not.toBeInTheDocument();
  });
});
