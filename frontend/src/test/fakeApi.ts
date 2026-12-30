// LỊCH SỬ THAY ĐỔI
// 2026-12-30: ghi lại cả header authorization
// 2026-12-23: request bị hủy thì báo lỗi như fetch thật
// 2026-12-23: route có thể trả Promise
// 2026-12-18: tạo file, fetch giả theo bảng "METHOD /path" cho test UI

import { vi } from 'vitest';

export interface FakeRequest {
  method: string;
  path: string;
  body: unknown;
  /** The `Authorization` header; null when it was not sent. */
  authorization: string | null;
}

/** A route answers with JSON data, a ready-made Response, or a function of the request. */
export type FakeRoute = unknown | ((req: FakeRequest) => unknown);

function jsonResponse(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Replaces global fetch with a table of routes keyed by "METHOD /path" (query string ignored).
 * Unknown routes answer 404 ProblemDetails. Returns the list of calls made, in order.
 * Restore with vi.restoreAllMocks().
 */
export function fakeApi(routes: Record<string, FakeRoute>): FakeRequest[] {
  const calls: FakeRequest[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const path = new URL(url, 'http://localhost').pathname;
    const method = (init?.method ?? 'GET').toUpperCase();
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const authorization = new Headers(init?.headers).get('Authorization');
    const req = { method, path, body, authorization };
    calls.push(req);

    const key = `${method} ${path}`;
    if (!(key in routes)) {
      return jsonResponse(404, { title: 'Not Found', status: 404 });
    }
    const route = routes[key];
    // Like the real fetch, an aborted request fails even when the route never answers.
    const aborted = new Promise<never>((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    });
    const result = await Promise.race([typeof route === 'function' ? route(req) : route, aborted]);
    if (result instanceof Response) return result;
    if (result === undefined) return new Response(null, { status: 204 });
    return jsonResponse(200, result);
  });
  return calls;
}
