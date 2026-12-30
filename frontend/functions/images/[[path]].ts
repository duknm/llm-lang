// LỊCH SỬ THAY ĐỔI
// 2026-12-30: tạo file, kho hình của web: xem, tải lên, liệt kê, xóa hình không dùng

/**
 * Cloudflare Pages Function behind `/images` and `/images/*` (see public/_routes.json). The pictures are in the KV store
 * bound as IMAGES. Who may do what is decided by the API: it gets the token as it came, nothing here reads it.
 * Relative imports only: `@/` is unknown to the bundler of Cloudflare.
 */
import { MAX_PICTURE_BYTES, isPictureName, makePictureName, pictureNameOf, picturePath, pictureTypeOf } from '../../src/lib/pictureFile';
import type { PictureType } from '../../src/lib/pictureFile';

// By hand and only what is used, instead of a package with all types of Cloudflare.
interface PictureInfo {
  /** ISO time of the last upload of this content. */
  uploadedAt: string;
  size: number;
}
interface KeyList {
  keys: { name: string; metadata?: Partial<PictureInfo> | null }[];
  list_complete: boolean;
  cursor?: string;
}
export interface PictureStore {
  get(key: string, type: 'arrayBuffer'): Promise<ArrayBuffer | null>;
  put(key: string, value: Uint8Array, options: { metadata: PictureInfo }): Promise<void>;
  delete(key: string): Promise<void>;
  list(options: { cursor?: string }): Promise<KeyList>;
}
export interface Env {
  IMAGES?: PictureStore;
  VITE_API_BASE_URL?: string;
}
export interface Context {
  request: Request;
  env: Env;
  waitUntil(work: Promise<unknown>): void;
}

/** Less than the 120 seconds the browser waits, so that it gets an answer. A sleeping API needs about 60. */
const API_TIMEOUT_MS = 100_000;
/** A draft lives for 30 days after its last change, so a picture in one that is not saved can be a good deal older. */
const MIN_AGE_MS = 60 * 24 * 60 * 60 * 1000;
const MAX_DELETIONS = 100;

const CONTENT_TYPES: Record<PictureType, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

/** `_headers` does not apply to a Function. */
const json = (status: number, data: unknown, headers?: Record<string, string>) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });

/** An answer that ends the request. Looks like the errors of the API. */
class Refusal extends Error {
  constructor(readonly status: number, readonly title: string, readonly headers?: Record<string, string>) {
    super(title);
  }
}

const NOT_READY = 'Chưa kiểm tra được quyền của bạn vì máy chủ chưa trả lời. Vui lòng thử lại sau ít phút.';

function getStore({ IMAGES }: Env): PictureStore {
  if (!IMAGES) throw new Refusal(503, 'Kho hình chưa được cài đặt trên bản web này.');
  return IMAGES;
}

/**
 * Asks the API with the token of the caller. Only its own 401 and 403 are passed on: a 401 logs the user out, so an API
 * that sleeps or fails must never look like one, and nothing but a readable 200 lets anyone through.
 */
