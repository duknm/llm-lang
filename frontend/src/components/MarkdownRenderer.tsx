// LỊCH SỬ THAY ĐỔI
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
import { ClipboardButton } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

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
          a: ({ node: _node, href, ...props }) =>
            href?.startsWith('#') ? <Link to={href} {...props} /> : <a href={href} {...props} />,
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
