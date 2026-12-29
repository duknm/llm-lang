// LỊCH SỬ THAY ĐỔI
// 2026-12-29: tạo file, tách từ LessonPage để khu Quản lý dùng chung

import { getYoutubeEmbedUrl } from '@/lib/utils';

/** Nothing when the link is not one of YouTube. */
export function LessonVideo({ url, title }: { url: string | null | undefined; title: string }) {
  const embedUrl = getYoutubeEmbedUrl(url);
  if (!embedUrl) return null;
  return (
    <div className="aspect-video w-full rounded-xl overflow-hidden border border-line bg-black">
      <iframe
        src={embedUrl}
        title={title}
        className="w-full h-full"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
    </div>
  );
}
