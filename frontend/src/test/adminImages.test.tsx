// LỊCH SỬ THAY ĐỔI
// 2026-12-30: tạo file, trang Hình ảnh của Admin: dung lượng, chọn và xóa hình không còn ai dùng

import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeApp, openApp } from '@/test/quizEditor';
import type { FakeRoute } from '@/test/fakeApi';
import type { StoredPicture } from '@/types/api';

const LIST = 'GET /images';
const DELETE = 'DELETE /images';
const pathOf = (n: number) => `/images/${n.toString(16).padStart(32, '0')}.png`;
const picture = (n: number, more: Partial<StoredPicture> = {}): StoredPicture => ({
  path: pathOf(n), size: 100 * 1024, uploadedAt: '2026-01-02T03:00:00Z', isUsed: false, canDelete: true, ...more,
});
const boss = { id: 'boss', email: 'boss@example.test', displayName: 'Sếp', role: 'Admin', createdAt: '2026-01-01T00:00:00Z' };
const open = async (extra: Record<string, FakeRoute>, user: object = boss) => {
  const app = openApp('/admin/images', { 'GET /api/auth/me': user, ...extra });
  return { ...app, sent: (method: string) => app.calls.filter((c) => c.path === '/images' && c.method === method) };
};
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const boxes = () => screen.queryAllByRole<HTMLInputElement>('checkbox');

afterEach(() => {
  vi.restoreAllMocks();
  closeApp();
});

describe('The page for pictures', () => {
  it('adds up what is stored, and only offers what may be deleted, the oldest first', async () => {
    await open({
      [LIST]: {
        pictures: [
          picture(1, { isUsed: true, canDelete: false, size: 3 * 1024 * 1024 }),
          picture(2, { canDelete: false, uploadedAt: '2026-12-20T00:00:00Z' }),
          picture(3, { uploadedAt: '2026-05-01T05:00:00Z' }),
          picture(4),
        ],
      },
    });
    expect(await screen.findByText('4 hình, 3,3 MB trên 1 GB')).toBeInTheDocument();
    expect(screen.getByText('3 hình, 300 KB')).toBeInTheDocument();
    const items = within(screen.getByRole('region', { name: 'Hình không còn ai dùng' })).getAllByRole('listitem');
    expect(items.map((item) => item.querySelector('img')!.getAttribute('src'))).toEqual([pathOf(4), pathOf(3), pathOf(2)]);
    expect(items[2]).toHaveTextContent('Chưa quá 60 ngày');
    expect(boxes()).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: 'Hình ảnh' })[0]).toHaveAttribute('href', '/admin/images');
  });

  it('asks first, sends only what was chosen, and tells what was kept and why', async () => {
    const { routes, sent } = await open({ [LIST]: { pictures: [picture(1), picture(2), picture(3)] } });
    await screen.findByText(/3 hình, 300 KB trên/);
    expect(button('Xóa 0 hình')).toBeDisabled();
    fireEvent.click(boxes()[0]);
    fireEvent.click(boxes()[2]);
    fireEvent.click(button('Xóa 2 hình'));
    const dialog = within(screen.getByRole('dialog', { name: 'Xóa 2 hình?' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Hủy' }));
    expect(sent('DELETE')).toEqual([]);

    // The store goes on listing a deleted picture for a while.
    routes[DELETE] = { deleted: [pathOf(1)], kept: [{ path: pathOf(3), reason: 'used' }] };
    fireEvent.click(button('Xóa 2 hình'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xóa' }));
    expect(await screen.findByText('Đã xóa 1 hình. Không xóa 1 hình: 1 hình đang được dùng.')).toBeInTheDocument();
    expect(sent('DELETE').map((c) => c.body)).toEqual([{ paths: [pathOf(1), pathOf(3)] }]);
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(sent('GET')).toHaveLength(2));
    await waitFor(() => expect(boxes()).toHaveLength(2));
    expect(boxes().some((box) => box.checked)).toBe(false);
    expect(document.querySelector(`img[src="${pathOf(1)}"]`)).toBeNull();
    expect(screen.getByRole('heading', { name: 'Hình ảnh' })).toHaveFocus();
  });

  it('deletes at most 100 at once', async () => {
    const { sent, routes } = await open({ [LIST]: { pictures: Array.from({ length: 130 }, (_, i) => picture(i + 1)) } });
    expect(await screen.findByText(/hiện 100 trên 130/)).toBeInTheDocument();
    fireEvent.click(button('Chọn cả 100 hình'));
    fireEvent.click(button('Xóa 100 hình'));
    routes[DELETE] = () => new Response(JSON.stringify({ title: 'Máy chủ đang cập nhật. Vui lòng thử lại sau ít phút.' }), { status: 503 });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xóa' }));
    expect(await screen.findByText(/Máy chủ đang cập nhật/)).toBeInTheDocument();
    // Still chosen, to try again.
    expect(screen.getByRole('dialog', { name: 'Xóa 100 hình?' })).toBeInTheDocument();
    expect((sent('DELETE')[0].body as { paths: string[] }).paths).toHaveLength(100);
  });

  it('says so when the web has no store', async () => {
    await open({ [LIST]: () => new Response('<!doctype html>', { status: 200 }) });
    expect(await screen.findByText(/Kho hình chưa chạy trên bản web này/, undefined, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('is not for authors', async () => {
    const { sent } = await open({ [LIST]: { pictures: [] } }, { ...boss, role: 'Author' });
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(sent('GET')).toEqual([]);
    expect(screen.queryByRole('link', { name: 'Hình ảnh' })).toBeNull();
  });
});
