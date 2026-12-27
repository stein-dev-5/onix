import { useState, type ChangeEvent } from 'react';
import { api, type ImportResult, type Lesson } from '../api';
import { ErrorBox } from '../ui';

export function LessonImport({ onImported }: { onImported: () => void }) {
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      if (file.size > 900000) throw new Error('Размер файла не должен превышать 900 КБ');
      const input = JSON.parse(await file.text()) as unknown;
      if (!Array.isArray(input)) throw new Error('В файле должен быть JSON-массив материалов');
      const imported = await api.importLessons(input as Lesson[]);
      setResult(imported);
      if (imported.imported) onImported();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  }
  return (
    <section className="glass card stack">
      <h2>Импорт материалов</h2>
      <p className="muted">JSON-массив до 1000 записей. При любой ошибке загрузка отменяется целиком.</p>
      <details>
        <summary>Формат файла</summary>
        <pre style={{ whiteSpace: 'pre-wrap' }}>
          {JSON.stringify(
            [
              {
                id: 'lesson-unique',
                title: 'Название',
                author: 'Имя автора',
                category: 'psychology',
                durationMin: 10,
                videoUrl: 'https://example.com/video.mp4',
                cover: ['#866352', '#F3EFE9'],
                description: 'Описание',
              },
            ],
            null,
            2,
          )}
        </pre>
      </details>
      <input
        type="file"
        accept="application/json,.json"
        disabled={busy}
        onChange={upload}
        aria-label="Импортировать JSON"
      />
      <ErrorBox error={error} />
      {result && (
        <p>
          Загружено: {result.imported}. Ошибок: {result.rejected.length}.
        </p>
      )}
      {result?.rejected.map((rejection, index) => (
        <p key={index}>
          Строка {rejection.row}: {rejection.reason}
        </p>
      ))}
    </section>
  );
}