async function askApi(path: string, { request, env }: Context): Promise<Record<string, unknown>> {
  const authorization = request.headers.get('Authorization');
  if (!authorization) throw new Refusal(401, 'Bạn cần đăng nhập.');
  const base = env.VITE_API_BASE_URL?.trim().replace(/\/$/, '');
  if (!base) throw new Refusal(503, 'Kho hình chưa biết địa chỉ máy chủ (VITE_API_BASE_URL).');

  let response: Response;
  let data: unknown;
  try {
    response = await fetch(`${base}${path}`, {
      headers: { Authorization: authorization },
      // Followed, the token would go to wherever it leads.
      redirect: 'manual',
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
    if (response.status === 200) data = await response.json();
  } catch {
    throw new Refusal(503, NOT_READY);
  }
  if (response.status === 401) throw new Refusal(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  if (response.status === 403) throw new Refusal(403, 'Bạn không có quyền làm việc này.');
  if (response.status === 404) throw new Refusal(503, 'Máy chủ đang cập nhật. Vui lòng thử lại sau ít phút.');
  if (typeof data !== 'object' || data === null) throw new Refusal(503, NOT_READY);
  return data as Record<string, unknown>;
}

/** Asks for the names that are still in some text, which only an Admin may do. */
async function getUsedNames(context: Context): Promise<Set<string>> {
  const { names } = await askApi('/api/admin/images/used', context);
  // Anything unclear would look like "not used".
  if (!Array.isArray(names) || !names.every((name) => typeof name === 'string')) throw new Refusal(503, NOT_READY);
  return new Set(names);
}

/** Stops as soon as it is too much, whatever Content-Length says. */
async function readPicture(request: Request): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_PICTURE_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new Refusal(413, `Hình nặng quá ${MAX_PICTURE_BYTES / 1024} KB.`);
    }
    chunks.push(value);
  }
  if (size === 0) throw new Refusal(400, 'File hình trống.');
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** What to say when the store refuses. The docs do not give its words for a used up day. */
function storeRefusal(action: string, error: unknown): Refusal {
  const message = messageOf(error);
  console.error(`KV ${action} failed: ${message}`);
  return /limit exceeded|for the day|quota/i.test(message)
    ? new Refusal(429, 'Hôm nay đã hết lượt tải ảnh, mai thử lại.')
    : new Refusal(503, 'Kho hình đang bận. Vui lòng thử lại sau ít phút.');
}

async function upload(context: Context): Promise<Response> {
  const store = getStore(context.env);
  if (!context.request.headers.get('Authorization')) throw new Refusal(401, 'Bạn cần đăng nhập.');
  // First, so that the upload does not stand still for the minute a sleeping API needs. It costs nothing in the store.
  const bytes = await readPicture(context.request);
  const type = pictureTypeOf(bytes);
  if (!type) throw new Refusal(415, 'Chỉ nhận hình PNG, JPEG hoặc WebP.');

  const { role } = await askApi('/api/auth/me', context);
  if (typeof role !== 'string') throw new Refusal(503, NOT_READY);
  if (role !== 'Author' && role !== 'Admin') throw new Refusal(403, 'Chỉ người dạy được tải hình lên.');

  const name = await makePictureName(bytes, type);
  // Written also when it is there already: the date keeps it from being cleaned up. Never read before: the store
  // remembers for a minute that there was nothing.
  const write = () => store.put(name, bytes, { metadata: { uploadedAt: new Date().toISOString(), size: bytes.length } });
  try {
    await write().catch(async (error) => {
      // One key can be written once per second.
      if (!messageOf(error).includes('429')) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1100));
      await write();
    });
  } catch (error) {
    throw storeRefusal('put', error);
  }
  return json(200, { path: picturePath(name) });
}

