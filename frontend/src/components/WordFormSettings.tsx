// LỊCH SỬ THAY ĐỔI
// 2026-12-26: tạo file, chọn dạng chữ trong hồ sơ

import { useMutation, useQuery } from '@tanstack/react-query';
import { Languages } from 'lucide-react';
import { ApiError, apiClient, getUserErrorMessage } from '@/api/client';
import { QueryStatus, shownData } from '@/components/QueryStatus';
import { StatusText } from '@/components/StatusText';
import { Card } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { wordFormNames } from '@/lib/wordForms';
import type { Language, WordForm } from '@/types/api';

function WordFormChoice({ language, names, saved }: {
  language: Language;
  names: { text: string; textAlt: string };
  saved: WordForm;
}) {
  const { updateUser } = useAuth();
  const save = useMutation({
    mutationFn: (form: WordForm) => apiClient.setWordForm(language.code, form),
    // One at a time, in the order they were chosen: arrow keys pass through every option on the way.
    scope: { id: 'word-forms' },
    onSuccess: (user) => updateUser(user),
    onError: async (error) => {
      // Refused, so nothing changed. After any other error only the server knows which choice it has.
      if (error instanceof ApiError && error.status < 500) return;
      await apiClient.me().then(updateUser, () => undefined);
    },
  });
  const shown = save.isPending ? save.variables : saved;
  const options: { form: WordForm; label: string }[] = [
    { form: 'Both', label: 'Cả hai' },
    { form: 'Text', label: names.text },
    { form: 'TextAlt', label: names.textAlt },
  ];

  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-sm font-semibold text-ink">{language.name}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {options.map(({ form, label }) => (
          <label
            key={form}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-line p-3 text-sm font-medium text-ink has-[:checked]:border-accent-text has-[:checked]:bg-accent-soft"
          >
            {/* Never disabled while saving: that would take the focus away from the keyboard. */}
            <input
              type="radio"
              name={`word-form-${language.code}`}
              className="shrink-0"
              checked={shown === form}
              onChange={() => save.mutate(form)}
            />
            {label}
          </label>
        ))}
      </div>
      <div role="status" className="min-h-5 text-sm text-ink-muted">
        {save.isPending && 'Đang lưu...'}
        {save.isSuccess && <StatusText tone="success">Đã lưu.</StatusText>}
      </div>
      {save.error && (
        <StatusText tone="danger" role="alert">
          {getUserErrorMessage(save.error, 'Không lưu được dạng chữ. Vui lòng thử lại.')}
        </StatusText>
      )}
    </fieldset>
  );
}

/** Which written form of the words to show, for every language that has two. Hidden with an API older than this. */
export function WordFormSettings() {
  const { user } = useAuth();
  const wordForms = user?.wordForms;
  const query = useQuery({
    queryKey: ['languages'],
    queryFn: () => apiClient.getLanguages(),
    enabled: Boolean(wordForms),
  });
  const languages = shownData(query);
  const choices = languages?.flatMap((language) => {
    const names = wordFormNames(language);
    return names ? [{ language, names }] : [];
  });
  if (!wordForms || choices?.length === 0) return null;

  return (
    <section aria-labelledby="word-forms-heading">
      <Card className="p-6 space-y-4">
        <div className="space-y-1">
          <h2 id="word-forms-heading" className="flex items-center gap-2 text-lg font-bold text-ink">
            <Languages className="w-5 h-5 text-accent-text" />
            Dạng chữ
          </h2>
          <p className="text-sm text-ink-soft">
            Áp dụng cho thẻ ôn tập và bảng từ vựng của bài học. Từ chỉ có một dạng chữ thì vẫn hiện dạng đó.
          </p>
          <p className="text-sm text-ink-soft">
            Quiz, câu ví dụ và nội dung bài giữ nguyên chữ người soạn đã viết.
          </p>
        </div>
        <QueryStatus query={query} loading="Đang tải lựa chọn..." fallback="Không tải được lựa chọn dạng chữ." />
        {choices?.map(({ language, names }) => (
          <WordFormChoice
            key={language.code}
            language={language}
            names={names}
            saved={wordForms[language.code] ?? 'Both'}
          />
        ))}
      </Card>
    </section>
  );
}
