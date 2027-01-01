// LỊCH SỬ THAY ĐỔI
// 2027-01-01: lấy câu, đổi câu xong thì mở lại mục đã bấm và đưa focus tới lời báo; nhãn nút nói đúng những câu sẽ bị đổi
// 2027-01-01: khung "Lấy câu từ khóa này", đổi câu vừa lấy, bỏ lượt vừa lấy
// 2026-12-30: báo hình tải lỗi lấy mô tả từ chữ thật; hình ở lựa chọn không gửi đi thì không khóa Lưu
// 2026-12-30: chèn hình vào mọi ô nhận công thức; không lưu được khi hình chưa tải xong; báo hình trong nháp chưa có trên web
// 2026-12-30: hàng nút chèn công thức; ẩn phần chỉ dành cho ngoại ngữ khi khóa không gắn ngôn ngữ
// 2026-12-30: màn hỏi khôi phục nháp của bài về nhà viết "Đề"
// 2026-12-30: soạn được đề của bài về nhà
// 2026-12-29: không mở trang soạn cho bài đã bị xóa, mất quyền thì bỏ dữ liệu cũ; khóa "Xóa quiz" ở nháp cũ; đọc tên mục khi bấm Trước / Sau
// 2026-12-29: hỏi trước khi xóa câu đã có nội dung; đầu trang và hàng nút trên điện thoại gọn lại, năm nút một hàng
// 2026-12-29: tạo file, trang soạn quiz: danh sách câu, ô soạn một câu, phần xem trước; giữ bản nháp trên máy (thay cửa sổ QuizEditor)

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { apiClient, getUserErrorMessage, isAccessLost, itemErrors } from '@/api/client';
import { ExamImportPanel, ExamReview } from '@/components/ExamImportPanel';
import { PictureNotices } from '@/components/manage/PictureNotices';
import { QuizMixPanel } from '@/components/manage/QuizMixPanel';
import type { MixWish } from '@/components/manage/QuizMixPanel';
import { QuizItemPreview } from '@/components/manage/QuizItemPreview';
import { QuizPassageEditor } from '@/components/manage/QuizPassageEditor';
import { QuizQuestionEditor } from '@/components/manage/QuizQuestionEditor';
import { QuizQuestionList } from '@/components/manage/QuizQuestionList';
import { QuizSettings } from '@/components/manage/QuizSettings';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { QuizGeneratorPanel } from '@/components/QuizGeneratorPanel';
import { SplitView } from '@/components/SplitView';
import { StatusText } from '@/components/StatusText';
import { Button, buttonClass } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { assignmentQuizId } from '@/lib/assignments';
import { quizFormDraftKey, removeDraft, useAuthorDraft } from '@/lib/authorDraft';
import type { DraftStart } from '@/lib/authorDraft';
import { homeworkLink, MIX_PARAM } from '@/lib/exercises';
import { useHeightVariable } from '@/lib/heightVariable';
import { NO_ANSWER } from '@/lib/importedExam';
import type { ImportedExam } from '@/lib/importedExam';
import { useLeaveGuard } from '@/lib/leaveGuard';
import { checkPictures, usePictureUploads } from '@/lib/pictureUpload';
import { removePicture } from '@/lib/pictures';
import {
  findProblems,
  hasAnswer,
  hasText,
  isAboutNumbers,
  isBlank,
  isSameBase,
  isSameQuiz,
  itemOrder,
  mapMarkedTexts,
  markedTextPlaces,
  newQuestion,
  orderedPassages,
  quizGroups,
  readQuizFormDraft,
  toQuestionDraft,
  toQuestionInputs,
  toQuizBase,
  toQuizForm,
  toQuizInput,
} from '@/lib/quizForm';
import type { PassageDraft, QuestionDraft, QuizBase, QuizForm, QuizItem, QuizProblem } from '@/lib/quizForm';
import { countLeft, describeLoss, findUnit, replaceUnits, swapTarget, toAvoid, toTaken } from '@/lib/quizMix';
import type { MixRow, MixUnit, TakenUnit } from '@/lib/quizMix';
import {
  assignPassage,
  insertQuestion,
  MAX_PASSAGES,
  MAX_QUESTIONS,
  movePassage,
  moveQuestion,
  questionRange,
} from '@/lib/quizPassages';
import { cn, formatDateTime } from '@/lib/utils';
import { FROM_QUIZ, KEEP_FEEDBACK, useManage } from '@/pages/manage/ManageArea';
import type { Language, ManageQuiz, QuizMix, QuizMixInput, UpsertQuizInput } from '@/types/api';

/** Shared by saving and deleting. */
const changeKey = (lessonId: string) => ['change-quiz', lessonId];

const DELETE_QUESTION =
  'Xóa quiz của bài này? Toàn bộ kết quả làm quiz của người học cũng bị xóa. Bài đã hoàn thành vẫn giữ nguyên.';

/** What the quiz belongs to: a lesson, or homework. */
interface QuizOwner {
  /** Of its drafts and changes: the id of the lesson, or `hw_<id>`. */
  id: string;
  title: string;
  isHomework: boolean;
  save: (input: UpsertQuizInput) => Promise<ManageQuiz>;
}

/** What was sent, with the keys of its items: they are what the errors are about, also after moving things around. */
interface SentQuiz {
  input: UpsertQuizInput;
  keys: Record<string, number[]>;
}

/** Something that keeps the quiz from being saved, and where it is. */
interface Obstacle {
  item: QuizItem | null;
  field: string;
  message: string;
}

const isSameProblem = (a: QuizProblem, b: QuizProblem) => a.item === b.item && a.field === b.field && a.message === b.message;