async function show(name: string, { request, env, waitUntil }: Context): Promise<Response> {
  const store = getStore(env);
  // The cache of this data center. Without the query, or any ?x would get around it.
  const cache = (caches as unknown as { default: Cache }).default;
  const key = `${new URL(request.url).origin}${picturePath(name)}`;
  const cached = await cache.match(key).catch(() => undefined);
  if (cached) return cached;

  let bytes: ArrayBuffer | null;
  try {
    bytes = await store.get(name, 'arrayBuffer');
  } catch (error) {
    throw storeRefusal('get', error);
  }
  if (!bytes) throw new Refusal(404, 'Không tìm thấy hình.');
  const response = new Response(bytes, {
    headers: {
      'Content-Type': CONTENT_TYPES[name.split('.')[1] as PictureType],
      // The name comes from the content, so what is behind it never changes.
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
  waitUntil(cache.put(key, response.clone()).catch(() => undefined));
  return response;
}

interface StoredPicture {
  name: string;
  size: number;
  uploadedAt: string | null;
  isOld: boolean;
}

/** All of them: a page of the list can be empty and still not be the last one. */
async function listPictures(store: PictureStore): Promise<StoredPicture[]> {
  const pictures: StoredPicture[] = [];
  let cursor: string | undefined;
  try {
    do {
      const page = await store.list({ cursor });
      for (const { name, metadata } of page.keys) {
        if (!isPictureName(name)) continue;
        const uploadedAt = metadata?.uploadedAt ?? null;
        // Without a date nobody knows, so it stays: a comparison with NaN is false.
        const isOld = Date.now() - Date.parse(uploadedAt ?? '') > MIN_AGE_MS;
        pictures.push({ name, size: metadata?.size ?? 0, uploadedAt, isOld });
      }
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
  } catch (error) {
    throw storeRefusal('list', error);
  }
  return pictures;
}

async function list(context: Context): Promise<Response> {
  const store = getStore(context.env);
  const used = await getUsedNames(context);
  const pictures = (await listPictures(store)).map(({ name, size, uploadedAt, isOld }) => ({
    path: picturePath(name),
    size,
    uploadedAt,
    isUsed: used.has(name),
    canDelete: isOld && !used.has(name),
  }));
  return json(200, { pictures });
}

/** Decides again for every picture: the page of the Admin may have been open for hours. */
async function remove(context: Context): Promise<Response> {
  const store = getStore(context.env);
  const body = (await context.request.json().catch(() => null)) as { paths?: unknown } | null;
  const paths: unknown[] = Array.isArray(body?.paths) ? body.paths : [];
  const names = [...new Set(paths.map((path) => (typeof path === 'string' ? pictureNameOf(path) : null)))];
  if (names.length === 0 || names.includes(null)) throw new Refusal(400, 'Danh sách hình cần xóa không hợp lệ.');
  if (names.length > MAX_DELETIONS) throw new Refusal(400, `Mỗi lần xóa tối đa ${MAX_DELETIONS} hình.`);

  // The dates last: a picture that comes into use after the API has answered was uploaded again just before.
  const used = await getUsedNames(context);
  const stored = new Map((await listPictures(store)).map((picture) => [picture.name, picture]));
  const deleted: string[] = [];
  const kept: { path: string; reason: 'used' | 'recent' | 'missing' | 'failed' }[] = [];
  await Promise.all(
    (names as string[]).map(async (name) => {
      const path = picturePath(name);
      const picture = stored.get(name);
      if (!picture) kept.push({ path, reason: 'missing' });
      else if (used.has(name)) kept.push({ path, reason: 'used' });
      else if (!picture.isOld) kept.push({ path, reason: 'recent' });
      else {
        try {
          await store.delete(name);
          deleted.push(path);
        } catch (error) {
          storeRefusal('delete', error);
          kept.push({ path, reason: 'failed' });
        }
      }
    })
  );
  return json(200, { deleted, kept });
}

export async function onRequest(context: Context): Promise<Response> {
  const { method, url } = context.request;
  const { pathname } = new URL(url);
  const isStore = pathname === '/images' || pathname === '/images/';
  try {
    if (!isStore) {
      const name = pictureNameOf(pathname);
      if (!name) throw new Refusal(404, 'Không tìm thấy hình.');
      if (method !== 'GET') throw new Refusal(405, 'Không hỗ trợ thao tác này.', { Allow: 'GET' });
      return await show(name, context);
    }
    if (method === 'POST') return await upload(context);
    if (method === 'GET') return await list(context);
    if (method === 'DELETE') return await remove(context);
    throw new Refusal(405, 'Không hỗ trợ thao tác này.', { Allow: 'GET, POST, DELETE' });
  } catch (error) {
    if (error instanceof Refusal) return json(error.status, { status: error.status, title: error.title }, error.headers);
    console.error(`/images failed: ${messageOf(error)}`);
    return json(503, { status: 503, title: 'Kho hình đang gặp lỗi. Vui lòng thử lại sau ít phút.' });
  }
}
