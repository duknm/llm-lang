// LỊCH SỬ THAY ĐỔI
// 2026-12-30: hình của web có nền trắng và phóng to được
// 2026-12-28: link chú thích (#...) đi qua router, để trang cuộn tới đúng chỗ
// 2026-12-24: màu theo vai trò
// 2026-12-18: gỡ prop disableCodeCopy (chống sao chép code mẫu bài tập)

import React from 'react';
import ReactMarkdown from 'react-markdown';
import { Link } from 'react-router-dom';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import 'katex/dist/katex.min.css';
import { Picture } from '@/components/Picture';
import { ClipboardButton } from '@/components/ui/primitives';
import { pictureNameOf } from '@/lib/pictureFile';
import { cn } from '@/lib/utils';

/** A picture that is a link must not be a button as well. */
const IsInLink = React.createContext(false);

/** Pictures of the web itself can be enlarged. The ones of other sites, in older lessons, are shown as they always were. */
function LessonPicture({ src, alt = '', ...props }: React.ImgHTMLAttributes<HTMLImageElement>) {
  const isInLink = React.useContext(IsInLink);
  return src && pictureNameOf(src) ? <Picture path={src} alt={alt} isPlain={isInLink} /> : <img src={src} alt={alt} {...props} />;
}

function PreWithCopy({ children }: { children: React.ReactNode }) {
  const extractText = (node: React.ReactNode): string => {
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(extractText).join('');
    if (React.isValidElement(node)) {
      return extractText((node.props as { children?: React.ReactNode }).children);
    }
    return '';
  };

  return (
    <div className="relative group">
      <ClipboardButton
        text={extractText(children).replace(/\n$/, '')}
        title="Sao chép đoạn code"
        className="absolute right-2.5 top-2.5 rounded-md border border-line-strong bg-surface px-2 py-1 text-[11px] font-medium text-ink-soft hover:bg-line"
      />
      <pre>{children}</pre>
    </div>
  );
}

export const MarkdownRenderer = React.memo(function MarkdownRenderer({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  return (
    <div className={cn('markdown-body', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { trust: false }]]}
        components={{
          // A footnote changes only the hash. The browser doing that itself looks like Back to the router, which then
          // puts the page back where it was.
          a: ({ node: _node, href, ...props }) => (
            <IsInLink.Provider value>
              {href?.startsWith('#') ? <Link to={href} {...props} /> : <a href={href} {...props} />}
            </IsInLink.Provider>
          ),
          img: ({ node: _node, ...props }) => <LessonPicture {...props} />,
          pre: ({ children }) => <PreWithCopy>{children}</PreWithCopy>,
          table: ({ children }) => (
            <div className="my-4 overflow-x-auto" role="region" aria-label="Bảng trong nội dung" tabIndex={0}>
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});
