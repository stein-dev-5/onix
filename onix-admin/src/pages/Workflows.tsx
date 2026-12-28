import { useState } from 'react';
import { Link } from 'react-router-dom';
import { workflowHTTP as http, getToken, type User } from '../api';
import { money, dateTime } from '../format';
import { useLoad } from '../useLoad';
import { ErrorBox, Spinner, Badge } from '../ui';
import {
  verificationLabels,
  payoutLabels,
  ticketLabels,
  type VerificationDocument,
  type Payout,
  type SupportTicket,
  type TicketInfo,
  type Chat,
  type ChatMessage,
} from '../workflowTypes';
const reasonOf = (e: unknown) => (e instanceof Error ? e.message : 'Не удалось выполнить действие');
export function VerificationsPage() {
  const { data, error, reload } = useLoad(() => http<User[]>('GET', '/admin/verifications'), [], 20000);
  const [selected, setSelected] = useState(() => new URLSearchParams(location.search).get('user') || '');
  const [filter, setFilter] = useState('');
  const rows = (data || []).filter((u) => !filter || u.verificationStatus === filter);
  const id = selected || rows[0]?.id;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Проверка специалистов</h1>
          <p className="muted">Документы доступны только владельцу анкеты и администратору.</p>
        </div>
        <select
          aria-label="Статус проверки"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setSelected('');
          }}
        >
          <option value="pending">На проверке</option>
          <option value="unverified">Без подтверждения</option>
          <option value="draft">Черновики</option>
          <option value="rejected">Нужны исправления</option>
          <option value="approved">Проверенные</option>
          <option value="">Все</option>
        </select>
      </div>
      <ErrorBox error={error} />
      {!data ? (
        <Spinner />
      ) : (
        <div className="workflow-columns">
          <div className="stack">
            {rows.length === 0 && <div className="glass pad muted">В этой очереди пока нет анкет.</div>}
            {rows.map((u) => (
              <button
                className={`glass workflow-select ${id === u.id ? 'selected' : ''}`}
                key={u.id}
                onClick={() => setSelected(u.id)}
              >
                <b>{u.name}</b>
                <span>{u.email}</span>
                <small>{verificationLabels[u.verificationStatus || 'draft']}</small>
              </button>
            ))}
          </div>
          {id && <VerificationDetail key={id} id={id} onChange={reload} />}
        </div>
      )}
    </>
  );
}
function VerificationDetail({ id, onChange }: { id: string; onChange: () => void }) {
  const { data, error, reload } = useLoad(
    () =>
      http<{
        user: User;
        documents: VerificationDocument[];
      }>('GET', `/admin/verifications/${id}`),
    [id],
  );
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function download(doc: VerificationDocument) {
    try {
      const r = await fetch(`/v1/verification/documents/${doc.id}`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!r.ok) throw Error('Не удалось скачать документ');
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      setFailure(reasonOf(e));
    }
  }
  async function decide(status: string) {
    setBusy(true);
    setFailure(null);
    try {
      await http('POST', `/admin/verifications/${id}/review`, { status, note, documentsChecked: checked });
      reload();
      onChange();
      setChecked(false);
    } catch (e) {
      setFailure(reasonOf(e));
    } finally {
      setBusy(false);
    }
  }
  if (!data) return <ErrorBox error={error} />;
  const u = data.user;
  return (
    <section className="glass pad stack">
      <div className="row between">
        <h2>{u.name}</h2>
        <Badge>{verificationLabels[u.verificationStatus || 'draft']}</Badge>
      </div>
      <Link to={`/users/${u.id}`}>Открыть пользователя</Link>
      <p>
        {u.email} · {u.age || '—'} лет · {u.category}
      </p>
      {u.avatarUri && (
        <img
          alt="Фото профиля"
          width="72"
          height="72"
          style={{ borderRadius: 18, objectFit: 'cover' }}
          src={u.avatarUri}
        />
      )}
      {u.voiceUri && (
        <audio
          style={{ width: '100%' }}
          controls
          preload="metadata"
          src={u.voiceUri}
          aria-label="Голосовая визитка"
        />
      )}
      <p className="workflow-body">{u.about}</p>
      <h3>Этап 1 · ИИ-проверка материалов</h3>
      {u.materialCheck ? (
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <Badge>Фото · {u.materialCheck.photo ? 'принято' : 'заменить'}</Badge>
          <Badge>Речь · {u.materialCheck.voice ? 'принято' : 'перезаписать'}</Badge>
          <Badge>Описание · {u.materialCheck.description ? 'принято' : 'исправить'}</Badge>
        </div>
      ) : (
        <p>
          {u.verificationStatus === 'approved'
            ? 'Анкета одобрена до введения ИИ-проверки.'
            : 'Проверка материалов не пройдена.'}
        </p>
      )}
      <h3>Этап 2 · Квалификация</h3>
      <p className="workflow-body">{u.education || 'Не заполнено'}</p>
      <p>Стаж: {u.experienceYears || 0} лет</p>
      <h3>Документы ({data.documents.length})</h3>
      {data.documents.map((doc) => (
        <button className="btn" key={doc.id} onClick={() => void download(doc)}>
          Скачать: {doc.filename} · {Math.ceil(doc.size / 1024)} КБ
        </button>
      ))}
      {u.verificationNote && <p className="muted">Предыдущее замечание: {u.verificationNote}</p>}
      <ErrorBox error={failure || error} />
      {u.verificationStatus === 'pending' && (
        <>
          <label>
            Замечание или причина отказа
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
          </label>
          <label className="row">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />Я
            проверил анкету и приложенные документы
          </label>
          <div className="row">
            <button
              className="btn primary"
              disabled={
                busy ||
                !checked ||
                !data.documents.length ||
                !u.materialCheck?.photo ||
                !u.materialCheck.voice ||
                !u.materialCheck.description
              }
              onClick={() => void decide('approved')}
            >
              Одобрить анкету
            </button>
            <button
              className="btn danger"
              disabled={busy || !note.trim()}
              onClick={() => void decide('rejected')}
            >
              Вернуть на исправление
            </button>
          </div>
        </>
      )}
    </section>
  );
}
export function PayoutsPage() {
  const { data, error, reload } = useLoad(() => http<Payout[]>('GET', '/admin/payouts'), [], 20000);
  const [status, setStatus] = useState('pending');
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Выплаты специалистам</h1>
          <p className="muted">
            Перевод выполняется через банк. Кнопка «Выплачено» только фиксирует уже выполненный перевод.
          </p>
        </div>
        <select aria-label="Статус выплаты" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="pending">В обработке</option>
          <option value="paid">Выплачено</option>
          <option value="rejected">Отклонено</option>
        </select>
      </div>
      <ErrorBox error={error} />
      {!data ? (
        <Spinner />
      ) : (
        <div className="workflow-cards">
          {data
            .filter((p) => p.status === status)
            .map((p) => (
              <PayoutCard key={p.id} payout={p} reload={reload} />
            ))}
          {!data.some((p) => p.status === status) && (
            <div className="glass pad muted">Заявок в этом статусе нет.</div>
          )}
        </div>
      )}
    </>
  );
}
function PayoutCard({ payout: p, reload }: { payout: Payout; reload: () => void }) {
  const [note, setNote] = useState('');
  const [reference, setReference] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function decide(status: string) {
    setBusy(true);
    setError(null);
    try {
      await http('POST', `/admin/payouts/${p.id}/resolve`, { status, note, paymentReference: reference });
      reload();
    } catch (e) {
      setError(reasonOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="glass pad stack">
      <div className="row between">
        <Link to={`/users/${p.operatorId}`}>
          <b>{p.name}</b>
        </Link>
        <Badge>{payoutLabels[p.status]}</Badge>
      </div>
      <h2>{money(p.amount)}</h2>
      <p>{dateTime(p.createdAt)}</p>
      <p>
        Получатель: {p.recipient}
        <br />
        СБП: {p.phone}
        <br />
        Банк: {p.bank}
      </p>
      <p className="faint">Заявка {p.id}</p>
      {p.note && <p>{p.note}</p>}
      {p.paymentReference && <p>Перевод: {p.paymentReference}</p>}
      <ErrorBox error={error} />
      {p.status === 'pending' && (
        <>
          <label>
            Номер банковского перевода
            <input value={reference} maxLength={200} onChange={(e) => setReference(e.target.value)} />
          </label>
          <label className="row">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            Перевод фактически выполнен
          </label>
          <label>
            Комментарий / причина отказа
            <textarea value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="row">
            <button
              className="btn primary"
              disabled={busy || !confirmed || !reference.trim()}
              onClick={() => void decide('paid')}
            >
              Отметить выплаченным
            </button>
            <button
              className="btn danger"
              disabled={busy || !note.trim()}
              onClick={() => void decide('rejected')}
            >
              Отклонить и снять резерв
            </button>
          </div>
        </>
      )}
    </section>
  );
}
export function SupportPage() {
  const { data, error, reload } = useLoad(() => http<SupportTicket[]>('GET', '/admin/support'), [], 15000);
  const [selected, setSelected] = useState('');
  const [filter, setFilter] = useState('open');
  const rows = (data || []).filter((t) => !filter || t.status === filter);
  const id = selected || rows[0]?.id;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Поддержка</h1>
          <p className="muted">Обращения по аккаунтам, оплате и работе приложения.</p>
        </div>
        <select
          aria-label="Статус обращения"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setSelected('');
          }}
        >
          <option value="open">Открытые</option>
          <option value="waiting_user">Ждём пользователя</option>
          <option value="closed">Закрытые</option>
          <option value="">Все</option>
        </select>
      </div>
      <ErrorBox error={error} />
      {!data ? (
        <Spinner />
      ) : (
        <div className="workflow-columns">
          <div className="stack">
            {rows.map((t) => (
              <button
                key={t.id}
                className={`glass workflow-select ${id === t.id ? 'selected' : ''}`}
                onClick={() => setSelected(t.id)}
              >
                <b>{t.subject}</b>
                <span>{t.name}</span>
                <small>
                  {ticketLabels[t.status]} · {dateTime(t.updatedAt)}
                </small>
              </button>
            ))}
            {!rows.length && <div className="glass pad muted">Обращений в этом статусе нет.</div>}
          </div>
          {id && <TicketDetail key={id} id={id} onChange={reload} />}
        </div>
      )}
    </>
  );
}
function TicketDetail({ id, onChange }: { id: string; onChange: () => void }) {
  const { data, error, reload } = useLoad(() => http<TicketInfo>('GET', `/admin/support/${id}`), [id], 10000);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function send(status: string) {
    setBusy(true);
    try {
      await http('POST', `/admin/support/${id}/messages`, { body: text, status });
      setText('');
      reload();
      onChange();
    } catch (e) {
      setFailure(reasonOf(e));
    } finally {
      setBusy(false);
    }
  }
  if (!data) return <ErrorBox error={error} />;
  return (
    <section className="glass pad stack">
      <h2>{data.ticket.subject}</h2>
      <p>
        <Link to={`/users/${data.ticket.userId}`}>{data.ticket.name}</Link> · {data.ticket.kind} ·{' '}
        {ticketLabels[data.ticket.status]}
      </p>
      {data.ticket.kind === 'account_deletion' && (
        <div className="stack">
          <p className="muted">
            Запрос удаления аккаунта. Сначала урегулируйте средства, выплаты и завершите консультации. Личные
            данные будут удалены из анкеты, финансовая история останется.
          </p>
          <button
            className="btn danger"
            disabled={busy || data.ticket.status === 'closed'}
            onClick={() => {
              if (
                !confirm(
                  'Обработать запрос владельца и обезличить аккаунт? Доступ будет закрыт, документы удалены.',
                )
              )
                return;
              setBusy(true);
              void http('POST', `/admin/support/${id}/delete-account`, { confirm: true })
                .then(() => {
                  reload();
                  onChange();
                })
                .catch((e) => setFailure(reasonOf(e)))
                .finally(() => setBusy(false));
            }}
          >
            Обработать запрос удаления
          </button>
        </div>
      )}
      {data.messages.map((m) => (
        <article className={`workflow-message ${m.role === 'admin' ? 'own' : ''}`} key={m.id}>
          <b>{m.role === 'admin' ? 'Поддержка' : m.senderName}</b>
          <p className="workflow-body">{m.body}</p>
          <small>{dateTime(m.createdAt)}</small>
        </article>
      ))}
      <ErrorBox error={failure || error} />
      <label>
        Ответ пользователю
        <textarea value={text} maxLength={6000} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="row">
        <button
          className="btn primary"
          disabled={busy || !text.trim()}
          onClick={() => void send('waiting_user')}
        >
          Ответить
        </button>
        <button
          className="btn"
          disabled={busy}
          onClick={() => void send(data.ticket.status === 'closed' ? 'open' : 'closed')}
        >
          {data.ticket.status === 'closed' ? 'Открыть снова' : 'Закрыть обращение'}
        </button>
      </div>
    </section>
  );
}
type Fees = { calls: number; chat: number };

