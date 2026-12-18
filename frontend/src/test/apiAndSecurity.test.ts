import JSZip from 'jszip';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_UNAUTHORIZED_EVENT,
  apiClient,
  getStoredToken,
  setApiMode,
  setStoredToken,
} from '@/api/client';
import { ApiError, resetMockDb } from '@/api/mockEngine';
import { getYoutubeEmbedUrl, slugify } from '@/lib/utils';

describe('CodeForge API, Security RBAC & Judge Engine Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    setApiMode('mock');
    resetMockDb();
    vi.useRealTimers();
  });

  // ==================== UTILS ====================
  describe('Utility helpers', () => {
    it('slugifies Vietnamese titles with diacritics and Đ/đ properly', () => {
      expect(slugify('Đồ Án I: Cấu Trúc Dữ Liệu & Giải Thuật C++!')).toBe(
        'do-an-i-cau-truc-du-lieu-giai-thuat-c'
      );
    });

    it('converts watch and youtu.be URLs to YouTube embed URLs', () => {
      expect(getYoutubeEmbedUrl('https://www.youtube.com/watch?v=vLnPwxZdW4Y')).toBe(
        'https://www.youtube.com/embed/vLnPwxZdW4Y'
      );
      expect(getYoutubeEmbedUrl('https://youtu.be/abc123XYZ')).toBe(
        'https://www.youtube.com/embed/abc123XYZ'
      );
      expect(getYoutubeEmbedUrl('not-a-valid-url')).toBeNull();
    });
  });

  // ==================== F1: AUTH & RBAC ====================
  describe('F1: Authentication & Role-Based Access Control', () => {
    it('registers a new account with default Learner role and blocks duplicate email', async () => {
      const auth = await apiClient.register('sv_moi@hust.edu.vn', 'MatKhau123', 'Sinh Viên Mới');
      expect(auth.user.role).toBe('Learner');
      expect(auth.accessToken).toContain('mock-jwt-');

      await expect(
        apiClient.register('SV_MOI@hust.edu.vn', 'MatKhau123', 'Trùng Email')
      ).rejects.toMatchObject({ status: 409 });
    });

    it('rejects short password on register and wrong password on login', async () => {
      await expect(apiClient.register('a@b.com', '123', 'Ngắn')).rejects.toMatchObject({
        status: 400,
      });
      await expect(apiClient.login('learner@bkcode.vn', 'SaiMatKhau')).rejects.toMatchObject({
        status: 401,
      });
    });

    it('blocks Learner from accessing /api/manage/* and /api/admin/*', async () => {
      const { accessToken } = await apiClient.login('learner@bkcode.vn', 'Learner@123');
      setStoredToken(accessToken);

      await expect(apiClient.getManageCourses()).rejects.toMatchObject({ status: 403 });
      await expect(apiClient.getManageProblems()).rejects.toMatchObject({ status: 403 });
      await expect(apiClient.getAdminUsers()).rejects.toMatchObject({ status: 403 });
    });

    it('enforces OwnerId ownership: Author A cannot edit/delete Author B course or problem, while Admin can', async () => {
      // Miz (u-author) tries to edit c-dsa-draft owned by Hoàng Nam (u-author2)
      const miz = await apiClient.login('author@bkcode.vn', 'Author@123');
      setStoredToken(miz.accessToken);

      const mizCourses = await apiClient.getManageCourses();
      expect(mizCourses.every((c) => c.ownerId === miz.user.id)).toBe(true);

      await expect(
        apiClient.updateCourse('c-dsa-draft', {
          slug: 'hack-slug',
          title: 'Sửa trái phép',
          description: 'Không được phép',
          level: 'Advanced',
          orderIndex: 9,
        })
      ).rejects.toMatchObject({ status: 403 });

      await expect(apiClient.deleteProblem('p-twosum')).rejects.toMatchObject({ status: 403 });

      // Admin (u-admin) sees all and can toggle publish on Author B's draft course
      const admin = await apiClient.login('admin@bkcode.vn', 'Admin@123');
      setStoredToken(admin.accessToken);
      const allCourses = await apiClient.getManageCourses();
      expect(allCourses.length).toBeGreaterThanOrEqual(3);

      const published = await apiClient.togglePublishCourse('c-dsa-draft');
      expect(published.status).toBe('Published');
    });
  });

  // ==================== F2, F7, F12, F19: COURSES, PROGRESS & SEQUENTIAL LOCK ====================
  it('updates a chapter and preserves its lessons for an authorized editor (F10)', async () => {
    const author = await apiClient.login('author@bkcode.vn', 'Author@123');
    setStoredToken(author.accessToken);
    const input = { courseId: 'c-dsa-draft', title: 'Tìm kiếm và bảng băm', orderIndex: 2 };
    await expect(apiClient.updateChapter('ch-dsa-1', input)).rejects.toMatchObject({ status: 403 });

    const admin = await apiClient.login('admin@bkcode.vn', 'Admin@123');
    setStoredToken(admin.accessToken);
    const before = await apiClient.getManageCourseDetail(input.courseId);
    await apiClient.updateChapter('ch-dsa-1', input);
    const after = await apiClient.getManageCourseDetail(input.courseId);
    expect(after.chapters[0]).toMatchObject({
      id: 'ch-dsa-1',
      ...input,
      lessons: before.chapters[0].lessons,
    });
  });

  describe('F2, F7, F12, F19: Courses, Draft Visibility, Sequential Unlock & Enrollment', () => {
    it('hides Draft courses from anonymous users and Learners', async () => {
      const publicCourses = await apiClient.getCourses();
      expect(publicCourses.some((c) => c.slug === 'cau-truc-du-lieu-nang-cao')).toBe(false);

      const learner = await apiClient.login('learner@bkcode.vn', 'Learner@123');
      setStoredToken(learner.accessToken);
      await expect(
        apiClient.getCourseBySlug('cau-truc-du-lieu-nang-cao')
      ).rejects.toMatchObject({ status: 404 });
    });

    it('rejects completion for locked lessons and requires AC for lessons with a problem (F7, F12)', async () => {
      const learner = await apiClient.login('learner@bkcode.vn', 'Learner@123');
      setStoredToken(learner.accessToken);

      // Moi already completed Lesson 1 (l-cpp-1), so Lesson 2 (l-cpp-2) is open, Lesson 3 (l-cpp-3) is locked
      const before = await apiClient.getCourseBySlug('cpp-co-ban');
      expect(before.progressPercent).toBe(20); // 1 / 5 lessons
      const flatBefore = before.chapters.flatMap((c) => c.lessons);
      expect(flatBefore.find((l) => l.id === 'l-cpp-2')?.isLocked).toBe(false);
      expect(flatBefore.find((l) => l.id === 'l-cpp-3')?.isLocked).toBe(true);

      // Direct URL access to locked Lesson 3 must fail with 403
      await expect(apiClient.getLesson('l-cpp-3')).rejects.toMatchObject({ status: 403 });
      await expect(apiClient.completeLesson('l-cpp-3')).rejects.toMatchObject({ status: 403 });
      await expect(apiClient.completeLesson('l-cpp-2')).resolves.toEqual({ completed: false });
      const after = await apiClient.getCourseBySlug('cpp-co-ban');
      expect(after.progressPercent).toBe(20);
    });

    it('tracks course enrollment and exposes learner progress to course Author (F19)', async () => {
      const learner = await apiClient.login('learner@bkcode.vn', 'Learner@123');
      setStoredToken(learner.accessToken);
      await expect(apiClient.getLesson('l-py-1')).rejects.toMatchObject({ status: 403 });
      await expect(apiClient.completeLesson('l-py-1')).rejects.toMatchObject({ status: 403 });

      await apiClient.enrollCourse('python-co-ban');

      const pyCourse = await apiClient.getCourseBySlug('python-co-ban');
      expect(pyCourse.isEnrolled).toBe(true);
      await expect(apiClient.getLesson('l-py-1')).resolves.toMatchObject({ id: 'l-py-1' });

      const author = await apiClient.login('author@bkcode.vn', 'Author@123');
      setStoredToken(author.accessToken);
      const learners = await apiClient.getCourseLearners('c-py');
      expect(learners.some((l) => l.email === 'learner@bkcode.vn')).toBe(true);
    });
  });

  // ==================== F3–F6: PROBLEMS, RUN & ASYNC SUBMIT VERDICTS ====================
  describe('F3–F6: Problems, Hidden Test Protection, Run & Async Submit Verdicts', () => {
    it('exposes only Sample TestCases to Learners, keeping hidden tests secret', async () => {
      await expect(apiClient.getProblemByCode('SUM2')).rejects.toMatchObject({ status: 401 });

      const learner = await apiClient.login('learner@bkcode.vn', 'Learner@123');
      setStoredToken(learner.accessToken);

      const sum2 = await apiClient.getProblemByCode('SUM2');
      expect(sum2.sampleTestCases.length).toBe(2);
      expect(sum2.sampleTestCases.every((tc) => tc.isSample)).toBe(true);
    });

    it('evaluates Run with custom stdin and detects CE, TLE, RE accurately', async () => {
      const learner = await apiClient.login('learner@bkcode.vn', 'Learner@123');
      setStoredToken(learner.accessToken);

      const okRun = await apiClient.runCode({
        language: 'cpp',
        sourceCode: '#include <iostream>\nint main(){ long long a,b; std::cin>>a>>b; std::cout<<a+b; }',
        input: '120 80',
        problemCode: 'SUM2',
      });
      expect(okRun.verdict).toBe('OK');
      expect(okRun.stdout.trim()).toBe('200');

      const ceRun = await apiClient.runCode({
        language: 'cpp',
        sourceCode: 'void broken_no_main() {}',
        input: '',
        problemCode: 'SUM2',
      });
      expect(ceRun.verdict).toBe('CE');
      expect(ceRun.compileOutput).toContain('undefined reference to `main');

      const tleRun = await apiClient.runCode({
        language: 'python',
        sourceCode: 'while True:\n    pass',
        input: '',
      });
      expect(tleRun.verdict).toBe('TLE');
    });

    it('transitions Submission Pending -> Judging -> Done, detects 32-bit overflow WA, and syncs Lesson AC', async () => {
      const learner = await apiClient.login('learner@bkcode.vn', 'Learner@123');
      setStoredToken(learner.accessToken);

      // 1) Submit 32-bit int on SUM2 -> should fail hidden large test with WA
      const subWa = await apiClient.createSubmission({
        problemId: 'p-sum2',
        language: 'cpp',
        sourceCode: '#include <iostream>\nint main(){ int a,b; std::cin>>a>>b; std::cout<<a+b; }',
      });
      expect(subWa.status).toBe('Pending');

      await new Promise((r) => setTimeout(r, 2250));
      const waDetail = await apiClient.getSubmissionById(subWa.id);
      expect(waDetail.status).toBe('Done');
      expect(waDetail.verdict).toBe('WA');
      expect(waDetail.passedCount).toBe(3);
      expect(waDetail.totalCount).toBe(5);

      // 2) Submit 64-bit long long on SUM2 -> AC (5/5) AND auto-completes linked lesson l-cpp-2!
      const subAc = await apiClient.createSubmission({
        problemId: 'p-sum2',
        language: 'cpp',
        sourceCode: '#include <iostream>\nint main(){ long long a,b; std::cin>>a>>b; std::cout<<a+b; }',
      });
      await new Promise((r) => setTimeout(r, 2250));
      const acDetail = await apiClient.getSubmissionById(subAc.id);
      expect(acDetail.status).toBe('Done');
      expect(acDetail.verdict).toBe('AC');
      expect(acDetail.passedCount).toBe(5);

      const lesson2 = await apiClient.getLesson('l-cpp-2');
      expect(lesson2.isCompleted).toBe(true);
      await expect(apiClient.completeLesson('l-cpp-2')).resolves.toEqual({ completed: true });
      expect((await apiClient.getCourseBySlug('cpp-co-ban')).progressPercent).toBe(40);
      await expect(apiClient.getLesson('l-cpp-3')).resolves.toMatchObject({ id: 'l-cpp-3' });
    });
  });

  // ==================== F8, F9, F13: SUBMISSIONS PRIVACY, LEADERBOARD & PROFILE ====================
  describe('F8, F9, F13: Source Code Privacy, Leaderboard Tie-Break & User Profile', () => {
    it('prevents Learner A from viewing Learner B source code while allowing own, Author, and Admin', async () => {
      const moi = await apiClient.login('learner@bkcode.vn', 'Learner@123');
      setStoredToken(moi.accessToken);

      // Own submission works
      const own = await apiClient.getSubmissionById('sub-1001');
      expect(own.sourceCode).toContain('Hello, CodeForge!');

      // Other learner's submission (sub-1003 belongs to u-l2) throws 403
      await expect(apiClient.getSubmissionById('sub-1003')).rejects.toBeInstanceOf(ApiError);
      await expect(apiClient.getSubmissionById('sub-1003')).rejects.toMatchObject({ status: 403 });

      // Author of p-hello (Miz) CAN inspect sub-1003
      const miz = await apiClient.login('author@bkcode.vn', 'Author@123');
      setStoredToken(miz.accessToken);
      const authorView = await apiClient.getSubmissionById('sub-1003');
      expect(authorView.sourceCode).toContain('Hello, CodeForge!');
    });

    it('ranks Leaderboard by AC count DESC, then earliest lastAcAt ASC on tie (F9)', async () => {
      const board = await apiClient.getLeaderboard(1, 20);
      expect(board.items.length).toBeGreaterThanOrEqual(3);
      // Both Trần Quang Minh (last AC 12:00) and Nguyễn Phương Linh (last AC 13:45) have 3 AC problems
      expect(board.items[0].displayName).toBe('Trần Quang Minh');
      expect(board.items[0].solvedCount).toBe(3);
      expect(board.items[1].displayName).toBe('Nguyễn Phương Linh');
      expect(board.items[1].solvedCount).toBe(3);
      expect(board.items[0].rank).toBe(1);
      expect(board.items[1].rank).toBe(2);
    });

    it('computes accurate User Profile stats (F13)', async () => {
      const moi = await apiClient.login('learner@bkcode.vn', 'Learner@123');
      setStoredToken(moi.accessToken);
      const profile = await apiClient.getMyProfile();
      expect(profile.solvedCount).toBe(1);
      expect(profile.totalSubmissions).toBe(2);
      expect(profile.favoriteLanguage).toBe('cpp');
    });
  });

  // ==================== F10, F17, F18: MANAGE CONTENT, ZIP UPLOAD, VALIDATE & ROLES ====================
  describe('F10, F17, F18: Content Studio, .zip Test Import, Solution Validator & Role Promotion', () => {
    it('imports valid .zip test archive and rejects malformed .zip archive', async () => {
      const miz = await apiClient.login('author@bkcode.vn', 'Author@123');
      setStoredToken(miz.accessToken);

      const validZip = new JSZip();
      validZip.file('1.in', '10 20\n');
      validZip.file('1.out', '30\n');
      validZip.file('2.in', '-5 5\n');
      validZip.file('2.out', '0\n');
      const blob = await validZip.generateAsync({ type: 'blob' });
      const file = new File([blob], 'tests.zip', { type: 'application/zip' });

      const res = await apiClient.uploadTestsZip('p-sum2', file);
      expect(res.importedCount).toBe(2);

      const badZip = new JSZip();
      badZip.file('readme.txt', 'no tests here');
      const badBlob = await badZip.generateAsync({ type: 'blob' });
      const badFile = new File([badBlob], 'bad.zip', { type: 'application/zip' });

      await expect(apiClient.uploadTestsZip('p-sum2', badFile)).rejects.toMatchObject({
        status: 400,
      });
    });

    it('validates reference solution against all test cases (F18)', async () => {
      const miz = await apiClient.login('author@bkcode.vn', 'Author@123');
      setStoredToken(miz.accessToken);

      const valid = await apiClient.validateProblemSolution('p-sum2', {
        language: 'python',
        sourceCode: 'a, b = map(int, input().split())\nprint(a + b)',
      });
      expect(valid.isValid).toBe(true);
      expect(valid.verdict).toBe('AC');

      const invalid = await apiClient.validateProblemSolution('p-sum2', {
        language: 'python',
        sourceCode: '# @verdict:WA\nprint(0)',
      });
      expect(invalid.isValid).toBe(false);
      expect(invalid.verdict).toBe('WA');
    });

    it('allows Admin to promote Learner -> Author -> Learner and prevents self-demotion (F17)', async () => {
      const admin = await apiClient.login('admin@bkcode.vn', 'Admin@123');
      setStoredToken(admin.accessToken);

      const promoted = await apiClient.updateUserRole('u-learner', 'Author');
      expect(promoted.role).toBe('Author');

      // Promoted user can now create a course!
      const moi = await apiClient.login('learner@bkcode.vn', 'Learner@123');
      setStoredToken(moi.accessToken);
      const created = await apiClient.createCourse({
        title: 'Khóa mới của Moi',
        slug: 'khoa-moi-cua-moi',
        description: 'Kiểm thử luồng cấp quyền Author',
        level: 'Beginner',
        orderIndex: 10,
      });
      expect(created.status).toBe('Draft');

      // Admin cannot demote self
      setStoredToken(admin.accessToken);
      await expect(apiClient.updateUserRole('u-admin', 'Learner')).rejects.toMatchObject({
        status: 400,
      });
    });
  });

  // ==================== P2: DISCUSSION (F14), EDITORIAL (F15), AI HINT (F16) ====================
  describe('P2 (F14, F15, F16): Discussion Moderation, Editorial AC Gate & AI Hint', () => {
    it('allows posting comments and enforces deletion permissions (F14)', async () => {
      const moi = await apiClient.login('learner@bkcode.vn', 'Learner@123');
      setStoredToken(moi.accessToken);

      const initial = await apiClient.getProblemComments('SUM2');
      expect(initial.length).toBe(2);

      const created = await apiClient.createProblemComment('SUM2', 'Bài này giúp hiểu rõ tràn số 64-bit!');
      expect(created.canDelete).toBe(true);

      // Moi cannot delete Trần Quang Minh's comment (cmt-1)
      await expect(apiClient.deleteProblemComment('cmt-1')).rejects.toMatchObject({ status: 403 });

      // Moi can delete own comment
      await apiClient.deleteProblemComment(created.id);
      const afterOwnDelete = await apiClient.getProblemComments('SUM2');
      expect(afterOwnDelete.length).toBe(2);

      // Author of SUM2 (Miz) can moderate/delete cmt-1
      const miz = await apiClient.login('author@bkcode.vn', 'Author@123');
      setStoredToken(miz.accessToken);
      await apiClient.deleteProblemComment('cmt-1');
      const afterModDelete = await apiClient.getProblemComments('SUM2');
      expect(afterModDelete.length).toBe(1);
    });

    it('locks Editorial before AC and unlocks after AC or for Author/Admin (F15)', async () => {
      const moi = await apiClient.login('learner@bkcode.vn', 'Learner@123');
      setStoredToken(moi.accessToken);

      // SUM2 is only WA for Moi -> Editorial locked (403)
      await expect(apiClient.getProblemEditorial('SUM2')).rejects.toMatchObject({ status: 403 });

      // HELLO is already AC for Moi -> Editorial unlocked
      const helloEd = await apiClient.getProblemEditorial('HELLO');
      expect(helloEd.editorialMarkdown).toContain('Phân tích lời giải');

      // Author (Miz) can always read SUM2 editorial
      const miz = await apiClient.login('author@bkcode.vn', 'Author@123');
      setStoredToken(miz.accessToken);
      const sum2Ed = await apiClient.getProblemEditorial('SUM2');
      expect(sum2Ed.editorialMarkdown).toContain('long long');
    });

    it('provides context-aware AI Hint without leaking code blocks (F16)', async () => {
      const moi = await apiClient.login('learner@bkcode.vn', 'Learner@123');
      setStoredToken(moi.accessToken);

      const hint = await apiClient.getProblemAiHint('SUM2', {
        language: 'cpp',
        sourceCode: '#include <iostream>\nint main(){ int a,b; std::cin>>a>>b; std::cout<<a+b; }',
      });
      expect(hint.hintMarkdown).toContain('32-bit');
      expect(hint.hintMarkdown).not.toContain('```');
    });

    it('aggregates Manage Dashboard Stats scoped by Admin vs Author role', async () => {
      const learner = await apiClient.login('learner@bkcode.vn', 'Learner@123');
      setStoredToken(learner.accessToken);
      await expect(apiClient.getManageStats()).rejects.toMatchObject({ status: 403 });

      const miz = await apiClient.login('author@bkcode.vn', 'Author@123');
      setStoredToken(miz.accessToken);
      const authorStats = await apiClient.getManageStats();
      expect(authorStats.scope).toBe('author');
      expect(authorStats.publishedCourses).toBe(2);
      expect(authorStats.draftCourses).toBe(0); // Draft course belongs to Author 2

      const admin = await apiClient.login('admin@bkcode.vn', 'Admin@123');
      setStoredToken(admin.accessToken);
      const allStats = await apiClient.getManageStats();
      expect(allStats.scope).toBe('all');
      expect(allStats.publishedCourses).toBe(2);
      expect(allStats.draftCourses).toBe(1);
      expect(allStats.totalProblems).toBe(7);
      expect(allStats.verdictBreakdown.AC).toBeGreaterThan(0);
    });
  });

  // ==================== LIVE API HTTP TRANSPORT & NON-JSON DEFENSIVE HANDLING ====================
  describe('Live API HTTP Client (ProblemDetails, Non-JSON Proxy Errors & Invalid Payloads)', () => {
    it('preserves plain-text / HTML error message when Live API returns non-JSON 502 error', async () => {
      setApiMode('live');
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response('<html><body><h1>502 Bad Gateway</h1><p>Backend offline</p></body></html>', {
          status: 502,
          headers: { 'Content-Type': 'text/html' },
        })
      );

      await expect(apiClient.getCourses()).rejects.toMatchObject({
        status: 502,
        message: '502 Bad Gateway Backend offline',
      });
      fetchSpy.mockRestore();
    });

    it('extracts field message from ASP.NET ValidationProblemDetails when detail is omitted', async () => {
      setApiMode('live');
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            title: 'One or more validation errors occurred.',
            status: 400,
            errors: {
              Email: ['Email không đúng định dạng chuẩn.'],
            },
          }),
          {
            status: 400,
            headers: { 'Content-Type': 'application/problem+json' },
          }
        )
      );

      await expect(apiClient.login('bad-email', '123456')).rejects.toMatchObject({
        status: 400,
        message: 'Email không đúng định dạng chuẩn.',
      });
      fetchSpy.mockRestore();
    });

    it('throws clear ApiError when 200 OK response body is HTML instead of JSON', async () => {
      setApiMode('live');
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response('<!doctype html><html><body>SPA Fallback</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        })
      );

      await expect(apiClient.getCourses()).rejects.toMatchObject({
        status: 200,
        message: expect.stringContaining('không phải JSON'),
      });
      fetchSpy.mockRestore();
    });

    it('accepts valid JSON null and 204 No Content without false parse error', async () => {
      setApiMode('live');
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response(null, { status: 204 }))
        .mockResolvedValueOnce(
          new Response('null', { status: 200, headers: { 'Content-Type': 'application/json' } })
        );

      await expect(apiClient.deleteCourse('c-1')).resolves.toBeUndefined();
      await expect(apiClient.getCourses()).resolves.toBeNull();
      fetchSpy.mockRestore();
    });

    it('clears stored token and dispatches unauthorized event on Live 401 response', async () => {
      setApiMode('live');
      setStoredToken('expired-jwt-token');
      let eventFired = false;
      const listener = () => {
        eventFired = true;
      };
      window.addEventListener(AUTH_UNAUTHORIZED_EVENT, listener);

      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ title: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/problem+json' },
        })
      );

      try {
        await expect(apiClient.me()).rejects.toMatchObject({ status: 401 });
        expect(getStoredToken()).toBeNull();
        expect(eventFired).toBe(true);
      } finally {
        window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, listener);
        fetchSpy.mockRestore();
      }
    });

    it('sends history filters to the Live API and gives onlyMine priority', async () => {
      setApiMode('live');
      const userId = '10000000-0000-0000-0000-000000000003';
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
        Response.json({ items: [], total: 0, page: 1, pageSize: 20 })
      );

      try {
        await apiClient.getSubmissions({ onlyMine: true, userId, problem: 'SUM2', page: 2, pageSize: 12 });
        expect(fetchSpy.mock.calls[0][0]).toBe('/api/submissions?problem=SUM2&onlyMine=true&page=2&pageSize=12');

        await apiClient.getSubmissions({ userId });
        expect(fetchSpy.mock.calls[1][0]).toBe(`/api/submissions?user=${userId}`);
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it('sends null for an unset lesson problem and preserves a selected problem in Live mode', async () => {
      setApiMode('live');
      const input = { chapterId: 'chapter-id', title: 'Lesson', contentMarkdown: '# Lesson', orderIndex: 1 };
      const problemId = '50000000-0000-0000-0000-000000000001';
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(null, { status: 204 }));

      try {
        await apiClient.upsertLesson(null, { ...input, problemId: '' });
        await apiClient.upsertLesson('lesson-id', { ...input, problemId });
        await apiClient.upsertLesson('lesson-id', { ...input, problemId: '' });
        expect(fetchSpy.mock.calls.map(([, options]) => JSON.parse(String(options?.body)).problemId))
          .toEqual([null, problemId, null]);
      } finally {
        fetchSpy.mockRestore();
      }
    });

    it('only appends ?lessonId= in Live mode when lessonId is a valid GUID', async () => {
      setApiMode('live');
      const validGuid = '40000000-0000-0000-0000-000000000001';
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ code: 'SUM2' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ code: 'SUM2' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );

      try {
        await apiClient.getProblemByCode('SUM2', 'l-cpp-1');
        expect(fetchSpy.mock.calls[0][0]).toBe('/api/problems/SUM2');

        await apiClient.getProblemByCode('SUM2', validGuid);
        expect(fetchSpy.mock.calls[1][0]).toBe(`/api/problems/SUM2?lessonId=${validGuid}`);
      } finally {
        fetchSpy.mockRestore();
      }
    });
  });
});
