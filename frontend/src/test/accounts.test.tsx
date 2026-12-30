// LỊCH SỬ THAY ĐỔI
// 2026-12-30: gõ mật khẩu khác thì lỗi cũ mất
// 2026-12-29: tạo file, trang Tài khoản: đặt lại mật khẩu và xóa tài khoản

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { AUTH_UNAUTHORIZED_EVENT, setStoredToken } from '@/api/client';
import { generatePassword, PASSWORD_CHARACTERS } from '@/lib/password';
import { fakeApi } from '@/test/fakeApi';
import type { FakeRoute } from '@/test/fakeApi';
import type { AdminUser } from '@/types/api';

const person = (id: string, displayName: string, more: Partial<AdminUser> = {}): AdminUser => ({
  id, displayName, email: `${id}@example.test`, role: 'Learner', createdAt: '2026-01-01T00:00:00Z', courseCount: 0, ...more,
});
const boss = person('boss', 'Sếp', { role: 'Admin' });
const an = person('an', 'An', { role: 'Author', courseCount: 3 });
const binh = person('binh', 'Bình');

const LIST = 'GET /api/admin/users';
const RESET = 'PUT /api/admin/users/an/password';
const DELETE = 'DELETE /api/admin/users/an';
const ROLE = 'PUT /api/admin/users/an/role';
const problem = (status: number, detail: string) => () => new Response(JSON.stringify({ detail }), { status });
const noNetwork = () => Promise.reject(new TypeError('Failed to fetch'));
const pending = () => {
  let answer!: (value?: unknown) => void;
  const promise = new Promise((resolve) => (answer = resolve));
  return { promise, answer };
};

/** `users` is what the server has; `routes` can be changed while the app runs. */
async function open(extra: Record<string, FakeRoute> = {}, users = [boss, an, binh]) {
  const server = { users };
  const remove = (id: string) => void (server.users = server.users.filter((u) => u.id !== id));
  const routes: Record<string, FakeRoute> = {
    'GET /api/auth/me': boss,
    'GET /api/courses': [],
    [LIST]: () => server.users,
    [RESET]: undefined,
    [DELETE]: () => remove('an'),
    ...extra,
  };
  const calls = fakeApi(routes);
  window.history.pushState({}, '', '/admin/users');
  render(<App />);
  await screen.findByRole('table');
  const sent = (route: string) => calls.filter((c) => `${c.method} ${c.path}` === route);
  return { actor: userEvent.setup(), server, remove, routes, sent };
}

const row = (name: string) => within(screen.getByRole('rowheader', { name: new RegExp(`^${name}`) }).closest('tr')!);
const more = (name: string) => screen.getByRole('button', { name: `Thao tác khác với ${name}` });
const choose = (name: string, action: string) => {
  fireEvent.click(more(name));
  fireEvent.click(row(name).getByRole('button', { name: action }));
  return within(screen.getByRole('dialog', { name: action }));
};
const openReset = () => {
  const box = choose('An', 'Đặt lại mật khẩu');
  return {
    box,
    field: () => box.getByLabelText<HTMLInputElement>('Mật khẩu mới'),
    save: () => box.getByRole('button', { name: 'Đặt lại mật khẩu' }),
  };
};
const openDelete = () => {
  const box = choose('An', 'Xóa tài khoản');
  return {
    box,
    type: (email: string) => fireEvent.change(box.getByLabelText(/^Gõ lại email/), { target: { value: email } }),
    save: () => box.getByRole('button', { name: 'Xóa tài khoản' }),
  };
};
const isListed = (name: string) => screen.queryByRole('rowheader', { name: new RegExp(`^${name}`) }) !== null;

// jsdom has no layout, and the dialog only moves the focus between visible elements.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
  setStoredToken('jwt');
});
afterEach(() => {
  // App keeps one query cache for the whole file: signing out empties it, on a page that loads nothing.
  act(() => {
    window.history.pushState({}, '', '/join');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  act(() => void window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT)));
  vi.restoreAllMocks();
});