function FeeCard({
  title,
  value,
  onChange,
}: {
  title: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const valid = validPercent(value);
  return (
    <div className="glass pad fee-card">
      <h2>{title}</h2>
      <label>
        Комиссия сервиса
        <span className="fee-control">
          <input
            type="number"
            min="0"
            max="100"
            step="1"
            required
            aria-label={`Комиссия за ${title.toLowerCase()}, %`}
            aria-invalid={!valid}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
          <span aria-hidden="true">%</span>
        </span>
      </label>
      {valid ? (
        <div className="fee-example">
          <span>Из каждых 100 ₽ оплаты</span>
          <div className="fee-bar" aria-hidden="true">
            <div style={{ width: value + '%' }} />
          </div>
          <div>
            <span>Сервису</span>
            <strong>{Number(value)} ₽</strong>
          </div>
          <div>
            <span>Специалисту</span>
            <strong>{100 - Number(value)} ₽</strong>
          </div>
        </div>
      ) : (
        <p role="alert">Введите целое число от 0 до 100.</p>
      )}
    </div>
  );
}

function validPercent(value: string) {
  return /^\d{1,3}$/.test(value) && Number(value) <= 100;
}

export function SettingsPage() {
  const { data, error, reload } = useLoad(() => http<Fees>('GET', '/admin/settings/fees'), []);
  const [draft, setDraft] = useState<Partial<Record<keyof Fees, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const calls = draft.calls ?? String(data?.calls);
  const chat = draft.chat ?? String(data?.chat);
  const valid = validPercent(calls) && validPercent(chat);
  const changed = Number(calls) !== data?.calls || Number(chat) !== data?.chat;

  function edit(key: keyof Fees, value: string) {
    setDraft((old) => ({ ...old, [key]: value }));
    setSaved(false);
    setFailure(null);
  }
  async function save() {
    if (!data || !valid || !changed || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await http('PUT', '/admin/settings/fees', { calls: Number(calls), chat: Number(chat) });
      setSaved(true);
      setDraft({});
      reload();
    } catch (e) {
      setFailure(reasonOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Комиссии сервиса</h1>
          <p className="muted">Новые ставки действуют только для новых звонков и чатов.</p>
        </div>
      </div>
      <ErrorBox error={error || failure} />
      {data && (
        <form
          className="workflow-settings"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <fieldset disabled={busy}>
            <FeeCard title="Звонки" value={calls} onChange={(v) => edit('calls', v)} />
            <FeeCard title="Чаты" value={chat} onChange={(v) => edit('chat', v)} />
          </fieldset>
          <div className="fee-actions">
            <button className="btn primary" disabled={busy || !valid || !changed || saved}>
              {busy ? 'Сохраняем…' : 'Сохранить комиссии'}
            </button>
            {saved && <span role="status">Комиссии сохранены</span>}
          </div>
        </form>
      )}
      <ChatBilling />
    </>
  );
}
function ChatBilling() {
  const [id, setId] = useState('');
  const [data, setData] = useState<{
    chat: Chat;
    messages: ChatMessage[];
  } | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true);
    setError(null);
    try {
      setData(await http('GET', `/admin/chats/${encodeURIComponent(id.trim())}/billing`));
    } catch (e) {
      setError(reasonOf(e));
    } finally {
      setBusy(false);
    }
  }
  async function refund(message: string) {
    setBusy(true);
    try {
      await http('POST', `/admin/chat-messages/${message}/refund`, { reason });
      await load();
    } catch (e) {
      setError(reasonOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="glass pad stack billing-card">
      <h2>Проверка оплаты чата</h2>
      <p className="muted">Показываем только операции по чату. Текст переписки остаётся закрытым.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && id.trim()) void load();
        }}
      >
        <label>
          Идентификатор чата
          <input
            placeholder="Вставьте ID из обращения"
            value={id}
            onChange={(e) => {
              setId(e.target.value);
              setData(null);
            }}
          />
        </label>
        <button className="btn" disabled={busy || !id.trim()}>
          Открыть операции
        </button>
      </form>
      <ErrorBox error={error} />
      {data && (
        <>
          <p>
            {data.chat.clientName} → {data.chat.operatorName} · {money(data.chat.pricePerMessage)} / 500
            символов · комиссия {data.chat.feePercent}%
          </p>
          <label>
            Причина возврата
            <input value={reason} maxLength={2000} onChange={(e) => setReason(e.target.value)} />
          </label>
          {data.messages.map((m) => (
            <div className="workflow-message" key={m.id}>
              <b>{money(m.cost)}</b> · {m.characters} символов · {m.units} ед.
              <p className="faint">
                {dateTime(m.createdAt)} · {m.id}
              </p>
              <button
                className="btn"
                disabled={busy || m.refunded || reason.trim().length < 3}
                onClick={() => void refund(m.id)}
              >
                {m.refunded ? 'Возвращено' : 'Вернуть оплату сообщения'}
              </button>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
