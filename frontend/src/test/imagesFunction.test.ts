// @vitest-environment node
// LỊCH SỬ THAY ĐỔI
// 2026-12-30: tạo file, kho hình: ai được làm gì, API hỏng thì không cho qua, chỉ nhận hình thật, dọn hình không dùng

import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from '../../functions/images/[[path]]';
import type { Env, PictureStore } from '../../functions/images/[[path]]';

const SITE = 'https://web.test';
const DAY = 24 * 60 * 60 * 1000;
const png = (...rest: number[]) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...rest]);
const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]);
const webp = new Uint8Array([...new TextEncoder().encode('RIFF'), 1, 2, 3, 4, ...new TextEncoder().encode('WEBPVP8 ')]);
const nameOf = (bytes: Uint8Array, ext = 'png') => `${createHash('sha256').update(bytes).digest('hex').slice(0, 32)}.${ext}`;
const nameNo = (n: number) => `${n.toString(16).padStart(32, '0')}.png`;

/** Like KV: pages of `pageSize` keys, some of which can be empty. */
class FakeStore implements PictureStore {
  data = new Map<string, { value: Uint8Array; metadata?: { uploadedAt: string; size: number } }>();
  pageSize = 1000;
  emptyPages = 0;
  calls: string[] = [];
  failure: { on: string; message: string; times: number } | null = null;

  private call(name: string) {
    this.calls.push(name);
    if (this.failure?.on !== name || this.failure.times-- <= 0) return;
    throw new Error(this.failure.message);
  }
  async get(key: string) {
    this.call('get');
    const found = this.data.get(key);
    return found ? found.value.slice().buffer : null;
  }
  async put(key: string, value: Uint8Array, { metadata }: { metadata: { uploadedAt: string; size: number } }) {
    this.call('put');
    this.data.set(key, { value, metadata });
  }
  async delete(key: string) {
    this.call('delete');
    this.data.delete(key);
  }
  async list({ cursor }: { cursor?: string }) {
    this.call('list');
    const page = Number(cursor ?? 0);
    const start = Math.max(page - this.emptyPages, 0) * this.pageSize;
    const names = [...this.data.keys()].sort();
    const keys = page < this.emptyPages ? [] : names.slice(start, start + this.pageSize);
    const isLast = page >= this.emptyPages && start + this.pageSize >= names.length;
    return {
      keys: keys.map((name) => ({ name, metadata: this.data.get(name)!.metadata })),
      list_complete: isLast,
      ...(isLast ? {} : { cursor: String(page + 1) }),
    };
  }
  add(name: string, daysAgo: number | null) {
    const metadata = daysAgo === null ? undefined : { uploadedAt: new Date(Date.now() - daysAgo * DAY).toISOString(), size: 10 };
    this.data.set(name, { value: png(), metadata });
  }
}

let store: FakeStore;
let env: Env;
let cached: Map<string, Response>;
let api: ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>;

const user = (role: string) => async () => Response.json({ id: '1', role });
const used = (...names: string[]) => async () => Response.json({ names });

async function send(method: string, path: string, { body, token = 'Bearer secret-token', headers }: { body?: BodyInit; token?: string | null; headers?: Record<string, string> } = {}) {
  const waiting: Promise<unknown>[] = [];
  const request = new Request(`${SITE}${path}`, {
    method,
    body,
    headers: { ...(token && { Authorization: token }), ...headers },
    ...(body instanceof ReadableStream && { duplex: 'half' }),
  } as RequestInit);
  const response = await onRequest({ request, env, waitUntil: (work) => void waiting.push(work) });
  await Promise.all(waiting);
  return response;
}
const post = (bytes: Uint8Array, options: Parameters<typeof send>[2] = {}) => send('POST', '/images', { body: bytes, ...options });
const remove = (...names: string[]) => send('DELETE', '/images', { body: JSON.stringify({ paths: names.map((name) => `/images/${name}`) }) });

