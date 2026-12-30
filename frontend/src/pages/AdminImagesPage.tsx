// LỊCH SỬ THAY ĐỔI
// 2026-12-30: tạo file, Admin xem dung lượng kho hình và xóa hình không còn ai dùng

import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Images, Trash2 } from 'lucide-react';
import { apiClient, getUserErrorMessage } from '@/api/client';
import { PictureZoom } from '@/components/Picture';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { Button, Card, Modal } from '@/components/ui/primitives';
import type { PictureDeletion, StoredPicture } from '@/types/api';

const KEY = ['admin-pictures'];
/** The most that one request may delete, and so also what is shown at once. */
const MAX_SHOWN = 100;

const KEPT_REASONS: Record<PictureDeletion['kept'][number]['reason'], string> = {
  used: 'đang được dùng',
  recent: 'vừa được tải lên lại',
  missing: 'không còn trong kho',
  failed: 'kho hình không xóa được, hãy thử lại',
};

const decimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${decimal.format(Math.ceil(bytes / 1024))} KB` : `${decimal.format(bytes / 1024 / 1024)} MB`;
const totalSize = (pictures: StoredPicture[]) => pictures.reduce((sum, { size }) => sum + size, 0);
const formatDay = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('vi-VN') : 'không rõ ngày');

/** "Đã xóa 3 hình. Giữ lại 2 hình: 1 hình đang được dùng, 1 hình ..." */
function describeResult({ deleted, kept }: PictureDeletion): string {
  const counts = Object.entries(KEPT_REASONS).flatMap(([reason, words]) => {
    const count = kept.filter((picture) => picture.reason === reason).length;
    return count > 0 ? `${count} hình ${words}` : [];
  });
  return `Đã xóa ${deleted.length} hình.${kept.length > 0 ? ` Không xóa ${kept.length} hình: ${counts.join(', ')}.` : ''}`;
}

export function AdminImagesPage() {
  const queryClient = useQueryClient();
  const headingRef = useRef<HTMLHeadingElement>(null);
  /** The button that opened the dialog is off by then. */
  const isDone = useRef(false);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [isAsking, setIsAsking] = useState(false);
  const [result, setResult] = useState('');
  /** The list of the store still has them for up to a minute. */
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());

  // Looking through the whole store is limited to 1,000 times a day, so not again whenever the window gets the focus.
  const query = useQuery({ queryKey: KEY, queryFn: () => apiClient.getPictures(), refetchOnWindowFocus: false });
  const pictures = shownData(query)?.pictures.filter(({ path }) => !gone.has(path));
  const unused = pictures
    ?.filter(({ isUsed }) => !isUsed)
    .sort((a, b) => Number(b.canDelete) - Number(a.canDelete) || (a.uploadedAt ?? '').localeCompare(b.uploadedAt ?? ''));
  const shown = unused?.slice(0, MAX_SHOWN) ?? [];
  const deletable = shown.filter(({ canDelete }) => canDelete);
  /** Without those that a new list no longer offers. */
  const toDelete = deletable.filter(({ path }) => chosen.has(path));
  const isAllChosen = deletable.length > 0 && toDelete.length === deletable.length;

  const remove = useMutation({
    mutationFn: (paths: string[]) => apiClient.deletePictures(paths),
    onSuccess: (answer) => {
      isDone.current = true;
      const missing = answer.kept.filter(({ reason }) => reason === 'missing').map(({ path }) => path);
      setGone((prev) => new Set([...prev, ...answer.deleted, ...missing]));
      setResult(describeResult(answer));
      setChosen(new Set());
      setIsAsking(false);
      // Some of them are not what the page thought.
      if (answer.kept.length > 0) void queryClient.invalidateQueries({ queryKey: KEY });
    },
  });

  const toggle = (path: string) => {
    const next = new Set(chosen);
    if (!next.delete(path)) next.add(path);
    setChosen(next);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 ref={headingRef} tabIndex={-1} className="flex items-center gap-2 text-2xl font-bold text-ink">
          <Images aria-hidden="true" className="h-6 w-6 text-accent-text" />
          Hình ảnh
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Hình trong bài giảng và quiz. Hình không còn ai dùng và tải lên đã quá 60 ngày thì xóa được, để lấy lại chỗ.
        </p>
      </div>

      <QueryStatus query={query} loading="Đang xem kho hình..." fallback="Không xem được kho hình." />
      {result && <StatusText tone="success" role="status">{result}</StatusText>}

      {pictures && unused && (
        <>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Card className="p-4">
              <dt className="text-sm text-ink-soft">Tất cả</dt>
              <dd className="mt-1 text-lg font-semibold text-ink">
                {pictures.length} hình, {formatSize(totalSize(pictures))} trên 1 GB
              </dd>
            </Card>
            <Card className="p-4">
              <dt className="text-sm text-ink-soft">Không còn ai dùng</dt>
              <dd className="mt-1 text-lg font-semibold text-ink">
                {unused.length} hình, {formatSize(totalSize(unused))}
              </dd>
            </Card>
          </dl>

          {unused.length > 0 && (
            <section aria-labelledby="unused-pictures" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="unused-pictures" className="font-semibold text-ink">
                  Hình không còn ai dùng
                  {unused.length > MAX_SHOWN && ` (hiện ${MAX_SHOWN} trên ${unused.length})`}
                </h2>
                {deletable.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      className="h-11 md:h-9"
                      onClick={() => setChosen(isAllChosen ? new Set() : new Set(deletable.map(({ path }) => path)))}
                    >
                      {isAllChosen ? 'Bỏ chọn' : `Chọn cả ${deletable.length} hình`}
                    </Button>
                    <Button
                      variant="danger"
                      className="h-11 md:h-9"
                      disabled={toDelete.length === 0}
                      onClick={() => {
                        isDone.current = false;
                        remove.reset();
                        setResult('');
                        setIsAsking(true);
                      }}
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" /> Xóa {toDelete.length} hình
                    </Button>
                  </div>
                )}
              </div>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {shown.map(({ path, size, uploadedAt, canDelete }) => (
                  <li key={path} className="flex flex-col rounded-xl border border-line bg-surface">
                    <img src={path} alt="" loading="lazy" className="h-32 w-full rounded-t-xl bg-white object-contain p-2" />
                    <div className="flex items-center justify-between gap-1 pl-3">
                      <label title="Ngày tải lên, dung lượng" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-1 text-xs text-ink-soft">
                        {canDelete && (
                          <input type="checkbox" className="h-4 w-4 shrink-0" checked={chosen.has(path)} onChange={() => toggle(path)} />
                        )}
                        <span className="min-w-0">
                          {formatDay(uploadedAt)}, {formatSize(size)}
                          {!canDelete && <span className="block text-ink-muted">Chưa quá 60 ngày</span>}
                        </span>
                      </label>
                      <PictureZoom path={path} alt="" />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {isAsking && (
        <Modal
          open
          title={`Xóa ${toDelete.length} hình?`}
          maxWidth="max-w-md"
          isBusy={remove.isPending}
          onClose={() => setIsAsking(false)}
          getReturnFocus={() => (isDone.current ? headingRef.current : null)}
        >
          <div className="space-y-4 text-sm">
            <p className="text-ink">
              Không lấy lại được. Trước khi xóa, web hỏi lại máy chủ một lần nữa: hình nào đang được dùng thì giữ.
            </p>
            {remove.error && (
              <StatusText tone="danger" role="alert">{getUserErrorMessage(remove.error, 'Không xóa được hình.')}</StatusText>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" className="h-11 md:h-9" onClick={() => setIsAsking(false)}>Hủy</Button>
              <Button
                variant="danger"
                className="h-11 md:h-9"
                disabled={remove.isPending}
                onClick={() => remove.mutate(toDelete.map(({ path }) => path))}
              >
                {remove.isPending ? 'Đang xóa...' : 'Xóa'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
