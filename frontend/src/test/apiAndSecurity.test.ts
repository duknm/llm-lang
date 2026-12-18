// LỊCH SỬ THAY ĐỔI
// 2026-12-18: gỡ các ca chạy trên Mock và ca bài tập / lịch sử nộp; giữ ca utils và HTTP client, thêm ca hợp đồng completeLesson / upsertLesson

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_UNAUTHORIZED_EVENT,
  apiClient,
  getStoredToken,
  setStoredToken,
} from '@/api/client';
import { getYoutubeEmbedUrl, slugify } from '@/lib/utils';
import { fakeApi } from '@/test/fakeApi';

afterEach(() => {
  vi.restoreAllMocks();
});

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

describe('API HTTP client (ProblemDetails, non-JSON proxy errors, payloads)', () => {
  it('preserves plain-text / HTML error message when the API returns a non-JSON 502 error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<html><body><h1>502 Bad Gateway</h1><p>Backend offline</p></body></html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html' },
      })
    );

    await expect(apiClient.getCourses()).rejects.toMatchObject({
      status: 502,
      message: '502 Bad Gateway Backend offline',
    });
  });

  it('extracts field message from ASP.NET ValidationProblemDetails when detail is omitted', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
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
  });

  it('throws clear ApiError when 200 OK response body is HTML instead of JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<!doctype html><html><body>SPA Fallback</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      })
    );

    await expect(apiClient.getCourses()).rejects.toMatchObject({
      status: 200,
      message: expect.stringContaining('không phải JSON'),
    });
  });

  it('accepts valid JSON null and 204 No Content without false parse error', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response('null', { status: 200, headers: { 'Content-Type': 'application/json' } })
      );

    await expect(apiClient.deleteCourse('c-1')).resolves.toBeUndefined();
    await expect(apiClient.getCourses()).resolves.toBeNull();
  });

  it('clears stored token and dispatches unauthorized event on a 401 response', async () => {
    setStoredToken('expired-jwt-token');
    let eventFired = false;
    const listener = () => {
      eventFired = true;
    };
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, listener);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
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
    }
  });

  it('sends the Bearer token and posts lesson completion to /api/lessons/{id}/complete', async () => {
    setStoredToken('jwt-abc');
    const calls = fakeApi({ 'POST /api/lessons/l-1/complete': { completed: true } });

    await expect(apiClient.completeLesson('l-1')).resolves.toEqual({ completed: true });

    expect(calls).toEqual([{ method: 'POST', path: '/api/lessons/l-1/complete', body: undefined }]);
    const headers = vi.mocked(globalThis.fetch).mock.calls[0][1]?.headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer jwt-abc');
  });

  it('creates a lesson with POST and updates it with PUT, sending only lesson fields', async () => {
    const calls = fakeApi({
      'POST /api/manage/lessons': undefined,
      'PUT /api/manage/lessons/l-9': undefined,
    });
    const input = {
      chapterId: 'ch-1',
      title: 'Thanh điệu',
      contentMarkdown: '# Bài 1',
      videoUrl: null,
      orderIndex: 1,
    };

    await apiClient.upsertLesson(null, input);
    await apiClient.upsertLesson('l-9', input);

    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      'POST /api/manage/lessons',
      'PUT /api/manage/lessons/l-9',
    ]);
    expect(calls[0].body).toEqual(input);
  });
});