beforeEach(() => {
  store = new FakeStore();
  env = { IMAGES: store, VITE_API_BASE_URL: 'https://api.test/' };
  cached = new Map();
  api = vi.fn(user('Author'));
  vi.stubGlobal('fetch', api);
  vi.stubGlobal('caches', {
    default: {
      match: async (key: string) => cached.get(key)?.clone(),
      put: async (key: string, response: Response) => void cached.set(key, response),
    },
  });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('uploading', () => {
  it.each([['png', png(1)], ['jpg', jpg], ['webp', webp]])('stores a %s under the hash of its content', async (ext, bytes) => {
    const response = await post(bytes);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ path: `/images/${nameOf(bytes, ext)}` });
    expect(store.data.get(nameOf(bytes, ext))?.metadata).toMatchObject({ size: bytes.length, uploadedAt: expect.stringMatching(/^\d{4}-/) });
    expect(store.calls).toEqual(['put']);
  });

  it('asks the API with the token as it came, and does not follow a redirect with it', async () => {
    await post(png());
    const [url, init] = api.mock.calls[0];
    expect(url).toBe('https://api.test/api/auth/me');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer secret-token');
    expect(init.redirect).toBe('manual');
  });

  it('lets an Admin in, and nobody who is a Learner by now', async () => {
    api.mockImplementation(user('Admin'));
    expect((await post(png())).status).toBe(200);
    api.mockImplementation(user('Learner'));
    expect((await post(png(2))).status).toBe(403);
    expect(store.data.size).toBe(1);
  });

  it('refuses without a token before anything else happens', async () => {
    expect((await post(png(), { token: null })).status).toBe(401);
    expect(api).not.toHaveBeenCalled();
    expect(store.calls).toEqual([]);
  });

  it.each([401, 403])('passes on a %i of the API', async (status) => {
    api.mockImplementation(async () => new Response(null, { status }));
    expect((await post(png())).status).toBe(status);
    expect(store.calls).toEqual([]);
  });

  it.each<[string, () => Promise<Response>]>([
    ['a 500', async () => new Response('x', { status: 500 })],
    ['a 429', async () => new Response('x', { status: 429 })],
    ['a redirect', async () => new Response(null, { status: 302, headers: { Location: 'https://other.test' } })],
    ['a page', async () => new Response('<!doctype html><p>Starting</p>')],
    ['JSON without a role', async () => Response.json({ ok: true })],
    ['JSON that is null', async () => Response.json(null)],
    ['no connection', async () => Promise.reject(new TypeError('failed'))],
  ])('answers 503, never 401, when the API gives %s', async (_, answer) => {
    api.mockImplementation(answer);
    expect((await post(png())).status).toBe(503);
    expect(store.calls).toEqual([]);
  });

  it('gives up on an API that does not answer', async () => {
    const stop = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(stop.signal);
    api.mockImplementation((_, init) => new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new Error('timeout')))));
    const response = post(png());
    await vi.waitFor(() => expect(api).toHaveBeenCalled());
    stop.abort();
    expect((await response).status).toBe(503);
    expect(timeout.mock.calls[0][0]).toBeLessThan(120_000);
  });

  it('says what is missing when the store or the address of the API is not set', async () => {
    env = { VITE_API_BASE_URL: 'https://api.test' };
    const noStore = await post(png());
    expect(noStore.status).toBe(503);
    expect((await noStore.json()).title).toContain('Kho hình chưa được cài đặt');
    env = { IMAGES: store, VITE_API_BASE_URL: ' ' };
    const noAddress = await post(png());
    expect(noAddress.status).toBe(503);
    expect((await noAddress.json()).title).toContain('VITE_API_BASE_URL');
  });

  it.each([
    ['SVG', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'],
    ['HTML', '<!doctype html><script>alert(1)</script>'],
    ['GIF', 'GIF89a......'],
    ['a RIFF that is no WebP', 'RIFF1234WAVEfmt '],
  ])('looks at the bytes and not at the type: %s', async (_, text) => {
    expect((await post(new TextEncoder().encode(text), { headers: { 'Content-Type': 'image/png' } })).status).toBe(415);
    expect(store.calls).toEqual([]);
  });

  it('refuses an empty body', async () => {
    expect((await post(new Uint8Array())).status).toBe(400);
    expect((await send('POST', '/images')).status).toBe(400);
  });

  it('takes 500 KB and stops reading right after it, without a Content-Length', async () => {
    const full = new Uint8Array(500 * 1024);
    full.set(png());
    expect((await post(full)).status).toBe(200);

    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent++;
        controller.enqueue(new Uint8Array(100 * 1024));
      },
    });
    expect((await send('POST', '/images', { body: endless })).status).toBe(413);
    expect(sent).toBeLessThan(10);
  });

  it('writes the date again when the picture is already there', async () => {
    store.add(nameOf(png()), 61);
    await post(png());
    expect(Date.now() - Date.parse(store.data.get(nameOf(png()))!.metadata!.uploadedAt)).toBeLessThan(DAY);
  });

  it('tries once more when the same picture was written within the same second', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    store.failure = { on: 'put', message: 'KV PUT failed: 429 Too Many Requests', times: 1 };
    const response = post(png());
    await vi.waitFor(() => expect(store.calls).toEqual(['put']));
    await vi.advanceTimersByTimeAsync(1100);
    expect((await response).status).toBe(200);
    expect(store.calls).toEqual(['put', 'put']);
  });

  it('says so when the writes of the day are used up, and never shows the token in the log', async () => {
    store.failure = { on: 'put', message: 'KV put() limit exceeded for the day.', times: 9 };
    const response = await post(png());
    expect(response.status).toBe(429);
    expect((await response.json()).title).toBe('Hôm nay đã hết lượt tải ảnh, mai thử lại.');
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-token');

    store.failure = { on: 'put', message: 'something else', times: 9 };
    expect((await post(png())).status).toBe(503);
  });
});

