import JSZip from 'jszip';
import { expect, test } from '@playwright/test';

test.describe('CodeForge E2E Browser Suite (Kịch bản Demo Đồ án I)', () => {
  test('Scenario 1: Seamless Course Flow — Prev/Next Lesson -> Problem Monaco AC -> Advance directly to Next Lesson', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Học lập trình từ gốc/i })).toBeVisible();

    // Test Dark / Light mode toggle
    await page.getByTitle(/Chuyển sang giao diện tối/i).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByTitle(/Chuyển sang giao diện sáng/i).click();

    // Login via 1-Click Demo card as Moi (Learner)
    await page.getByRole('link', { name: 'Đăng nhập' }).click();
    await page.getByRole('button', { name: /Moi \(Người học\)/i }).click();
    await expect(page).toHaveURL(/\/courses/);

    // Enter C++ Course -> verify layout is not crushed & check "Đang học" + sequential lock
    await page.getByRole('link', { name: /Tiếp tục học/i }).first().click();
    const titleBox = await page.getByRole('heading', { level: 1 }).boundingBox();
    expect(titleBox?.width ?? 0).toBeGreaterThan(300);
    await expect(page.getByText(/Mở khóa tuần tự/i)).toBeVisible();
    await expect(page.getByText('Đang học')).toBeVisible();
    await expect(page.getByText(/Bài 3: Câu lệnh điều kiện if - else.*mở khóa/i)).toBeVisible();

    // Navigate via UI curriculum links (ID-agnostic: works for both Mock IDs and Live GUIDs)
    await page.getByRole('link', { name: /Bài 1:/i }).first().click();
    await expect(page).toHaveURL(/\/lessons\/[^/?#]+/);
    await expect(page.getByText('Bài 1/5')).toBeVisible();
    const lesson1Url = page.url();

    // Test Next Lesson -> Lesson 2 -> Prev Lesson -> Lesson 1 -> Next Lesson -> Lesson 2
    await page.getByRole('button', { name: 'Bài tiếp theo', exact: true }).click();
    await expect(page).toHaveURL(/\/lessons\/[^/?#]+/);
    expect(page.url()).not.toBe(lesson1Url);
    await expect(page.getByText('Bài 2/5')).toBeVisible();
    const lesson2Url = page.url();
    const lesson2Id = new URL(lesson2Url).pathname.split('/').pop() ?? '';

    await page.getByRole('button', { name: 'Bài trước', exact: true }).click();
    await expect(page).toHaveURL(lesson1Url);
    await expect(page.getByText('Bài 1/5')).toBeVisible();

    await page.getByRole('button', { name: 'Bài tiếp theo', exact: true }).click();
    await expect(page).toHaveURL(lesson2Url);
    await expect(page.getByText('Bài 2/5')).toBeVisible();

    // Open attached problem SUM2 from Lesson 2 -> verify Course Context Bar
    await page.getByRole('link', { name: /Mở trình soạn code/i }).click();
    await expect(page).toHaveURL(/\/problems\/SUM2\?lesson=[^&]+/);
    expect(new URL(page.url()).searchParams.get('lesson')).toBe(lesson2Id);
    await expect(page.getByRole('link', { name: /Quay về Bài 2/i })).toBeVisible();

    // Wait for offline Monaco Editor to mount in real browser DOM
    await expect(page.locator('.monaco-editor').first()).toBeVisible();

    // Enter a valid 64-bit solution in Monaco before submitting
    await page.locator('.monaco-editor').first().click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText(
      '#include <iostream>\nint main(){ long long a, b; std::cin >> a >> b; std::cout << a + b << "\\n"; return 0; }'
    );

    // Click Run -> expect sample output 8 AND Sample Match badge
    await page.getByRole('button', { name: /Chạy thử \(Run\)/i }).click();
    await expect(page.getByText(/Khớp hoàn toàn Ví dụ mẫu #1/i)).toBeVisible();
    await expect(page.locator('pre').filter({ hasText: '8' }).last()).toBeVisible();

    // Click Submit -> observe polling -> expect AC · Đúng hoàn toàn & Next Lesson CTA!
    await page.getByRole('button', { name: /Nộp bài \(Submit\)/i }).click();
    await expect(page.getByText(/AC · Đúng hoàn toàn/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Chúc mừng! Bạn đã hoàn thành/i)).toBeVisible();

    await page.setViewportSize({ width: 375, height: 667 });
    await expect.poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    ).toBeLessThanOrEqual(1);

    // Click "Học bài tiếp theo" directly from the Problem AC banner -> lands on newly unlocked Lesson 3!
    await page.getByRole('link', { name: /Học bài tiếp theo/i }).click();
    await expect(page).toHaveURL(/\/lessons\/[^/?#]+/);
    expect(page.url()).not.toBe(lesson2Url);
    await expect(page.getByText('Bài 3/5')).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('Scenario 2: Register Learner -> Admin promotes to Author -> Author creates course, chapter, lesson & publishes', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/register');
    await page.getByPlaceholder('Nguyễn Văn A').fill('Tác Giả Mới HUST');
    await page.getByPlaceholder('sinhvien@hust.edu.vn').fill('tacgiamoi@hust.edu.vn');
    await page.getByPlaceholder('Ít nhất 6 ký tự').fill('Secret123');
    await page.getByPlaceholder('Nhập lại mật khẩu').fill('Secret123');
    await page.getByRole('button', { name: 'Đăng ký ngay' }).click();
    await expect(page).toHaveURL(/\/courses/);

    await page.getByTitle('Đăng xuất').click();

    await page.getByRole('button', { name: /Đức \(Quản trị\)/i }).click();
    await page.getByRole('link', { name: 'Cấp quyền' }).click();
    const targetRow = page.locator('tr', { hasText: 'tacgiamoi@hust.edu.vn' });
    await targetRow.getByRole('button', { name: /Nâng lên Author/i }).click();
    await expect(page.getByText(/Đã cập nhật vai trò/i)).toBeVisible();

    await page.getByRole('link', { name: 'Quản lý nội dung' }).click();
    // Verify Analytics Dashboard tab works for Admin
    await page.getByRole('button', { name: /Thống kê/i }).click();
    await expect(page.getByText(/Phân bố trạng thái chấm/i)).toBeVisible();
    await page.getByRole('button', { name: /Bài tập & Test/i }).click();
    const sum2Row = page.locator('tr', { hasText: 'SUM2' });
    await sum2Row.getByRole('button', { name: /Kiểm tra đề/i }).click();
    await page.getByRole('button', { name: /Chấm đối chiếu toàn bộ Test/i }).click();
    await expect(page.getByText(/Bộ test hợp lệ!/i)).toBeVisible();

    await page.keyboard.press('Escape');
    await page.getByTitle('Đăng xuất').click();

    await page.getByPlaceholder('ban@hust.edu.vn').fill('tacgiamoi@hust.edu.vn');
    await page.getByPlaceholder('••••••••').fill('Secret123');
    await page.locator('form').getByRole('button', { name: 'Đăng nhập' }).click();

    await page.getByRole('link', { name: 'Quản lý nội dung' }).click();
    await page.getByRole('button', { name: /Tạo khóa học/i }).click();
    await page.getByPlaceholder(/Nhập môn Java/i).fill('Thuật toán Đồ thị HUST');
    await page
      .getByRole('dialog')
      .locator('textarea')
      .fill('Khóa học lý thuyết đồ thị BFS, DFS, Dijkstra cho Đồ án I.');
    await page.getByRole('button', { name: 'Lưu khóa học' }).click();

    await page.getByPlaceholder(/Tên chương mới/i).fill('Chương 1: Duyệt đồ thị BFS & DFS');
    await page.getByRole('button', { name: /Thêm chương/i }).click();
    await expect(page.getByText('Chương 1: Duyệt đồ thị BFS & DFS')).toBeVisible();

    await page.getByRole('button', { name: 'Sửa chương Chương 1: Duyệt đồ thị BFS & DFS' }).click();
    const chapterDialog = page.getByRole('dialog', { name: 'Chỉnh sửa chương' });
    await chapterDialog.getByLabel('Tên chương').fill('Chương 1: Tìm kiếm trên đồ thị');
    await chapterDialog.getByRole('button', { name: 'Lưu chương' }).click();
    await expect(page.getByText('Chương 1: Tìm kiếm trên đồ thị')).toBeVisible();

    await page.getByRole('button', { name: 'Xuất bản ngay' }).click();
    await expect(page.getByText(/Đã xuất bản khóa/i)).toBeVisible();

    await page.getByRole('link', { name: 'Khóa học' }).click();
    await expect(page.getByRole('heading', { name: 'Thuật toán Đồ thị HUST' })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('Scenario 3: Author uploads real .zip test archive (1.in/1.out) in Manage Studio', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /Miz \(Tác giả\)/i }).click();
    await page.getByRole('link', { name: 'Quản lý nội dung' }).click();
    // Verify Analytics Dashboard tab works for Admin
    await page.getByRole('button', { name: /Thống kê/i }).click();
    await expect(page.getByText(/Phân bố trạng thái chấm/i)).toBeVisible();
    await page.getByRole('button', { name: /Bài tập & Test/i }).click();

    const zip = new JSZip();
    zip.file('1.in', '10 15\n');
    zip.file('1.out', '25\n');
    zip.file('2.in', '100 200\n');
    zip.file('2.out', '300\n');
    zip.file('3.in', '-7 7\n');
    zip.file('3.out', '0\n');
    zip.file('4.in', '999999999999 1\n');
    zip.file('4.out', '1000000000000\n');
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });

    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.locator('tr', { hasText: 'SUM2' }).getByRole('button', { name: /Upload \.zip/i }).click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles({
      name: 'sum2-tests.zip',
      mimeType: 'application/zip',
      buffer,
    });

    await expect(page.getByText(/Đã nhập thành công 4 cặp test/i)).toBeVisible();
  });

  test('Scenario 4: Mobile responsiveness (375x667) & Submissions privacy lock', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/login');
    await expect.poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    ).toBeLessThanOrEqual(1);
    await page.getByLabel('Mở menu điều hướng').click();
    await expect(page.locator('header').getByRole('link', { name: 'Đăng ký', exact: true })).toBeVisible();
    await expect(page.locator('header').getByRole('button', { name: 'Khôi phục dữ liệu mẫu' })).toBeVisible();
    await page.getByLabel('Mở menu điều hướng').click();
    await page.getByRole('button', { name: /Moi \(Người học\)/i }).click();
    await expect(page).toHaveURL(/\/courses/);

    await page.getByLabel('Mở menu điều hướng').click();
    await page.getByRole('link', { name: 'Lịch sử nộp' }).click();
    await expect(page).toHaveURL(/\/submissions/);

    const filter = page.getByPlaceholder(/Lọc mã bài/);
    await filter.fill('SUM2');
    await expect(page).toHaveURL(/problem=SUM2/);
    await page.goBack();
    await expect(filter).toHaveValue('');

    await expect(page.getByText('Đã khóa').first()).toBeVisible();
    const showCode = page.getByRole('button', { name: 'Xem code' }).first();
    await showCode.click();
    await expect(page.getByText(/Mã nguồn đã nộp/i)).toBeVisible();
    await expect(page.getByRole('dialog')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Đóng hộp thoại' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(showCode).toBeFocused();
  });

  test('Scenario 5: P2 Flow — Locked Editorial before AC -> AI Hint -> Discussion -> Submit AC unlocks Editorial', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/login');
    await page.getByRole('button', { name: /Moi \(Người học\)/i }).click();
    await expect(page).toHaveURL(/\/courses/);
    await page.goto('/problems/SUM2');

    // 1. Editorial is locked before AC
    await page.getByRole('button', { name: 'Lời giải' }).click();
    await expect(page.getByText(/Lời giải \(Editorial\) chỉ mở sau khi bạn đạt AC/i)).toBeVisible();

    // 2. Request AI Hint -> displays guidance banner
    await page.getByRole('button', { name: /Gợi ý AI/i }).click();
    await expect(page.getByText(/Gợi ý tư duy cho bài #SUM2/i)).toBeVisible();

    // 3. Post a Discussion comment
    await page.getByRole('button', { name: /Thảo luận/i }).click();
    await page.getByPlaceholder(/Đặt câu hỏi về đề bài/i).fill('Đã rõ hướng dùng kiểu 64-bit, cảm ơn mọi người!');
    await page.getByRole('button', { name: 'Gửi bình luận' }).click();
    await expect(page.getByText('Đã rõ hướng dùng kiểu 64-bit, cảm ơn mọi người!')).toBeVisible();

    // 4. Enter valid 64-bit solution & Submit AC -> Editorial unlocks immediately!
    await page.locator('.monaco-editor').first().click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText(
      '#include <iostream>\nint main(){ long long a, b; std::cin >> a >> b; std::cout << a + b << "\\n"; return 0; }'
    );
    await page.getByRole('button', { name: /Nộp bài \(Submit\)/i }).click();
    await expect(page.getByText(/AC · Đúng hoàn toàn/i)).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: /Xem lời giải mẫu/i }).click();
    await expect(page.getByText(/Đã mở khóa lời giải của Tác giả/i)).toBeVisible();
    await expect(page.getByText(/Phân tích & Bẫy thường gặp/i)).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