function QuizForms({
  owner,
  ownerLink,
  courseId,
  isMixing,
  quiz,
  language,
  hasNoLanguage,
  draftKey,
  start,
  isOutdated,
}: {
  owner: QuizOwner;
  /** The quiz tab of the lesson, or the page of the homework. */
  ownerLink: string;
  courseId: string;
  /** Opened to take questions from the course. */
  isMixing: boolean;
  /** Null for a lesson without a quiz, or homework without questions. */
  quiz: ManageQuiz | null;
  language: Language | undefined;
  /** Of the course. `language` is also missing while the languages are loading. */
  hasNoLanguage: boolean;
  draftKey: string;
  /** What to begin with: the quiz itself, or a draft and what that one started from. */
  start: DraftStart<QuizForm, QuizBase>;
  /** The draft started from an older quiz: it can be read, but saving it would undo the newer one. */
  isOutdated: boolean;
}) {
  const navigate = useNavigate();
  const { refreshAll, showSuccess } = useManage();
  const [form, setForm] = useState(start.content);
  /** What the server has, and which quiz the next save is based on. Both only change by a save from here. */
  const [server, setServer] = useState(() => toQuizForm(quiz));
  const [base, setBase] = useState(start.base);
  // A new quiz: the API has not said anything yet, `isIncomplete` finds out after saving.
  const knowsPassages = !quiz || quiz.passages !== undefined;
  /** For questions and passages. */
  const nextKey = useRef(1 + Math.max(...[...form.questions, ...form.passages].map(({ key }) => key)));

  // Once there it stays: it must not come and go while a formula is being typed.
  const [hasFormulaBar, setHasFormulaBar] = useState(hasNoLanguage);
  if (!hasFormulaBar && isAboutNumbers(form)) setHasFormulaBar(true);

  const [selected, setSelected] = useState<QuizItem>(quiz && !isMixing ? form.questions[0].key : 'settings');
  /** A phone has only room for the list or the editor, and below `xl` the preview takes the place of the editor. */
  const [isListShown, setIsListShown] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  /** The open item came up by "Mục trước" or "Mục sau", which keep the focus: nothing else reads out its name. */
  const [isStepped, setIsStepped] = useState(false);
  /** The control to focus once the open item is on screen. */
  const [target, setTarget] = useState<{ field: string } | null>(null);
  const editorRef = useRef<HTMLFieldSetElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const headerRef = useHeightVariable('--page-bar-height');

  const [hasPendingImport, setHasPendingImport] = useState(false);
  const [isImportForgotten, setIsImportForgotten] = useState(false);
  /** The last import from here. */
  const [imported, setImported] = useState<{ id: number; addedCount: number } | null>(null);
  /** At the last try to save. */
  const [foundProblems, setFoundProblems] = useState<QuizProblem[]>([]);

  /** What was taken from the course on this page. Forgotten when it is left: the questions are in the draft. */
  const [taken, setTaken] = useState<TakenUnit[]>([]);
  /** What was swapped for something else, the oldest first. */
  const [swapped, setSwapped] = useState<MixUnit[]>([]);
  const [takes, setTakes] = useState<{ id: number; rows: MixRow[] }[]>([]);
  /** About the last swap or take, and where to show it. */
  const [mixNotice, setMixNotice] = useState<{ item: QuizItem; tone: 'success' | 'warning' | 'danger'; text: string } | null>(null);

  const select = (item: QuizItem) => {
    setSelected(item);
    setIsStepped(false);
    setIsListShown(false);
  };
  /** Opens an item and moves the focus into it. */
  const goTo = (item: QuizItem, field = 'heading') => {
    select(item);
    setIsPreviewing(false);
    setTarget({ field });
  };
  // On a phone the page scrolls, not the panes: what opens starts at its top, and the list where it was left.
  useEffect(() => {
    if (isListShown) listRef.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
    else window.scrollTo(0, 0);
  }, [selected, isListShown, isPreviewing]);
  useEffect(() => {
    if (!target) return;
    const find = (field: string) =>
      [...editorRef.current!.querySelectorAll<HTMLElement>(`[data-field="${field}"]:not(:disabled)`)].find(
        (element) => !element.closest('[hidden]')
      );
    (find(target.field) ?? find('heading'))?.focus();
  }, [target]);

  const text = useMemo(
    () => Object.values(markedTextPlaces({ questions: form.questions, passages: form.passages })).flat().join('\n'),
    [form.questions, form.passages]
  );
  const pictures = usePictureUploads(text, (path) => setForm((prev) => mapMarkedTexts(prev, (t) => removePicture(t, path))));

  const isChanged = useMemo(() => !isSameQuiz(form, server), [form, server]);
  const draft = useAuthorDraft(draftKey, start, base, form, isChanged);
  const release = useLeaveGuard(isChanged || hasPendingImport, () => {
    if (!isChanged) return 'File Word, Excel đang mở chưa đưa vào quiz, rời trang là mất. Vẫn rời đi?';
    const lostFile =
      (hasPendingImport ? ' File Word, Excel chưa đưa vào bản nháp thì không giữ được.' : '') +
      (pictures.isBlocking ? ' Hình chưa tải xong thì có thể phải chèn lại.' : '');
    return draft.flush()
      ? `Quiz chưa lưu. Bản nháp được giữ trên máy này, mở lại quiz để soạn tiếp.${lostFile} Rời đi?`
      : `Quiz chưa lưu và trình duyệt không giữ được bản nháp: rời trang là mất phần vừa sửa.${lostFile} Vẫn rời đi?`;
  });

  /** After the quiz was saved or deleted. Not called when this page is gone by then. */
  const leave = () => {
    release();
    navigate(ownerLink, { replace: true, state: { ...KEEP_FEEDBACK, ...FROM_QUIZ } });
  };
  const finish = (message: string) => {
    draft.remove();
    showSuccess(message);
    void refreshAll();
  };
  const isWholeSaved = (saved: ManageQuiz) =>
    saved.passages !== undefined || (form.passages.length === 0 && form.timeLimit === null);
  const save = useMutation({
    mutationKey: changeKey(owner.id),
    mutationFn: async ({ input }: SentQuiz) => {
      await checkPictures(markedTextPlaces(input), JSON.stringify(server));
      return owner.save(input);
    },
    onSuccess: (saved) => {
      if (isWholeSaved(saved)) return finish(owner.isHomework ? 'Đã lưu đề.' : 'Đã lưu quiz.');
      // An older API has left out the passages and the limit. Leaving now would lose them.
      void refreshAll();
      setServer(toQuizForm(saved));
      setBase(toQuizBase(saved));
      setForm((prev) => ({ ...prev, questions: prev.questions.map((d, index) => ({ ...d, id: saved.questions[index]?.id })) }));
    },
  });
  const isIncomplete = save.isSuccess;
  const remove = useMutation({
    mutationKey: changeKey(owner.id),
    // Only offered for a lesson.
    mutationFn: () => apiClient.deleteQuiz(owner.id),
    onSuccess: () => finish('Đã xóa quiz.'),
  });
  const mix = useMutation({ mutationFn: (input: QuizMixInput) => apiClient.mixQuiz(courseId, input) });
  /** Of the mixing under way: what to open and focus when it ends. A second click can come before anything is drawn as locked. */
  const mixTarget = useRef<{ item: QuizItem; field: string } | null>(null);
  /** How many have ended: a quick answer comes before `isPending` has ever been drawn. */
  const [mixEnds, setMixEnds] = useState(0);
  // Only when nothing is pending are the fields open again.
  useEffect(() => {
    if (mix.isPending || !mixTarget.current) return;
    // Something else may have been opened meanwhile, also the list or the preview.
    goTo(mixTarget.current.item, mixTarget.current.field);
    mixTarget.current = null;
  }, [mix.isPending, mixEnds]);
  const isSaving = save.isPending || remove.isPending;
  const isPending = isSaving || mix.isPending;
  const error = save.error ?? remove.error;
  // It was locked while saving, which takes the focus away from it.
  useEffect(() => {
    if (error && document.activeElement === document.body) saveRef.current?.focus();
  }, [error]);

  const submit = () => {
    if (pictures.isBlocking || mixTarget.current) return;
    setIsImportForgotten(hasPendingImport);
    if (hasPendingImport) return goTo('settings', 'import');
    const problems = findProblems(form);
    setFoundProblems(problems);
    if (problems.length > 0) {
      save.reset();
      return goTo(problems[0].item, problems[0].field);
    }
    remove.reset();
    save.mutate(
      {
        input: toQuizInput(form, base.version, knowsPassages),
        keys: { questions: form.questions.map((d) => d.key), passages: orderedPassages(form).map((p) => p.key) },
      },
      { onSuccess: (saved) => isWholeSaved(saved) && leave() }
    );
  };

  const passages = orderedPassages(form);
  const order: QuizItem[] = ['settings', ...itemOrder(form)];
  /** "Câu 3", or null for the settings and for what is gone by now. */
  const nameOf = (item: QuizItem | null) => {
    const question = form.questions.findIndex((d) => d.key === item);
    if (question >= 0) return `Câu ${question + 1}`;
    const passage = passages.findIndex((p) => p.key === item);
    return passage >= 0 ? `Bài đọc ${passage + 1}` : null;
  };

  const problems = foundProblems.length > 0
    ? findProblems(form).filter((problem) => foundProblems.some((found) => isSameProblem(found, problem)))
    : [];
  const refused: Obstacle[] = error
    ? itemErrors(error, 'Không lưu được quiz. Vui lòng thử lại.').map(({ place, message }) => ({
        item: (place && save.variables?.keys[place.list]?.[place.index]) ?? null,
        field: 'heading',
        message,
      }))
    : [];
  const obstacles = [...problems, ...refused];
  const reviewItems = form.questions.flatMap((d, index) =>
    form.issues.flatMap(({ key, reason }) =>
      key !== d.key || (reason === NO_ANSWER && hasAnswer(d)) ? [] : [{ key, number: index + 1, reason }]
    )
  );

  const update = (change: (questions: QuestionDraft[]) => QuestionDraft[]) =>
    setForm((prev) => ({ ...prev, questions: change(prev.questions) }));
  const updatePassage = (key: number, changes: Partial<PassageDraft>) =>
    setForm((prev) => ({ ...prev, passages: prev.passages.map((p) => (p.key === key ? { ...p, ...changes } : p)) }));
  /** The question under the one that goes away, or the one above the last. */
  const goToNeighbour = (key: number) => {
    const index = form.questions.findIndex((d) => d.key === key);
    goTo((form.questions[index + 1] ?? form.questions[index - 1]).key);
  };
  const addQuestion = (passageKey: number | null = null) => {
    const key = nextKey.current++;
    update((prev) => insertQuestion(prev, newQuestion(key, passageKey)));
    goTo(key, 'prompt');
  };
  const addPassage = () => {
    const key = nextKey.current++;
    setForm((prev) => ({ ...prev, passages: [...prev.passages, { key, title: '', content: '', source: '' }] }));
    goTo(key, 'title');
  };
  const deletePassage = (passage: PassageDraft, range: string | null) => {
    const question = range
      ? `Xóa bài đọc này? Các câu hỏi của nó (${range}) vẫn được giữ.`
      : passage.content.trim() && 'Xóa bài đọc này?';
    if (question && !window.confirm(question)) return;
    setForm((prev) => ({
      ...prev,
      passages: prev.passages.filter((p) => p.key !== passage.key),
      questions: prev.questions.map((d) => (d.passageKey === passage.key ? { ...d, passageKey: null } : d)),
    }));
    goTo((form.questions.find((d) => d.passageKey === passage.key) ?? form.questions[form.questions.length - 1]).key);
  };

  const written = form.questions.filter((d) => !isBlank(d));
  const addMany = (added: QuestionDraft[], changes: (prev: QuizForm) => Partial<QuizForm> = () => ({})) =>
    setForm((prev) => ({
      ...prev,
      ...changes(prev),
      questions: [...prev.questions.filter((d) => !isBlank(d)), ...added],
    }));
  const importExam = (exam: ImportedExam) => {
    const passageKeys = exam.passages.map(() => nextKey.current++);
    const added = exam.questions.map((q) =>
      toQuestionDraft({ ...q, audioText: null, wordText: null }, nextKey.current++, q.passage === null ? null : passageKeys[q.passage])
    );
    addMany(added, (prev) => ({
      passages: [
        ...prev.passages,
        ...exam.passages.map(({ title, content, source }, index) => ({ key: passageKeys[index], title, content, source })),
      ],
      issues: [
        ...prev.issues,
        ...added.flatMap(({ key }, index) => exam.questions[index].issues.map((reason) => ({ key, reason }))),
      ],
    }));
    setImported({ id: nextKey.current++, addedCount: added.length });
  };

  const getKey = () => nextKey.current++;
  /** `item`: where it was asked for from. */
  const startMix = (
    input: Omit<QuizMixInput, 'avoid' | 'exceptLessonId'>,
    item: QuizItem,
    onMixed: (mixed: QuizMix) => void
  ) => {
    if (mixTarget.current || isPending) return;
    mixTarget.current = { item, field: 'mix-notice' };
    setMixNotice(null);
    mix.mutate(
      { ...input, exceptLessonId: owner.isHomework ? null : owner.id, avoid: toAvoid(form, taken, swapped) },
      {
        onSuccess: onMixed,
        onError: (failure) =>
          setMixNotice({
            item,
            tone: 'danger',
            text: getUserErrorMessage(failure, 'Không lấy được câu. Vui lòng thử lại.', 'Không tìm thấy khóa học này nữa.'),
          }),
        onSettled: () => setMixEnds((count) => count + 1),
      }
    );
  };
  const takeMix = ({ picks, names, types, prefersMissed, isShuffled, chapterOf }: MixWish) =>
    startMix(
      { picks, types, prefersMissed, isShuffled, passageRoom: MAX_PASSAGES - form.passages.length },
      'settings',
      (mixed) => {
        const takeId = getKey();
        const added = toTaken(
          mixed,
          (lessonId) => ({
            takeId,
            types,
            prefersMissed,
            pick: picks.find((p) => p.lessonId === lessonId || (p.chapterId && p.chapterId === chapterOf(lessonId))) ?? { lessonId, count: 1 },
          }),
          getKey
        );
        // Nothing came: the blank question stays as well.
        if (added.questions.length > 0) addMany(added.questions, (prev) => ({ passages: [...prev.passages, ...added.passages] }));
        setTaken((prev) => [...prev, ...added.units]);
        setTakes((prev) => [
          ...prev,
          { id: takeId, rows: mixed.picks.map((pick, index) => ({ ...pick, name: names[index], wantedCount: picks[index].count })) },
        ]);
        mixTarget.current = { item: 'settings', field: 'mix-result' };
      }
    );
  const undoable = taken.filter((unit) => countLeft(form, unit) > 0);
  const lastTakeId = undoable.length > 0 ? Math.max(...undoable.map(({ takeId }) => takeId)) : null;
  const lastTaken = undoable.filter(({ takeId }) => takeId === lastTakeId);
  const undoTake = () => {
    const loss = describeLoss(form, lastTaken);
    if (loss && !window.confirm(`Bỏ lượt vừa lấy? Sẽ mất cả ${loss}.`)) return;
    setForm((prev) => replaceUnits(prev, lastTaken, { passages: [], questions: [] }, getKey));
    setTaken((prev) => prev.filter(({ takeId }) => takeId !== lastTakeId));
    setTakes((prev) => prev.filter(({ id }) => id < lastTakeId!));
    setMixNotice(null);
    setTarget({ field: 'mix-take' });
  };
  const swapUnit = (unit: TakenUnit, item: number) => {
    const loss = describeLoss(form, [unit]);
    if (loss && !window.confirm(`Đổi ${swapTarget(form, unit)}? Sẽ mất ${loss}.`)) return;
    const oldCount = countLeft(form, unit);
    const { types, prefersMissed, pick, takeId } = unit;
    const leavingPassages = form.passages.filter(({ key }) => key === unit.passageKey).length;
    startMix(
      {
        picks: [{ ...pick, count: oldCount }], types, prefersMissed, isShuffled: false,
        passageRoom: MAX_PASSAGES - form.passages.length + leavingPassages,
      },
      item,
      (mixed) => {
        if (mixed.questions.length === 0) {
          const where = pick.lessonId ? 'bài' : 'chương';
          setMixNotice({
            item,
            tone: 'warning',
            text: mixed.picks[0].shortfall === 'WholePassages'
              ? `Ở ${where} này chỉ còn bài đọc có nhiều câu hơn, nên không đổi được.`
              : `Ở ${where} này không còn câu nào khác để đổi.`,
          });
          return;
        }
        const added = toTaken(mixed, () => ({ takeId, types, prefersMissed, pick }), getKey);
        setForm((prev) => replaceUnits(prev, [unit], added, getKey));
        setTaken((prev) => [...prev.filter((other) => other !== unit), ...added.units]);
        setSwapped((prev) => [...prev, unit.original]);
        const newItem = added.questions[0].key;
        setMixNotice({
          item: newItem,
          tone: 'success',
          text: oldCount === 1 ? 'Đã đổi sang câu này.' : `Đã đổi ${oldCount} câu của bài đọc cũ thành ${added.questions.length} câu mới.`,
        });
        select(newItem);
        mixTarget.current = { item: newItem, field: 'mix-notice' };
      }
    );
  };

  const step = (offset: 1 | -1) => {
    const next = order[order.indexOf(selected) + offset];
    if (next === undefined) return;
    select(next);
    setIsStepped(true);
  };

  const renderItem = () => {
    const problemsHere = problems.filter(({ item }) => item === selected);
    const index = form.questions.findIndex((d) => d.key === selected);
    const question = form.questions[index];
    if (question) {
      const unit = findUnit(taken, question.key);
      const target = unit && swapTarget(form, unit);
      return (
        <QuizQuestionEditor
          key={question.key}
          draft={question}
          number={index + 1}
          passages={passages}
          problems={problemsHere}
          remarks={reviewItems.filter(({ key }) => key === question.key).map(({ reason }) => reason)}
          canMoveUp={moveQuestion(form.questions, question.key, -1) !== form.questions}
          canMoveDown={moveQuestion(form.questions, question.key, 1) !== form.questions}
          canDelete={form.questions.length > 1}
          language={language}
          hasNoLanguage={hasNoLanguage}
          pictures={pictures}
          hasFormulaBar={hasFormulaBar}
          notice={
            mixNotice?.item === question.key && (
              <StatusText
                tone={mixNotice.tone}
                role={mixNotice.tone === 'danger' ? 'alert' : 'status'}
                data-field="mix-notice"
                tabIndex={-1}
              >
                {mixNotice.text}
              </StatusText>
            )
          }
          swapLabel={unit && (mix.isPending ? 'Đang tìm câu khác...' : target === 'câu này' ? 'Đổi câu khác' : `Đổi ${target}`)}
          onSwap={() => swapUnit(unit!, question.key)}
          onChange={(changes) => update((prev) => prev.map((d) => (d.key === question.key ? { ...d, ...changes } : d)))}
          onAssign={(passageKey) => update((prev) => assignPassage(prev, question.key, passageKey))}
          onMove={(offset) => {
            update((prev) => moveQuestion(prev, question.key, offset));
            // At the end of its way the button is locked, and the heading takes the focus.
            setTarget({ field: offset < 0 ? 'move-up' : 'move-down' });
          }}
          onDelete={() => {
            if (hasText(question) && !window.confirm(`Xóa câu ${index + 1}? Nội dung đã soạn của câu này sẽ mất.`)) return;
            goToNeighbour(question.key);
            update((prev) => prev.filter((d) => d.key !== question.key));
          }}
        />
      );
    }
    const passage = passages.find((p) => p.key === selected);
    if (!passage) return null;
    const group = quizGroups(form).find((g) => g.passage === passage);
    const range = group ? questionRange(group.start, group.items.length) : null;
    return (
      <QuizPassageEditor
        key={passage.key}
        passage={passage}
        number={passages.indexOf(passage) + 1}
        range={range}
        problems={problemsHere}
        canMoveUp={movePassage(form.questions, passage.key, -1) !== form.questions}
        canMoveDown={movePassage(form.questions, passage.key, 1) !== form.questions}
        canAddQuestion={form.questions.length < MAX_QUESTIONS}
        language={language}
        pictures={pictures}
        hasFormulaBar={hasFormulaBar}
        onChange={(changes) => updatePassage(passage.key, changes)}
        onMove={(offset) => {
          update((prev) => movePassage(prev, passage.key, offset));
          setTarget({ field: offset < 0 ? 'move-up' : 'move-down' });
        }}
        onDelete={() => deletePassage(passage, range)}
        onAddQuestion={() => addQuestion(passage.key)}
      />
    );
  };

  return (
    <>
      {/* Always in reach: saving must not need a way back to the top of a long question. */}
      <header ref={headerRef} className="sticky top-[calc(var(--notice-height)+var(--header-height))] z-20 shrink-0 space-y-1 border-b border-line bg-page px-4 py-1 sm:px-6 md:space-y-2 md:py-2">
        <div className="flex items-center gap-2">
          <h1 className="min-w-0 flex-1">
            <span className="sr-only text-xs text-ink-muted md:not-sr-only md:block">{owner.isHomework ? 'Đề bài về nhà' : quiz ? 'Sửa quiz' : 'Tạo quiz'}</span>{' '}
            <span className="block truncate font-bold text-ink" title={owner.title}>{owner.title}</span>
          </h1>
          <Button
            variant="outline"
            className="h-11 md:h-9"
            disabled={isSaving}
            onClick={() => {
              const isLosing = isChanged || hasPendingImport;
              if (isLosing && !window.confirm('Bỏ phần vừa soạn? Bản nháp trên máy cũng bị xóa.')) return;
              draft.remove();
              release();
              navigate(ownerLink, { replace: true, state: FROM_QUIZ });
            }}
          >
            Hủy
          </Button>
          <Button ref={saveRef} className="h-11 md:h-9" disabled={isPending || isOutdated || pictures.isBlocking} onClick={submit}>
            {save.isPending ? 'Đang lưu...' : owner.isHomework ? 'Lưu đề' : 'Lưu quiz'}
          </Button>
        </div>
        <div className="max-h-[30dvh] space-y-2 overflow-y-auto empty:hidden">
          <PictureNotices pictures={pictures} text={text} />
          {isOutdated && (
            <StatusText tone="warning" role="status">
              Bản nháp này soạn từ bản cũ của quiz nên không lưu được. Hãy chép phần cần giữ ra ngoài, rồi bấm "Hủy" và mở
              lại quiz để sửa trên bản mới.
            </StatusText>
          )}
          {!draft.isKept && (
            <StatusText tone="warning" role="status">
              Trình duyệt không giữ được bản nháp (bộ nhớ bị chặn hoặc đã đầy). Hãy lưu trước khi rời trang.
            </StatusText>
          )}
          {isImportForgotten && hasPendingImport && (
            <StatusText tone="danger" role="alert">
              Chưa lưu: khung "Nhập từ Word, Excel" còn file chưa đưa vào bản nháp. Hãy đưa các câu vào bản nháp, hoặc bấm "Bỏ
              file này".
            </StatusText>
          )}
          {isIncomplete && (
            <StatusText tone="danger" role="alert">
              Đã lưu câu hỏi, nhưng bài đọc và giới hạn thời gian chưa được lưu vì máy chủ còn chạy bản cũ. Hãy giữ trang này
              và bấm lưu lại sau ít phút.
            </StatusText>
          )}
          {obstacles.length > 0 && (
            <StatusText tone="danger" role="alert">
              {problems.length > 0 && <p className="font-semibold">Chưa lưu: còn {problems.length} chỗ cần sửa.</p>}
              <ul className="space-y-1">
                {obstacles.map(({ item, field, message }, index) => {
                  const name = nameOf(item);
                  const canOpen = name !== null || item === 'settings';
                  const text = name ? `${name}: ${message}` : message;
                  return (
                    <li key={index}>
                      {canOpen ? (
                        <button
                          type="button"
                          onClick={() => goTo(item!, field)}
                          className="min-h-11 text-left underline underline-offset-2 focus-visible:-outline-offset-2 md:min-h-0"
                        >
                          {text}
                        </button>
                      ) : (
                        text
                      )}
                    </li>
                  );
                })}
              </ul>
            </StatusText>
          )}
        </div>
      </header>

      <SplitView
        listLabel="Danh sách câu"
        list={
          <div ref={listRef}>
            <QuizQuestionList
              form={form}
              selected={selected}
              flagOf={(item) =>
                obstacles.some((obstacle) => obstacle.item === item)
                  ? 'problem'
                  : reviewItems.some(({ key }) => key === item)
                    ? 'review'
                    : null
              }
              knowsPassages={knowsPassages}
              isLocked={isPending}
              language={language}
              onSelect={select}
              onAddQuestion={() => addQuestion()}
              onAddPassage={addPassage}
            />
          </div>
        }
        contentLabel="Phần đang soạn"
        contentKey={String(selected)}
        isContentOpen={!isListShown}
        content={
          <div className="space-y-2 px-4 py-2 sm:px-6 md:space-y-4 md:py-3">
            <Toolbar
              canGoBack={order.indexOf(selected) > 0}
              canGoOn={order.indexOf(selected) < order.length - 1}
              canAdd={!isPending && form.questions.length < MAX_QUESTIONS}
              onStep={step}
              onAdd={() => addQuestion()}
              onShowList={() => setIsListShown(true)}
              onPreview={() => setIsPreviewing(true)}
            />
            <p role="status" className="sr-only">{isStepped && (nameOf(selected) ?? 'Thông tin chung')}</p>
            <fieldset ref={editorRef} disabled={isPending} className="min-w-0">
              {/* Never taken down: a file that waits in here would be lost. */}
              <div hidden={selected !== 'settings'}>
                <QuizSettings
                  form={form}
                  problems={problems.filter(({ item }) => item === 'settings')}
                  knowsPassages={knowsPassages}
                  onChange={(changes) => setForm((prev) => ({ ...prev, ...changes }))}
                  onDelete={
                    quiz && !owner.isHomework
                      ? () => {
                          if (!window.confirm(DELETE_QUESTION)) return;
                          save.reset();
                          remove.mutate(undefined, { onSuccess: leave });
                        }
                      : undefined
                  }
                  isDeleteLocked={isOutdated}
                >
                  {/* Closed, they are two buttons side by side. */}
                  <div data-field="import" tabIndex={-1} className="flex flex-wrap gap-3 rounded-xl [&>section]:w-full">
                    {/* It works from the words of the lesson. */}
                    {!owner.isHomework && (
                      <QuizGeneratorPanel
                        lessonId={owner.id}
                        isHiddenWithoutWords={hasNoLanguage}
                        existing={toQuestionInputs(written, null)}
                        room={MAX_QUESTIONS - written.length}
                        onGenerate={(questions) => addMany(questions.map((q) => toQuestionDraft(q, nextKey.current++)))}
                      />
                    )}
                    <QuizMixPanel
                      courseId={courseId}
                      exceptLessonId={owner.isHomework ? undefined : owner.id}
                      isOpenAtFirst={isMixing}
                      writtenCount={written.length}
                      passageRoom={knowsPassages ? MAX_PASSAGES - form.passages.length : 0}
                      isTaking={mix.isPending}
                      error={mixNotice?.item === 'settings' ? mixNotice.text : null}
                      result={takes.at(-1)?.rows ?? null}
                      undoCount={lastTaken.reduce((sum, unit) => sum + countLeft(form, unit), 0)}
                      onTake={takeMix}
                      onUndo={undoTake}
                    />
                    <ExamImportPanel
                      language={language}
                      questionRoom={MAX_QUESTIONS - written.length}
                      passageRoom={MAX_PASSAGES - form.passages.length}
                      knowsPassages={knowsPassages}
                      onPendingChange={setHasPendingImport}
                      onImport={importExam}
                    />
                  </div>
                  {(imported || reviewItems.length > 0) && (
                    <ExamReview
                      key={imported?.id}
                      addedCount={imported?.addedCount ?? null}
                      items={reviewItems}
                      onOpen={goTo}
                      onDismiss={(reason) =>
                        setForm((prev) => ({ ...prev, issues: prev.issues.filter((issue) => issue.reason !== reason) }))
                      }
                    />
                  )}
                </QuizSettings>
              </div>
              {selected !== 'settings' && renderItem()}
            </fieldset>
          </div>
        }
        asideLabel="Xem trước"
        isAsideOpen={isPreviewing}
        aside={
          <>
            <div className="px-4 pt-3 sm:px-6 xl:hidden">
              <Button variant="outline" className="h-11 md:h-9" onClick={() => setIsPreviewing(false)}>
                <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Soạn tiếp
              </Button>
            </div>
            <QuizItemPreview form={form} item={selected} language={language} />
          </>
        }
      />
    </>
  );
}