describe('showing', () => {
  it('gives the picture to anyone, once from the store and then from the cache', async () => {
    store.data.set(nameOf(png(7)), { value: png(7) });
    for (const query of ['', '?a=1', '?a=2']) {
      const response = await send('GET', `/images/${nameOf(png(7))}${query}`, { token: null });
      expect(response.status).toBe(200);
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(png(7));
      expect(Object.fromEntries(response.headers)).toMatchObject({
        'content-type': 'image/png',
        'cache-control': 'public, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; sandbox",
      });
      expect(response.headers.has('Access-Control-Allow-Origin')).toBe(false);
    }
    expect(store.calls).toEqual(['get']);
    expect(api).not.toHaveBeenCalled();
  });

  it.each(['../secret', 'ABCDEF00000000000000000000000000.png', nameNo(1).replace('.png', ''), nameNo(1).replace('png', 'svg'), `${nameNo(1)}/x`, `a${nameNo(1)}`, '%2e%2e%2fx'])(
    'does not look for "%s" at all',
    async (name) => {
      const response = await send('GET', `/images/${name}`);
      expect(response.status).toBe(404);
      expect(store.calls).toEqual([]);
    }
  );

  it('does not let a missing picture or an error be kept', async () => {
    const missing = await send('GET', `/images/${nameNo(1)}`);
    expect([missing.status, missing.headers.get('Cache-Control')]).toEqual([404, 'no-store']);
    store.failure = { on: 'get', message: 'down', times: 1 };
    const failed = await send('GET', `/images/${nameNo(1)}`);
    expect([failed.status, failed.headers.get('Cache-Control')]).toEqual([503, 'no-store']);
    expect(cached.size).toBe(0);
  });

  it('refuses all other methods', async () => {
    for (const method of ['PUT', 'PATCH', 'OPTIONS', 'HEAD']) {
      expect((await send(method, '/images')).status).toBe(405);
      expect((await send(method, `/images/${nameNo(1)}`)).status).toBe(405);
    }
    expect((await send('DELETE', `/images/${nameNo(1)}`)).status).toBe(405);
    expect((await send('POST', `/images/${nameNo(1)}`, { body: png() })).status).toBe(405);
  });
});

