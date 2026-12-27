import { useState, type FormEvent } from 'react';
import { api, downloadAnalytics, type AnalyticsDocument, type AnalyticsParameters } from '../api';
import { CATEGORY } from '../format';
import { ErrorBox, Spinner } from '../ui';
import { useLoad } from '../useLoad';

export function AnalyticsPage() {
  const { data: definitions, error } = useLoad(() => api.analyticsDefinitions(), []);
  const [kind, setKind] = useState('calls');
  const [parameters, setParameters] = useState<AnalyticsParameters>(() => ({
    from: new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
    until: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    category: '',
  }));
  const [document, setDocument] = useState<AnalyticsDocument | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  async function generate(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setActionError(null);
    try {
      setDocument(await api.analytics(kind, parameters));
    } catch (failure) {
      setActionError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function download(format: 'json' | 'csv') {
    setActionError(null);
    try {
      await downloadAnalytics(kind, parameters, format);
    } catch (failure) {
      setActionError((failure as Error).message);
    }
  }
  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Отчёты и резервные копии</h1>
          <p className="muted">Финансы, консультации и обращения. Суммы в копейках, даты в UTC.</p>
        </div>
      </div>
      <ErrorBox error={error ?? actionError} />
      <form className="glass card stack" onSubmit={generate}>
        <label className="field">
          <span>Отчёт</span>
          <select
            className="input"
            value={kind}
            onChange={(event) => {
              setKind(event.target.value);
              setDocument(null);
            }}
          >
            {definitions?.map((definition) => (
              <option key={definition.id} value={definition.id}>
                {definition.title}
              </option>
            ))}
          </select>
        </label>
        <AnalyticsFilters
          parameters={parameters}
          onChange={(value) => {
            setParameters(value);
            setDocument(null);
          }}
        />
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button className="btn primary" disabled={busy || !definitions}>
            Сформировать
          </button>
          <button className="btn" type="button" disabled={!document || busy} onClick={() => download('csv')}>
            Скачать CSV
          </button>
          <button className="btn" type="button" disabled={!document || busy} onClick={() => download('json')}>
            Скачать JSON
          </button>
        </div>
      </form>
      {busy ? <Spinner /> : document && <AnalyticsResult document={document} />}
      <BackupControls />
    </div>
  );
}

function AnalyticsFilters({
  parameters,
  onChange,
}: {
  parameters: AnalyticsParameters;
  onChange: (value: AnalyticsParameters) => void;
}) {
  return (
    <div className="row" style={{ flexWrap: 'wrap' }}>
      <label className="field">
        <span>С даты</span>
        <input
          className="input"
          type="date"
          required
          value={parameters.from}
          onChange={(event) => onChange({ ...parameters, from: event.target.value })}
        />
      </label>
      <label className="field">
        <span>До даты, не включая</span>
        <input
          className="input"
          type="date"
          required
          value={parameters.until}
          onChange={(event) => onChange({ ...parameters, until: event.target.value })}
        />
      </label>
      <label className="field">
        <span>Категория специалиста</span>
        <select
          className="input"
          value={parameters.category}
          onChange={(event) => onChange({ ...parameters, category: event.target.value })}
        >
          <option value="">Все категории</option>
          {Object.entries(CATEGORY).map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function AnalyticsResult({ document }: { document: AnalyticsDocument }) {
  return (
    <section className="glass card stack">
      <h2>{document.title}</h2>
      <p className="muted">
        {document.generatedBy}, {new Date(document.generatedAt).toLocaleString('ru-RU')}
      </p>
      {document.truncated && <p>Показаны первые 5000 строк. Сократите период.</p>}
      <div style={{ overflowX: 'auto' }}>
        <table className="table">
          <thead>
            <tr>
              {document.columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {document.rows.map((row, index) => (
              <AnalyticsRow key={index} row={row} columns={document.columns} />
            ))}
          </tbody>
        </table>
      </div>
      {document.rows.length === 0 && <p className="muted">За выбранный период данных нет.</p>}
    </section>
  );
}

function AnalyticsRow({ row, columns }: { row: Record<string, unknown>; columns: string[] }) {
  return (
    <tr>
      {columns.map((column) => (
        <td key={column}>{String(row[column] ?? '—')}</td>
      ))}
    </tr>
  );
}

function BackupControls() {
  const { data, error, reload } = useLoad(() => api.backups(), [], 30000);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  async function create() {
    setBusy(true);
    setActionError(null);
    try {
      await api.createBackup();
      reload();
    } catch (failure) {
      setActionError((failure as Error).message);
      reload();
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="glass card stack">
      <h2>Резервные копии базы</h2>
      <p className="muted">
        Ежедневно и по запросу. Копии передаются на отдельный сервер по SSH и хранятся семь дней.
      </p>
      <ErrorBox error={error ?? actionError} />
      <button
        className="btn"
        style={{ alignSelf: 'flex-start' }}
        disabled={busy || !data?.enabled}
        onClick={create}
      >
        {busy ? 'Создаётся копия…' : 'Создать резервную копию'}
      </button>
      {data && !data.enabled && <p className="muted">Резервное копирование ещё не настроено на сервере.</p>}
      <div className="stack">
        {data?.entries
          .slice()
          .reverse()
          .map((entry, index) => (
            <div key={index} className="row" style={{ flexWrap: 'wrap' }}>
              <span>{new Date(entry.at).toLocaleString('ru-RU')}</span>
              <strong>{entry.status === 'success' ? 'Копия сохранена' : 'Ошибка копирования'}</strong>
              <span className="muted">{entry.filename ?? entry.error}</span>
              {entry.remoteVerified && <span>На удалённом сервере проверена</span>}
            </div>
          ))}
      </div>
    </section>
  );
}
