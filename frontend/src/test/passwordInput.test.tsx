// LỊCH SỬ THAY ĐỔI
// 2026-12-28: tạo file, nút hiện mật khẩu và nhãn của các ô ở trang đăng nhập, đăng ký

import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/App';
import { fakeApi } from '@/test/fakeApi';

const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const eyes = () => screen.getAllByRole('button', { name: 'Hiện mật khẩu' });

/** Refuses every login and registration, and notes how the password was shown when it was sent. */
function openPage(path: string) {
  const typesWhenSent: string[] = [];
  const refuse = () => {
    typesWhenSent.push(field('Mật khẩu').type);
    return new Response(JSON.stringify({ detail: 'Bị từ chối.' }), { status: 400 });
  };
  const calls = fakeApi({ 'POST /api/auth/login': refuse, 'POST /api/auth/register': refuse });
  window.history.pushState({}, '', path);
  render(<App />);
  return { calls, typesWhenSent, actor: userEvent.setup() };
}

beforeEach(() => localStorage.clear());

describe('Showing the password', () => {
  it('shows and hides what was typed, without submitting', async () => {
    const { actor, calls } = openPage('/login');
    await actor.type(field('Email'), 'an@example.test');
    await actor.type(field('Mật khẩu'), 'secret');
    const [eye] = eyes();
    expect(field('Mật khẩu')).toHaveAttribute('type', 'password');
    expect(eye).toHaveAttribute('aria-pressed', 'false');

    await actor.click(eye);
    expect(field('Mật khẩu')).toHaveAttribute('type', 'text');
    expect(field('Mật khẩu')).toHaveValue('secret');
    expect(field('Mật khẩu')).toHaveAttribute('autocapitalize', 'none');
    expect(field('Mật khẩu')).toHaveAttribute('autocorrect', 'off');
    expect(field('Mật khẩu')).toHaveAttribute('spellcheck', 'false');
    expect(eye).toHaveAttribute('aria-pressed', 'true');

    await actor.click(eye);
    expect(field('Mật khẩu')).toHaveAttribute('type', 'password');
    expect(field('Mật khẩu')).toHaveValue('secret');
    expect(calls).toHaveLength(0);
  });

  it('lets the learner go on typing at the same place', async () => {
    const { actor } = openPage('/login');
    await actor.type(field('Mật khẩu'), 'scret');
    field('Mật khẩu').setSelectionRange(1, 1);
    await actor.click(eyes()[0]);
    expect(field('Mật khẩu')).toHaveFocus();
    await actor.keyboard('e');
    expect(field('Mật khẩu')).toHaveValue('secret');
  });

  it('keeps the focus on the button when it was pressed with the keyboard', async () => {
    const { actor } = openPage('/login');
    await actor.type(field('Mật khẩu'), 'secret');
    await actor.tab();
    expect(eyes()[0]).toHaveFocus();
    await actor.keyboard(' ');
    expect(field('Mật khẩu')).toHaveAttribute('type', 'text');
    expect(eyes()[0]).toHaveFocus();
  });

  it('hides the password before it is sent', async () => {
    const { actor, typesWhenSent } = openPage('/login');
    await actor.type(field('Email'), 'an@example.test');
    await actor.type(field('Mật khẩu'), 'secret');
    await actor.click(eyes()[0]);
    await actor.keyboard('{Enter}');
    expect(await screen.findByText('Bị từ chối.')).toBeInTheDocument();
    expect(typesWhenSent).toEqual(['password']);
    expect(field('Mật khẩu')).toHaveAttribute('type', 'password');
    expect(eyes()[0]).toHaveAttribute('aria-pressed', 'false');
  });

  it('has a button of its own for each of the two passwords of a registration', async () => {
    const { actor } = openPage('/register');
    const types = () => [field('Mật khẩu').type, field('Nhập lại mật khẩu').type];
    await actor.click(eyes()[1]);
    expect(types()).toEqual(['password', 'text']);
    await actor.click(eyes()[0]);
    await actor.click(eyes()[1]);
    expect(types()).toEqual(['text', 'password']);
  });
});

it.each([
  ['/login', { Email: 'email', 'Mật khẩu': 'current-password' }],
  ['/register', { 'Tên hiển thị': 'name', Email: 'email', 'Mật khẩu': 'new-password', 'Nhập lại mật khẩu': 'new-password' }],
])('names every field of %s and says what the browser may fill in', async (path, fields) => {
  const { actor } = openPage(path);
  for (const [label, autoComplete] of Object.entries(fields)) {
    await actor.click(screen.getByText(label, { selector: 'label' }));
    expect(field(label)).toHaveFocus();
    expect(field(label)).toHaveAttribute('autocomplete', autoComplete);
  }
});