describe('cleaning up', () => {
  it('lists every page, also after an empty one', async () => {
    store.pageSize = 2;
    store.emptyPages = 2;
    for (let i = 1; i <= 5; i++) store.add(nameNo(i), i === 5 ? 1 : 61);
    store.add('something-else', 61);
    api.mockImplementation(used(nameNo(1)));
    const { pictures } = await (await send('GET', '/images')).json();
    expect(pictures.map(({ path, isUsed, canDelete }: Record<string, unknown>) => [path, isUsed, canDelete])).toEqual([
      [`/images/${nameNo(1)}`, true, false],
      [`/images/${nameNo(2)}`, false, true],
      [`/images/${nameNo(3)}`, false, true],
      [`/images/${nameNo(4)}`, false, true],
      [`/images/${nameNo(5)}`, false, false],
    ]);
    expect(api.mock.calls[0][0]).toBe('https://api.test/api/admin/images/used');
  });

  it('deletes only what is not used and older than 60 days, whatever it is asked for', async () => {
    store.add(nameNo(1), 61);
    store.add(nameNo(2), 61);
    store.add(nameNo(3), 59);
    store.add(nameNo(4), null);
    api.mockImplementation(used(nameNo(2)));
    const answer = await (await remove(nameNo(1), nameNo(2), nameNo(3), nameNo(4), nameNo(5))).json();
    expect(answer.deleted).toEqual([`/images/${nameNo(1)}`]);
    expect(Object.fromEntries(answer.kept.map(({ path, reason }: Record<string, string>) => [path.slice(-5, -4), reason]))).toEqual({
      2: 'used',
      3: 'recent',
      4: 'recent',
      5: 'missing',
    });
    expect([...store.data.keys()]).toEqual([nameNo(2), nameNo(3), nameNo(4)]);
  });

  it('keeps an old picture that a teacher has just put in again', async () => {
    store.add(nameOf(png()), 61);
    await post(png());
    api.mockImplementation(used());
    expect((await (await remove(nameOf(png()))).json()).deleted).toEqual([]);
    expect(store.data.size).toBe(1);
  });

  it.each<[string, () => Promise<Response>, number]>([
    ['no Admin', async () => new Response(null, { status: 403 }), 403],
    ['no longer logged in', async () => new Response(null, { status: 401 }), 401],
    ['an API without this route', async () => new Response(null, { status: 404 }), 503],
    ['an API that fails', async () => new Response(null, { status: 500 }), 503],
    ['an answer without names', async () => Response.json({}), 503],
    ['names that are not text', async () => Response.json({ names: [null] }), 503],
  ])('deletes and lists nothing with %s', async (_, answer, status) => {
    store.add(nameNo(1), 61);
    api.mockImplementation(answer);
    expect((await remove(nameNo(1))).status).toBe(status);
    expect((await send('GET', '/images')).status).toBe(status);
    expect(store.calls).toEqual([]);
  });

  it('deletes nothing when the list cannot be read to its end', async () => {
    store.pageSize = 1;
    store.add(nameNo(1), 61);
    store.add(nameNo(2), 61);
    api.mockImplementation(used());
    const list = store.list.bind(store);
    vi.spyOn(store, 'list').mockImplementationOnce(list).mockRejectedValueOnce(new Error('down'));
    expect((await remove(nameNo(1))).status).toBe(503);
    expect(store.data.size).toBe(2);
  });

  it('says which ones could not be deleted', async () => {
    store.add(nameNo(1), 61);
    store.add(nameNo(2), 61);
    api.mockImplementation(used());
    store.failure = { on: 'delete', message: 'KV delete() limit exceeded for the day.', times: 1 };
    const answer = await (await remove(nameNo(1), nameNo(2))).json();
    expect(answer).toEqual({ deleted: [`/images/${nameNo(2)}`], kept: [{ path: `/images/${nameNo(1)}`, reason: 'failed' }] });
  });

  it('refuses a list that makes no sense', async () => {
    const bodies = ['', '{}', '{"paths":[]}', '{"paths":["https://web.test/images/x.png"]}', '{"paths":[1]}'];
    for (const body of bodies) expect((await send('DELETE', '/images', { body })).status).toBe(400);
    expect((await remove(...Array.from({ length: 101 }, (_, i) => nameNo(i)))).status).toBe(400);
    expect(api).not.toHaveBeenCalled();
  });
});
