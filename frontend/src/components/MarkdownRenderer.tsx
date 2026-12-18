import React from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import 'katex/dist/katex.min.css';
import { ClipboardButton } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

function PreWithCopy({
  children,
  disableCodeCopy = false,
}: {
  children: React.ReactNode;
  disableCodeCopy?: boolean;
}) {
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
      {!disableCodeCopy && (
        <ClipboardButton
          text={extractText(children).replace(/\n$/, '')}
          title="Sao chép đoạn code"
          className="absolute right-2.5 top-2.5 rounded-md border border-slate-700 bg-slate-800/90 px-2 py-1 text-[11px] font-medium text-slate-100 hover:bg-slate-700"
        />
      )}
      <pre className={disableCodeCopy ? 'select-none' : undefined}>{children}</pre>
    </div>
  );
}

export const MarkdownRenderer = React.memo(function MarkdownRenderer({
  content,
  className,
  disableCodeCopy = false,
}: {
  content: string;
  className?: string;
  disableCodeCopy?: boolean;
}) {
  return (
    <div className={cn('markdown-body', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { trust: false }]]}
        components={{
          pre: ({ children }) => <PreWithCopy disableCodeCopy={disableCodeCopy}>{children}</PreWithCopy>,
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
