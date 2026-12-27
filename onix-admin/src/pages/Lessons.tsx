import { useState, type FormEvent } from 'react';
import { api, type Lesson } from '../api';
import { LessonImport } from './LessonImport';
import { CATEGORY } from '../format';
import { ErrorBox, Modal, Spinner } from '../ui';
import { useLoad } from '../useLoad';
export function LessonsPage() {
  const { data, error, reload } = useLoad(() => api.lessons(), []);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Lesson | null>(null);
  const [removing, setRemoving] = useState<Lesson | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api.deleteLesson(removing.id);
      setRemoving(null);
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Видеоуроки</h1>
          <div className="muted">Каталог видеоматериалов</div>
        </div>
        <button className="btn primary" onClick={() => setAdding(true)}>
          + Добавить урок
        </button>
      </div>
      <LessonImport onImported={reload} />
      <ErrorBox error={error} />
      {!data ? (
        <Spinner />
      ) : (
        <div
          className="grid"
          style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))' }}
        >
          {data.map((l) => (
            <article key={l.id} className="glass" style={{ overflow: 'hidden' }}>
              <div
                style={{
                  height: 110,
                  background: `linear-gradient(135deg, ${l.cover[0]}, ${l.cover[1]})`,
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <span style={{ fontSize: 28 }}>▶</span>
              </div>
              <div className="card stack" style={{ gap: 6 }}>
                <div className="faint">
                  {CATEGORY[l.category] ?? l.category} · {l.durationMin} мин
                </div>
                <h3>{l.title}</h3>
                <div className="muted">{l.author}</div>
                <div className="row" style={{ marginTop: 6 }}>
                  <a className="btn small" href={l.videoUrl} target="_blank" rel="noreferrer">
                    Смотреть
                  </a>
                  <button className="btn small" onClick={() => setEditing(l)}>
                    Редактировать
                  </button>
                  <button className="btn small ghost" onClick={() => setRemoving(l)}>
                    Удалить
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {adding || editing ? (
        <AddLesson
          initial={editing ?? undefined}
          onClose={() => {
            setAdding(false);
            setEditing(null);
          }}
          onDone={() => {
            setAdding(false);
            setEditing(null);
            reload();
          }}
        />
      ) : null}
      {removing ? (
        <Modal title="Удалить урок?" onClose={() => setRemoving(null)}>
          <div className="muted">«{removing.title}» исчезнет из приложения.</div>
          <ErrorBox error={actionError} />
          <button className="btn danger" disabled={busy} onClick={remove}>
            Удалить
          </button>
        </Modal>
      ) : null}
    </>
  );
}
function AddLesson({
  onClose,
  onDone,
  initial,
}: {
  onClose: () => void;
  onDone: () => void;
  initial?: Lesson;
}) {
  const [form, setForm] = useState({
    title: initial?.title ?? '',
    author: initial?.author ?? '',
    category: initial?.category ?? 'psychology',
    durationMin: String(initial?.durationMin ?? 10),
    videoUrl: initial?.videoUrl ?? '',
    description: initial?.description ?? '',
    from: initial?.cover[0] ?? '#866352',
    to: initial?.cover[1] ?? '#F3EFE9',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set =
    (k: keyof typeof form) =>
    (e: {
      target: {
        value: string;
      };
    }) =>
      setForm({ ...form, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const save = initial
        ? (lesson: Omit<Lesson, 'id'>) => api.updateLesson(initial.id, lesson)
        : api.createLesson;
      await save({
        title: form.title.trim(),
        author: form.author.trim(),
        category: form.category,
        durationMin: Number(form.durationMin),
        videoUrl: form.videoUrl.trim(),
        description: form.description.trim(),
        cover: [form.from, form.to],
      });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={initial ? 'Редактировать материал' : 'Новый материал'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label className="field">
          <span>Название</span>
          <input className="input" value={form.title} onChange={set('title')} required />
        </label>
        <div className="row">
          <label className="field" style={{ flex: 1 }}>
            <span>Автор</span>
            <input className="input" value={form.author} onChange={set('author')} required />
          </label>
          <label className="field" style={{ width: 110 }}>
            <span>Минут</span>
            <input
              className="input"
              type="number"
              min={1}
              max={600}
              value={form.durationMin}
              onChange={set('durationMin')}
              required
            />
          </label>
        </div>
        <label className="field">
          <span>Категория</span>
          <select className="input" value={form.category} onChange={set('category')}>
            {Object.entries(CATEGORY).map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Ссылка на видео (https://…mp4 или HLS)</span>
          <input
            className="input"
            value={form.videoUrl}
            onChange={set('videoUrl')}
            placeholder="https://"
            required
          />
        </label>
        <label className="field">
          <span>Описание</span>
          <textarea className="input" value={form.description} onChange={set('description')} />
        </label>
        <div className="row">
          <span className="faint">Обложка</span>
          <input type="color" value={form.from} onChange={set('from')} aria-label="Цвет 1" />
          <input type="color" value={form.to} onChange={set('to')} aria-label="Цвет 2" />
          <div
            style={{
              flex: 1,
              height: 28,
              borderRadius: 8,
              background: `linear-gradient(135deg, ${form.from}, ${form.to})`,
            }}
          />
        </div>
        <ErrorBox error={error} />
        <button className="btn primary" disabled={busy}>
          Добавить
        </button>
      </form>
    </Modal>
  );
}