describe('The accounts', () => {
  it('have a menu each, but not those of an Admin', async () => {
    await open({}, [boss, person('other', 'Admin khác', { role: 'Admin' }), an]);
    expect(screen.getByRole('heading', { name: 'Tài khoản' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Tài khoản' })[0]).toHaveAttribute('href', '/admin/users');

    expect(row('Sếp').getByText('Tài khoản của bạn')).toBeInTheDocument();
    expect(row('Sếp').queryByRole('button')).not.toBeInTheDocument();
    expect(row('Admin khác').queryByRole('button')).not.toBeInTheDocument();
    fireEvent.click(more('An'));
    expect(row('An').getAllByRole('button').map((b) => (b.textContent || b.title).trim())).toEqual([
      'Thu quyền về Learner: An', 'Thao tác khác với An', 'Đặt lại mật khẩu', 'Xóa tài khoản',
    ]);
  });

  it('lock only the person whose role is being changed, and send a double press once', async () => {
    const change = pending();
    const { server, sent } = await open({ [ROLE]: () => change.promise });
    const button = row('An').getByRole('button', { name: /^Thu quyền/ });
    act(() => {
      button.click();
      button.click();
    });
    await waitFor(() => expect(button).toBeDisabled());
    expect(row('Bình').getByRole('button', { name: /^Nâng lên/ })).toBeEnabled();
    fireEvent.click(more('An'));
    expect(row('An').getByRole('button', { name: 'Đặt lại mật khẩu' })).toBeDisabled();
    expect(row('An').getByRole('button', { name: 'Xóa tài khoản' })).toBeDisabled();

    server.users = [boss, { ...an, role: 'Learner' }, binh];
    await act(async () => change.answer({ ...an, role: 'Learner' }));
    await waitFor(() => expect(row('An').getByRole('button', { name: /^Nâng lên/ })).toBeEnabled());
    expect(sent(ROLE)).toHaveLength(1);
  });

  it('say so when nobody matches the search', async () => {
    await open();
    fireEvent.change(screen.getByLabelText('Tìm theo tên hoặc email'), { target: { value: 'không có ai' } });
    expect(screen.getByText(/Không có tài khoản nào khớp/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

describe('A generated password', () => {
  it('has 10 characters, none that look alike', () => {
    expect(PASSWORD_CHARACTERS).not.toMatch(/[0O1lI]/);
    expect(new Set(PASSWORD_CHARACTERS).size).toBe(PASSWORD_CHARACTERS.length);
    expect(generatePassword()).toMatch(new RegExp(`^[${PASSWORD_CHARACTERS}]{10}$`));
  });

  it('gives every character the same chance', () => {
    let byte = 0;
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
      (array as Uint8Array)[0] = byte++ % 256;
      return array;
    });
    const counts = new Map<string, number>();
    // As many as there are in ten full rounds of all bytes.
    const rounds = Math.floor(256 / PASSWORD_CHARACTERS.length);
    for (let i = 0; i < PASSWORD_CHARACTERS.length * rounds; i++) {
      for (const c of generatePassword()) counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    expect(counts.size).toBe(PASSWORD_CHARACTERS.length);
    expect(new Set(counts.values())).toEqual(new Set([10 * rounds]));
  });
});

describe('Resetting a password', () => {
  it('shows a random one to change, copy and send, and forgets it when the dialog is closed', async () => {
    const { actor, sent } = await open();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    const { box, field, save } = openReset();
    expect(box.getByText('an@example.test')).toBeInTheDocument();
    expect(box.getByText(/đăng xuất ở mọi thiết bị/)).toBeInTheDocument();
    expect(field()).toHaveAttribute('type', 'text');
    expect(field()).toHaveAttribute('autocomplete', 'off');
    const first = field().value;
    expect(first).toHaveLength(10);

    await actor.click(box.getByRole('button', { name: 'Tạo mật khẩu khác' }));
    const password = field().value;
    expect(password).not.toBe(first);
    await actor.click(save());

    expect(await box.findByText(/Đã đổi mật khẩu/)).toBeInTheDocument();
    expect(box.getByText(/không xem lại mật khẩu được nữa/)).toBeInTheDocument();
    expect(sent(RESET).map((c) => c.body)).toEqual([{ password }]);
    expect(field()).toHaveValue(password);
    expect(field()).toHaveAttribute('readonly');
    await actor.click(box.getByRole('button', { name: 'Chép mật khẩu' }));
    expect(writeText).toHaveBeenLastCalledWith(password);
    expect(JSON.stringify({ ...localStorage }) + window.location.href).not.toContain(password);

    await actor.click(box.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(more('An')).toHaveFocus();
    expect(openReset().field().value).not.toBe(password);
  });

  it('follows the rules of registering', async () => {
    const { sent } = await open();
    const { box, field, save } = openReset();
    fireEvent.change(field(), { target: { value: '12345' } });
    fireEvent.click(save());
    expect(box.getByRole('alert')).toHaveTextContent('tối thiểu 6 ký tự');
    fireEvent.change(field(), { target: { value: 'x'.repeat(101) } });
    expect(box.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(save());
    expect(box.getByRole('alert')).toHaveTextContent('tối đa 100 ký tự');
    expect(sent(RESET)).toHaveLength(0);
  });

  it('sends a double press once, and cannot be closed meanwhile', async () => {
    const reset = pending();
    const { sent } = await open({ [RESET]: () => reset.promise });
    const { box, save } = openReset();
    const button = save();
    act(() => {
      button.click();
      button.click();
    });
    await box.findByText('Đang lưu, vui lòng đợi');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => reset.answer());
    expect(await box.findByText(/Đã đổi mật khẩu/)).toBeInTheDocument();
    expect(sent(RESET)).toHaveLength(1);
  });

  it('forgets what was wrong with a password as soon as another one is typed', async () => {
    await open({ [RESET]: () => new Response(JSON.stringify({ detail: 'Mật khẩu quá phổ biến.' }), { status: 400 }) });
    const { box, field, save } = openReset();
    fireEvent.click(save());
    expect(await box.findByText('Mật khẩu quá phổ biến.')).toBeInTheDocument();
    fireEvent.change(field(), { target: { value: 'another-one-9' } });
    await waitFor(() => expect(box.queryByText('Mật khẩu quá phổ biến.')).not.toBeInTheDocument());
  });

  it('keeps the password when the answer is lost, to send the same one again', async () => {
    const { routes, sent } = await open({ [RESET]: noNetwork });
    const { box, field, save } = openReset();
    const password = field().value;
    fireEvent.click(save());
    expect(await box.findByRole('alert')).toHaveTextContent('chưa chắc mật khẩu đã được đổi');
    expect(field()).toHaveValue(password);

    routes[RESET] = undefined;
    fireEvent.click(save());
    expect(await box.findByText(/Đã đổi mật khẩu/)).toBeInTheDocument();
    expect(sent(RESET).map((c) => c.body)).toEqual([{ password }, { password }]);
  });

  it.each([
    [403, 'Không đặt lại được mật khẩu của tài khoản Admin.'],
    [404, 'Tài khoản này không còn'],
  ])('shows why it was refused (%i) and loads the list again', async (status, message) => {
    const { server, remove, sent } = await open({ [RESET]: problem(status, message) });
    const { box, save } = openReset();
    if (status === 404) remove('an');
    else server.users = [boss, { ...an, role: 'Admin' }, binh];
    fireEvent.click(save());
    expect(await box.findByRole('alert')).toHaveTextContent(message);
    await waitFor(() => expect(sent(LIST)).toHaveLength(2));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Thao tác khác với An' })).not.toBeInTheDocument());

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    if (status === 404) expect(screen.getByRole('heading', { name: 'Tài khoản' })).toHaveFocus();
  });
});

describe('Deleting an account', () => {
  it('says what is lost and what moves, needs the email, and leads back to the heading', async () => {
    const { actor, sent } = await open();
    const { box, save } = openDelete();
    expect(box.getByText('an@example.test')).toBeInTheDocument();
    expect(box.getByText(/tiến độ học, bài làm và thẻ ôn/)).toBeInTheDocument();
    expect(box.getByText('3 khóa học của người này sẽ chuyển sang tài khoản của bạn.')).toBeInTheDocument();

    const field = box.getByLabelText(/^Gõ lại email/);
    await actor.type(field, 'binh@example.test{Enter}');
    expect(save()).toBeDisabled();
    expect(sent(DELETE)).toHaveLength(0);
    await actor.clear(field);
    await actor.type(field, '  AN@Example.test {Enter}');

    expect(await screen.findByText(/Đã xóa tài khoản của "An". 3 khóa học đã chuyển/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tài khoản' })).toHaveFocus();
    expect(isListed('An')).toBe(false);
    expect(isListed('Bình')).toBe(true);
    await waitFor(() => expect(sent(LIST)).toHaveLength(2));
    expect(sent(DELETE)).toHaveLength(1);
  });

  it('loads the courses again, because they have a new owner', async () => {
    const { sent } = await open();
    const go = (path: string) =>
      act(() => {
        window.history.pushState({}, '', path);
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
    go('/courses');
    await waitFor(() => expect(sent('GET /api/courses')).toHaveLength(1));
    go('/admin/users');
    const { type, save } = openDelete();
    type(an.email);
    fireEvent.click(save());
    await screen.findByText(/Đã xóa tài khoản/);
    go('/courses');
    await waitFor(() => expect(sent('GET /api/courses')).toHaveLength(2));
  });

  it.each([
    [0, null],
    [undefined, 'Nếu người này có khóa học thì các khóa đó sẽ chuyển sang tài khoản của bạn.'],
  ])('with %s courses says %s', async (courseCount, text) => {
    await open({}, [boss, { ...an, courseCount }]);
    const { box } = openDelete();
    if (text) expect(box.getByText(text)).toBeInTheDocument();
    else expect(box.queryByText(/khóa học/)).not.toBeInTheDocument();
  });

  it('sends a double press once', async () => {
    const answer = pending();
    const { remove, sent } = await open({ [DELETE]: () => answer.promise });
    const { type, save } = openDelete();
    type(an.email);
    const button = save();
    act(() => {
      button.click();
      button.click();
    });
    await screen.findByText('Đang lưu, vui lòng đợi');
    remove('an');
    await act(async () => answer.answer());
    await screen.findByText(/Đã xóa tài khoản/);
    expect(sent(DELETE)).toHaveLength(1);
  });

  it('that someone else has deleted already says so', async () => {
    const { remove } = await open({ [DELETE]: problem(404, 'Không tìm thấy người dùng.') });
    const { type, save } = openDelete();
    remove('an');
    type(an.email);
    fireEvent.click(save());
    expect(await screen.findByText('Tài khoản của "An" đã được xóa ở nơi khác.')).toBeInTheDocument();
    expect(isListed('An')).toBe(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not say it is done when an older API does not know the route', async () => {
    await open({ [DELETE]: problem(404, '') });
    const { box, type, save } = openDelete();
    type(an.email);
    fireEvent.click(save());
    expect(await box.findByRole('alert')).toHaveTextContent('Chưa xóa được');
    expect(save()).toBeEnabled();
  });

  it.each([
    [403, 'Không xóa được tài khoản Admin.'],
    [409, 'Người này vừa tạo thêm khóa học.'],
  ])('shows why it was refused (%i), and can be tried again', async (status, message) => {
    const { sent } = await open({ [DELETE]: problem(status, message) });
    const { box, type, save } = openDelete();
    type(an.email);
    fireEvent.click(save());
    expect(await box.findByRole('alert')).toHaveTextContent(message);
    await waitFor(() => expect(sent(LIST)).toHaveLength(2));
    expect(save()).toBeEnabled();
  });

  it('is done when the answer is lost but the list no longer has them', async () => {
    const { remove, sent } = await open({
      [DELETE]: () => {
        remove('an');
        return noNetwork();
      },
    });
    const { type, save } = openDelete();
    type(an.email);
    fireEvent.click(save());
    expect(await screen.findByText(/Đã xóa tài khoản của "An"/)).toBeInTheDocument();
    expect(sent(DELETE)).toHaveLength(1);
  });

  it('stays locked after a lost answer until the list has been loaded', async () => {
    const list = pending();
    const { routes } = await open({ [DELETE]: noNetwork });
    const { box, type, save } = openDelete();
    routes[LIST] = () => list.promise;
    type(an.email);
    fireEvent.click(save());
    await box.findByRole('button', { name: 'Đang xóa...' });
    await act(async () => void (await new Promise((done) => setTimeout(done, 30))));
    expect(box.getByRole('button', { name: 'Đang xóa...' })).toBeDisabled();

    await act(async () => list.answer([boss, an, binh]));
    expect(await box.findByRole('alert')).toHaveTextContent('tài khoản này vẫn còn');
    expect(save()).toBeEnabled();
  });

  it('looks at the list before it sends again when that could not be loaded either', async () => {
    const { routes, remove, server, sent } = await open({ [DELETE]: noNetwork });
    const { box, type, save } = openDelete();
    routes[LIST] = noNetwork;
    type(an.email);
    fireEvent.click(save());
    expect(await box.findByRole('alert')).toHaveTextContent('chưa biết tài khoản đã được xóa chưa');

    remove('an');
    routes[LIST] = () => server.users;
    fireEvent.click(save());
    expect(await screen.findByText(/Đã xóa tài khoản của "An"/)).toBeInTheDocument();
    expect(sent(DELETE)).toHaveLength(1);
  });
});