/** Above the open item. It stays when another one opens, and so does the focus on its buttons. */
function Toolbar({
  canGoBack,
  canGoOn,
  canAdd,
  onStep,
  onAdd,
  onShowList,
  onPreview,
}: {
  canGoBack: boolean;
  canGoOn: boolean;
  canAdd: boolean;
  onStep: (offset: 1 | -1) => void;
  onAdd: () => void;
  onShowList: () => void;
  onPreview: () => void;
}) {
  // On a phone all five fit in one row, from 360px on. The two with words share what the icons leave.
  const button = 'h-11 px-1 aria-disabled:opacity-50 md:h-9 md:px-3';
  const icon = 'w-11 shrink-0 md:w-auto';
  return (
    <div className="flex gap-1 md:flex-wrap md:gap-2">
      <Button variant="outline" aria-label="Danh sách câu" className={cn(button, 'flex-1 whitespace-nowrap md:hidden')} onClick={onShowList}>
        Danh sách
      </Button>
      <Button variant="outline" aria-label="Thêm câu" className={cn(button, icon, 'md:hidden')} disabled={!canAdd} onClick={onAdd}>
        <Plus aria-hidden="true" className="h-4 w-4" />
      </Button>
      {/* Not `disabled`: at the last one the keyboard would lose its place. */}
      <Button variant="ghost" aria-label="Mục trước" aria-disabled={!canGoBack} className={cn(button, icon)} onClick={() => onStep(-1)}>
        <ChevronLeft aria-hidden="true" className="h-4 w-4 shrink-0" /> <span className="hidden md:inline">Trước</span>
      </Button>
      <Button variant="ghost" aria-label="Mục sau" aria-disabled={!canGoOn} className={cn(button, icon)} onClick={() => onStep(1)}>
        <span className="hidden md:inline">Sau</span> <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
      </Button>
      <Button variant="outline" className={cn(button, 'flex-1 whitespace-nowrap md:flex-none xl:hidden')} onClick={onPreview}>
        Xem trước
      </Button>
    </div>
  );
}

