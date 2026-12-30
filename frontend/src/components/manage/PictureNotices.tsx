// LỊCH SỬ THAY ĐỔI
// 2026-12-30: nhắc tự xóa mã hình khi "Bỏ hình" không gỡ hết
// 2026-12-30: tạo file, hình đang tải lên, hình tải lỗi và lý do không chèn được

import { StatusText } from '@/components/StatusText';
import { Button } from '@/components/ui/primitives';
import { findPictures, pictureUrl } from '@/lib/pictures';
import type { PictureUploads } from '@/lib/pictureUpload';

/** Belongs to the whole editor and not to a field: an upload goes on while another question is open. */
export function PictureNotices({ pictures, text }: {
  pictures: PictureUploads;
  /** What is being written, for the descriptions. */
  text: string;
}) {
  const { uploads, isUploading, problems, dismissProblems, retry, drop } = pictures;
  const altOf = (path: string) => findPictures(text).find((picture) => picture.path === path)?.alt || 'Hình';
  const button = 'h-11 md:h-8';
  return (
    <>
      <div role="status">
        {isUploading && <p className="text-sm text-ink-soft">Đang tải hình... Lưu được khi tải xong.</p>}
      </div>
      {uploads.map((upload) => (
        <div key={upload.path} role={upload.error ? 'alert' : undefined} className="flex flex-wrap items-center gap-2 text-sm">
          <img src={pictureUrl(upload.path)} alt="" className="h-11 w-11 rounded border border-line bg-white object-contain" />
          <span className="min-w-0 flex-1 basis-48 break-words">
            {altOf(upload.path)}
            {upload.error && <StatusText tone="danger">Chưa tải được hình lên: {upload.error}</StatusText>}
            {upload.isDropped && (
              <StatusText tone="danger">Mã của hình này vẫn còn trong chữ nên chưa lưu được. Hãy tự xóa phần có {upload.path}</StatusText>
            )}
          </span>
          {upload.error && (
            <Button type="button" variant="outline" className={button} onClick={() => retry(upload)}>
              Thử lại
            </Button>
          )}
          <Button type="button" variant="ghost" className={button} onClick={() => drop(upload)}>
            Bỏ hình
          </Button>
        </div>
      ))}
      {problems.length > 0 && (
        <div role="alert" className="flex flex-wrap items-start gap-2">
          <StatusText tone="danger" className="min-w-0 flex-1 basis-48">
            {problems.map((problem, index) => (
              <p key={index} className="break-words">{problem}</p>
            ))}
          </StatusText>
          <Button type="button" variant="ghost" className={button} onClick={dismissProblems}>
            Đóng
          </Button>
        </div>
      )}
    </>
  );
}
