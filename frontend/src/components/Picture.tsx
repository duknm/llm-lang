// LỊCH SỬ THAY ĐỔI
// 2026-12-30: cửa sổ phóng to báo khi hình không tải được
// 2026-12-30: tạo file, hình trên nền trắng, cửa sổ phóng to, lời báo khi không tải được

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ImageOff, ZoomIn } from 'lucide-react';
import { Button, Modal } from '@/components/ui/primitives';
import { pictureUrl } from '@/lib/pictures';
import type { Picture as PictureInfo } from '@/lib/pictures';
import { cn } from '@/lib/utils';

const zoomLabel = (alt: string) => (alt.trim() ? `Phóng to hình: ${alt.trim()}` : 'Phóng to hình');

/** In place of a picture that cannot be loaded. Phrasing elements only, see Picture. */
function MissingPicture({ alt }: { alt: string }) {
  return (
    <span className="inline-block max-w-full rounded-lg border border-line-strong bg-raised px-3 py-2 text-sm font-normal text-ink-soft">
      {alt.trim() && <span className="block break-words">{alt}</span>}
      <span className="flex items-center gap-1.5 text-ink-muted">
        <ImageOff aria-hidden="true" className="h-4 w-4 shrink-0" /> Không tải được hình
      </span>
    </span>
  );
}

/**
 * The picture as large as the window, or in its own size to look around in. Put next to the page and not where the picture
 * is: that can be inside a paragraph, a form or another dialog.
 */
function PictureWindow({ path, alt, onClose }: PictureInfo & { onClose: () => void }) {
  const [isFull, setIsFull] = useState(false);
  const [isMissing, setIsMissing] = useState(false);
  return createPortal(
    // The arrow keys scroll here. Below, they would go to the next question.
    <div data-keeps-arrows>
      <Modal
        open
        closesOutside
        onClose={onClose}
        // Not the description: a long one would push the close button off its line on a phone.
        title="Hình phóng to"
        maxWidth="max-w-6xl"
        actions={
          !isMissing && (
            <Button type="button" variant="outline" className="ml-auto h-11 lg:h-9" onClick={() => setIsFull(!isFull)}>
              {isFull ? 'Vừa khung' : 'Cỡ thật'}
            </Button>
          )
        }
      >
        <div
          tabIndex={0}
          role="group"
          aria-label="Vùng xem hình"
          className={cn('h-[calc(90dvh-var(--notice-height)-8rem)] overflow-auto rounded-lg p-2', !isMissing && 'bg-white')}
        >
          {isMissing ? (
            <MissingPicture alt={alt} />
          ) : (
            <img
              src={pictureUrl(path)}
              alt={alt}
              onError={() => setIsMissing(true)}
              className={isFull ? 'max-w-none' : 'h-full w-full object-contain'}
            />
          )}
        </div>
      </Modal>
    </div>,
    document.body
  );
}

/** Opens the picture in a window of its own. The button is `children`, or else an icon. */
export function PictureZoom({ path, alt, className, children }: PictureInfo & { className?: string; children?: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={zoomLabel(alt)}
        title={children ? undefined : zoomLabel(alt)}
        className={cn(
          children
            ? 'max-w-full cursor-zoom-in align-middle'
            : 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-soft hover:bg-line/60 hover:text-ink',
          className
        )}
        onClick={() => setIsOpen(true)}
      >
        {children ?? <ZoomIn aria-hidden="true" className="h-5 w-5" />}
      </button>
      {isOpen && <PictureWindow path={path} alt={alt} onClose={() => setIsOpen(false)} />}
    </>
  );
}

/**
 * A picture of a lesson or quiz. Always on white: drawings are mostly black lines on nothing, which a dark page would
 * swallow. Made of phrasing elements only, because it stands inside paragraphs.
 *
 * `isPlain`: without the button, for a place that is a button or a label itself.
 */
export function Picture({ path, alt, isPlain = false }: PictureInfo & { isPlain?: boolean }) {
  const url = pictureUrl(path);
  /** The one that failed, so that another picture in the same place starts afresh. */
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  if (failedUrl === url) return <MissingPicture alt={alt} />;
  const image = (
    <img
      src={url}
      alt={alt}
      onLoad={() => setLoadedUrl(url)}
      onError={() => setFailedUrl(url)}
      className={cn(
        'picture inline-block max-h-[70vh] max-w-full rounded-lg border border-line bg-white p-2 align-middle',
        // Its size is not known before, so the text below it still moves once.
        loadedUrl !== url && 'min-h-32 min-w-32'
      )}
    />
  );
  return isPlain ? image : <PictureZoom path={path} alt={alt}>{image}</PictureZoom>;
}