/** Once the quiz is loaded: asks first when there is a draft from before. */
function QuizEditor({ owner, ownerLink, courseId, isMixing, quiz, language, hasNoLanguage, draftKey, userId }: {
  owner: QuizOwner;
  ownerLink: string;
  courseId: string;
  isMixing: boolean;
  quiz: ManageQuiz | null;
  language: Language | undefined;
  hasNoLanguage: boolean;
  draftKey: string;
  userId: string;
}) {
  const navigate = useNavigate();
  const [server] = useState<DraftStart<QuizForm, QuizBase>>(() => ({ base: toQuizBase(quiz), content: toQuizForm(quiz) }));
  const [start, setStart] = useState(server);
  const [found, setFound] = useState(() => {
    const draft = readQuizFormDraft(userId, owner.id);
    if (!draft || !isSameQuiz(draft.content, server.content)) return draft;
    // It was saved after all, only the answer got lost.
    removeDraft(draftKey);
    return null;
  });

  if (!found) {
    return (
      <QuizForms
        owner={owner}
        ownerLink={ownerLink}
        courseId={courseId}
        isMixing={isMixing}
        quiz={quiz}
        language={language}
        hasNoLanguage={hasNoLanguage}
        draftKey={draftKey}
        start={start}
        isOutdated={!isSameBase(start.base, server.base)}
      />
    );
  }

  const isOutdated = !isSameBase(found.base, server.base);
  const name = owner.isHomework ? 'Đề' : 'Quiz';
  return (
    <div className="p-4 sm:p-6">
      <section aria-label="Bản nháp chưa lưu" className="max-w-xl space-y-3 rounded-xl border border-line bg-surface p-4">
        <h1 className="break-words font-bold text-ink">
          {name}: {owner.title}
        </h1>
        <p className="text-sm text-ink">
          {name} này có bản nháp chưa lưu trên máy này, soạn lúc {formatDateTime(new Date(found.savedAt).toISOString())}, gồm{' '}
          {found.content.questions.length} câu.
        </p>
        {isOutdated && (
          <StatusText tone="warning">
            {name} {quiz ? 'đã được sửa ở nơi khác' : 'đã bị xóa ở nơi khác'} sau khi bạn soạn nháp. Bạn mở bản nháp ra để
            chép lại được, nhưng không lưu đè lên được.
          </StatusText>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            autoFocus
            className="h-11 md:h-9"
            onClick={() => {
              setStart(found);
              setFound(null);
            }}
          >
            {isOutdated ? 'Xem bản nháp' : 'Soạn tiếp'}
          </Button>
          <Button
            variant="outline"
            className="h-11 md:h-9"
            onClick={() => {
              removeDraft(draftKey);
              setFound(null);
            }}
          >
            Bỏ
          </Button>
          <Button variant="ghost" className="h-11 md:h-9" onClick={() => navigate(ownerLink, { replace: true, state: FROM_QUIZ })}>
            Để sau
          </Button>
        </div>
      </section>
    </div>
  );
}

/** With `lessonId`, the quiz of that lesson; with `assignmentId`, the questions of that homework. */
function QuizLoader({ courseId, ownerId, lessonId, assignmentId }: {
  courseId: string;
  /** See `QuizOwner.id`. */
  ownerId: string;
  lessonId?: string;
  assignmentId?: string;
}) {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { languages } = useManage();
  // Of the moment the page was opened: from then on, who is logged in changes nothing here.
  const [userId] = useState(() => user!.id);

  const courseOptions = {
    queryKey: ['manage-course-detail', courseId],
    queryFn: () => apiClient.getManageCourseDetail(courseId),
  };
  const courseQuery = useQuery(courseOptions);
  const assignmentOptions = {
    queryKey: ['manage-assignment', assignmentId],
    queryFn: () => apiClient.getAssignment(assignmentId!),
  };
  const assignmentQuery = useQuery({ ...assignmentOptions, enabled: assignmentId !== undefined });

  // A save that goes on from before this page was left. Its version is the one to start from.
  const isSaving = useIsMutating({ mutationKey: changeKey(ownerId) }) > 0;
  const [isReady, setIsReady] = useState(!isSaving);
  if (!isReady && !isSaving) setIsReady(true);
  // Loaded once per opening: a background reload must not replace what is being typed.
  const quizQuery = useQuery({
    queryKey: ['manage-quiz', ownerId],
    queryFn: async () => {
      const quiz = await (assignmentId ? apiClient.getAssignmentQuiz(assignmentId) : apiClient.getManageQuiz(lessonId!));
      // The API says the same when the lesson or the homework is gone, and what is known of it may be from before that.
      if (!quiz) {
        const fresh = { staleTime: 0, retry: false };
        if (assignmentId) await queryClient.fetchQuery({ ...assignmentOptions, ...fresh });
        else await queryClient.fetchQuery({ ...courseOptions, ...fresh });
      }
      return quiz;
    },
    enabled: isReady,
    staleTime: Infinity,
    gcTime: 0,
  });

  const isLost = [courseQuery, assignmentQuery, quizQuery].some(({ error }) => isAccessLost(error));
  const found = assignmentId
    ? assignmentQuery.data
    : courseQuery.data?.chapters.flatMap((c) => c.lessons).find((l) => l.id === lessonId);
  // The course says which language it is.
  const owner: QuizOwner | undefined =
    isLost || !found || !courseQuery.data
      ? undefined
      : {
          id: ownerId,
          title: found.title,
          isHomework: assignmentId !== undefined,
          save: (input) => (assignmentId ? apiClient.saveAssignmentQuiz(assignmentId, input) : apiClient.saveQuiz(ownerId, input)),
        };
  // From then on the editor stays, whatever happens to the course: what was typed must not vanish with it.
  const [opened, setOpened] = useState<{ owner: QuizOwner; quiz: ManageQuiz | null } | null>(null);
  if (!opened && owner && quizQuery.data !== undefined) setOpened({ owner, quiz: quizQuery.data });

  const ownerLink = assignmentId
    ? homeworkLink(courseId, assignmentId)
    : `/manage/courses/${courseId}?lesson=${lessonId}&tab=quiz`;
  if (opened) {
    return (
      <QuizEditor
        owner={opened.owner}
        ownerLink={ownerLink}
        courseId={courseId}
        isMixing={searchParams.has(MIX_PARAM)}
        quiz={opened.quiz}
        language={languages.find((l) => l.code === courseQuery.data?.languageCode)}
        hasNoLanguage={courseQuery.data?.languageCode === null}
        draftKey={quizFormDraftKey(userId, ownerId)}
        userId={userId}
      />
    );
  }

  const [backLink, backLabel] = isLost
    ? ['/manage/courses', 'Tất cả khóa học']
    : owner
      ? [ownerLink, assignmentId ? 'Về trang của bài' : 'Về bài học']
      : [`/manage/courses/${courseId}`, 'Về khóa học'];
  return (
    <div className="space-y-3 p-4 sm:p-6">
      <Link to={backLink} replace className={buttonClass('ghost', 'lg', '-ml-3 px-3')}>
        <ArrowLeft aria-hidden="true" className="h-4 w-4" /> {backLabel}
      </Link>
      <h1 className="break-words text-xl font-bold text-ink">{owner ? `Quiz: ${owner.title}` : 'Quiz'}</h1>
      {!isReady ? (
        <p role="status" className="text-sm text-ink-muted">Đang đợi lần lưu trước xong...</p>
      ) : !shownData(courseQuery) ? (
        <QueryStatus
          query={courseQuery}
          loading="Đang tải khóa học..."
          fallback="Không tải được khóa học."
          notFound="Không tìm thấy khóa học."
        />
      ) : assignmentId && !shownData(assignmentQuery) ? (
        <QueryStatus
          query={assignmentQuery}
          loading="Đang tải bài tập..."
          fallback="Không tải được bài tập."
          notFound="Bài tập này không còn, có thể đã được thu hồi."
        />
      ) : owner || isLost || quizQuery.isPending ? (
        <QueryStatus query={quizQuery} loading="Đang tải quiz..." fallback="Không tải được quiz." />
      ) : courseQuery.isFetching ? (
        <p role="status" className="text-sm text-ink-muted">Đang tải khóa học...</p>
      ) : (
        <StatusText tone="warning" role="status">Không tìm thấy bài học này trong khóa. Có thể đã bị xóa.</StatusText>
      )}
    </div>
  );
}

/** Edits the whole quiz of one lesson, or the questions of homework, on a page of its own. */
export function QuizEditorPage() {
  const { courseId, lessonId, assignmentId } = useParams();
  const ownerId = assignmentId ? assignmentQuizId(assignmentId) : lessonId!;
  return (
    <div className="md:flex md:min-h-0 md:flex-1 md:flex-col">
      <QuizLoader key={ownerId} courseId={courseId!} ownerId={ownerId} lessonId={lessonId} assignmentId={assignmentId} />
    </div>
  );
}
