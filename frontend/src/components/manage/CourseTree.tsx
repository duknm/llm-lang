// LỊCH SỬ THAY ĐỔI
// 2026-12-29: bấm tên chương khi đang thêm bài thì về chương; mục đang mở luôn nằm trong tầm nhìn
// 2026-12-29: tạo file, mục lục gập theo chương của tab Nội dung

import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, FileUp, FolderPlus } from 'lucide-react';
import { Button, Input } from '@/components/ui/primitives';
import { cn, searchText } from '@/lib/utils';
import type { ChapterWithLessons } from '@/types/api';

/** The parts of the tree that hold what is looked for. A chapter whose own name fits comes with all its lessons. */
function filterChapters(chapters: ChapterWithLessons[], text: string): ChapterWithLessons[] {
  const wanted = searchText(text.trim());
  if (!wanted) return chapters;
  return chapters.flatMap((chapter) => {
    if (searchText(chapter.title).includes(wanted)) return chapter;
    const lessons = chapter.lessons.filter((lesson) => searchText(lesson.title).includes(wanted));
    return lessons.length > 0 ? { ...chapter, lessons } : [];
  });
}

// The margin keeps a focused row clear of the search box, which stays in place above.
const rowClass = 'md:scroll-mt-28 flex min-h-11 min-w-0 items-center rounded-lg text-sm focus-visible:-outline-offset-2 md:min-h-9';
/** Between a row that was scrolled to and the edge, in pixels. */
const ROW_GAP = 8;
const openClass = 'bg-accent-soft font-semibold text-accent-text';

export function CourseTree({
  chapters,
  shownChapterId,
  openChapterId,
  openLessonId,
  isAddingLesson,
  onAddChapter,
  onImport,
}: {
  chapters: ChapterWithLessons[];
  /** The chapter of what is shown on the right, also when that is a lesson or nothing was chosen yet. */
  shownChapterId: string | undefined;
  /** Chosen in the address, one of the two at most. */
  openChapterId: string | null;
  openLessonId: string | null;
  /** To the open chapter: its own details are not on screen. */
  isAddingLesson: boolean;
  onAddChapter: () => void;
  onImport: () => void;
}) {
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const setIsExpanded = (id: string, isExpanded: boolean) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (isExpanded) next.add(id);
      else next.delete(id);
      return next;
    });

  useEffect(() => {
    if (shownChapterId) setIsExpanded(shownChapterId, true);
  }, [shownChapterId, openLessonId]);

  const searchRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLElement>(null);
  const isScrollWanted = useRef(false);
  useEffect(() => {
    isScrollWanted.current = true;
  }, [openChapterId, openLessonId]);
  // After every render: the row may only be there once its chapter is unfolded, or the course is loaded again.
  useEffect(() => {
    const row = isScrollWanted.current && listRef.current?.querySelector('[aria-current]');
    const pane = row && row.closest('section');
    if (!pane) return;
    isScrollWanted.current = false;
    // Not scrollIntoView, which may move the page too. On a phone the pane does not scroll, so this does nothing.
    const { top, bottom } = row.getBoundingClientRect();
    const above = searchRef.current!.getBoundingClientRect().bottom + ROW_GAP - top;
    const below = bottom + ROW_GAP - pane.getBoundingClientRect().bottom;
    if (above > 0) pane.scrollTop -= above;
    else if (below > 0) pane.scrollTop += below;
  });

  const isSearching = search.trim() !== '';
  const shown = filterChapters(chapters, search);

  // The first press shows the chapter, the next ones only fold and unfold it.
  const pressChapter = (event: MouseEvent, id: string) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (openChapterId === id && !isAddingLesson) {
      event.preventDefault();
      setIsExpanded(id, !expanded.has(id));
    } else {
      setIsExpanded(id, true);
    }
  };

  return (
    <div className="flex flex-col">
      <div ref={searchRef} className="space-y-2 border-b border-line bg-surface p-3 md:sticky md:top-0 md:z-10">
        <Input
          type="search"
          aria-label="Tìm bài hoặc chương"
          placeholder="Tìm bài hoặc chương..."
          className="h-11 md:h-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" aria-label="Thêm chương" className="h-11 px-2 md:h-9" onClick={onAddChapter}>
            <FolderPlus aria-hidden="true" className="h-4 w-4 shrink-0" /> Chương
          </Button>
          <Button variant="outline" className="h-11 px-2 md:h-9" onClick={onImport}>
            <FileUp aria-hidden="true" className="h-4 w-4 shrink-0" /> Nhập file
          </Button>
        </div>
      </div>

      <nav ref={listRef} aria-label="Mục lục khóa học" className="p-2">
        <p role="status" className={cn('text-sm text-ink-muted', isSearching && shown.length === 0 && 'px-2 py-4 text-center')}>
          {isSearching && shown.length === 0 && 'Không có bài hay chương nào khớp.'}
        </p>
        <ul className="space-y-0.5">
          {shown.map((chapter) => {
            const isExpanded = isSearching || expanded.has(chapter.id);
            const isOpen = openChapterId === chapter.id;
            return (
              <li key={chapter.id}>
                <div className={cn('flex rounded-lg', isOpen ? openClass : 'hover:bg-raised')}>
                  <button
                    type="button"
                    aria-label={`Bài của chương ${chapter.title}`}
                    aria-expanded={isExpanded}
                    // What is found is always shown.
                    disabled={isSearching}
                    onClick={() => setIsExpanded(chapter.id, !isExpanded)}
                    className={cn(rowClass, 'w-11 shrink-0 justify-center text-ink-muted md:w-8')}
                  >
                    <ChevronRight aria-hidden="true" className={cn('h-4 w-4 transition-transform', isExpanded && 'rotate-90')} />
                  </button>
                  <Link
                    to={`?chapter=${chapter.id}`}
                    aria-current={isOpen || undefined}
                    onClick={(event) => pressChapter(event, chapter.id)}
                    className={cn(rowClass, 'flex-1 gap-2 py-1.5 pr-2.5 font-semibold', !isOpen && 'text-ink')}
                  >
                    <span className="min-w-0 flex-1 break-words">{chapter.title}</span>
                    <span className="shrink-0 text-xs font-normal text-ink-muted">
                      {chapter.lessons.length}
                      <span className="sr-only"> bài</span>
                    </span>
                  </Link>
                </div>
                {isExpanded && chapter.lessons.length > 0 && (
                  <ul className="space-y-0.5 py-0.5">
                    {chapter.lessons.map((lesson) => (
                      <li key={lesson.id}>
                        <Link
                          to={`?lesson=${lesson.id}`}
                          aria-current={lesson.id === openLessonId || undefined}
                          className={cn(
                            rowClass,
                            'py-1.5 pl-11 pr-2.5 md:pl-8',
                            lesson.id === openLessonId ? openClass : 'text-ink-soft hover:bg-raised hover:text-ink'
                          )}
                        >
                          <span className="min-w-0 break-words">{lesson.title}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
