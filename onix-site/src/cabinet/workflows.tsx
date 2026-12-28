import { useCallback, useEffect, useRef, useState } from 'react';
import { api, failureOf, rub, setToken, type User } from './api';
import {
  verificationLabels,
  payoutLabels,
  ticketLabels,
  type VerificationDocument,
  type FinanceInfo,
  type Chat,
  type ChatMessage,
  type ChatQuote,
  type SupportTicket,
  type TicketInfo,
} from './workflowTypes';
import './workflows.css';
const request = <T,>(method: string, path: string, body?: unknown) => api<T>(method, `/v1${path}`, body);
function useData<T>(load: () => Promise<T>, key: string, interval = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const loader = useRef(load);
  useEffect(() => {
    loader.current = load;
  });
  useEffect(() => {
    let alive = true;
    const run = () =>
      loader
        .current()
        .then((v) => {
          if (alive) {
            setData(v);
            setError('');
          }
        })
        .catch((e) => {
          if (alive) setError(failureOf(e));
        });
    void run();
    const timer = interval
      ? setInterval(() => {
          if (document.visibilityState === 'visible') void run();
        }, interval)
      : undefined;
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, [key, tick, interval]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { data, error, reload };
}
function ErrorText({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="err">
      {text}
    </p>
  ) : null;
}
export function VerificationPanel({ user, onUser }: { user: User; onUser: (u: User) => void }) {
  const { data, error, reload } = useData(
    () =>
      request<{
        user: User;
        documents: VerificationDocument[];
      }>('GET', '/me/verification'),
    user.id,
    15000,
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [calls, setCalls] = useState<boolean | null>(null);
  const [chat, setChat] = useState<boolean | null>(null);
  const [price, setPrice] = useState<string | null>(null);
  const [rateError, setRateError] = useState('');
  const [minute, setMinute] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const op = data?.user || user;
  const missing = [
    !op.age && 'возраст',
    !op.gender && 'пол',
    !op.about?.trim() && 'о себе',
    !op.avatarUri && 'фото',
    !op.voiceUri && 'голосовую визитку',
  ].filter(Boolean);
  const takesCalls = calls ?? op.acceptsCalls !== false;
  const takesChat = chat ?? !!op.acceptsChat;
  async function action(run: () => Promise<unknown>, onError = setFailure) {
    setBusy(true);
    setFailure('');
    try {
      await run();
      reload();
    } catch (e) {
      onError(failureOf(e));
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File) {
    if (file.size > 10485760) {
      setFailure('Максимальный размер файла — 10 МБ');
      return;
    }
    await action(async () => {
      const form = new FormData();
      form.append('file', file);
      const result = await request<{ user: User }>('POST', '/me/verification/documents', form);
      onUser(result.user);
    });
  }
  return (
    <section className="wf-card wf-verification">
      <div className="wf-section-title">
        <div>
          <p className="eyebrow">ВАША ПРАКТИКА</p>
          <h2>{verificationLabels[op.verificationStatus || 'draft']}</h2>
        </div>
        <a href="/app/profile">Редактировать анкету</a>
      </div>
      <div className="material-step">
        <h3>1. Проверка материалов</h3>
        {op.canConsult ? (
          <p role="status">
            Анкета опубликована. Вы можете выйти на линию. Комиссии за звонки и чат не зависят от статуса.
          </p>
        ) : (
          <>
            <p>
              После проверки анкета появится в каталоге со статусом «Не подтверждён». ИИ обрабатывает
              материалы на сервере Феникса.
            </p>
            <div className="material-items" role="status">
              {(
                [
                  ['photo', 'Фото', 'Портрет с одним хорошо видимым лицом', op.avatarUri],
                  [
                    'voice',
                    'Голосовая визитка',
                    'Запишите несколько слов без шума, от двух секунд',
                    op.voiceUri,
                  ],
                  [
                    'description',
                    'Описание',
                    'Расскажите о своей работе без рекламы, ссылок и контактов',
                    op.about?.trim(),
                  ],
                ] as const
              ).map(([field, title, hint, value]) => {
                const passed = op.materialCheck?.[field];
                return (
                  <div key={field} data-result={passed}>
                    <strong>{title}</strong>
                    <span>
                      {passed
                        ? 'Принято'
                        : passed === false
                          ? 'Исправьте материал'
                          : value
                            ? 'Добавлено'
                            : 'Нужно добавить'}
                    </span>
                    {!passed && <small>{hint}</small>}
                  </div>
                );
              })}
            </div>
            {missing.length > 0 && <p className="wf-note">Добавьте в профиль — {missing.join(', ')}.</p>}
            <button
              type="button"
              className="btn solid"
              disabled={busy || missing.length > 0}
              onClick={() =>
                void action(async () => {
                  const next = await request<{ user: User }>('POST', '/me/verification/materials');
                  onUser(next.user);
                })
              }
            >
              {busy ? 'Проверяем материалы…' : 'Проверить и опубликовать'}
            </button>
          </>
        )}
      </div>
      {op.verificationNote && <p className="wf-note">Замечание: {op.verificationNote}</p>}
      <ErrorText text={failure || error} />
      <div className="wf-columns">
        <div className="wf-stack">
          <h3>2. Подтверждение квалификации</h3>
          <p>
            Для консультаций достаточно первого этапа. Для отметки «Подтверждён» и вывода средств добавьте
            образование и отправьте документы администратору. Во время проверки можно работать.
          </p>
          {!op.canConsult ? (
            <p className="wf-note">Сначала пройдите проверку материалов.</p>
          ) : (
            <>
              {!op.education?.trim() && <p className="wf-note">Укажите образование в профиле.</p>}
              <p>PDF, JPEG или PNG до 10 МБ. Доступны только вам и администратору.</p>
              {data?.documents.map((d) => (
                <div className="wf-document" key={d.id}>
                  <span>{d.filename}</span>
                  <small>{Math.ceil(d.size / 1024)} КБ</small>
                  <button
                    className="tiny"
                    disabled={busy}
                    onClick={() => {
                      if (confirm('Удалить документ? Анкету нужно будет проверить повторно.'))
                        void action(async () => {
                          const next = await request<{
                            user: User;
                          }>('DELETE', `/me/verification/documents/${d.id}`);
                          onUser(next.user);
                        });
                    }}
                  >
                    Удалить
                  </button>
                </div>
              ))}
              <label className="wf-upload">
                Добавить документ
                <input
                  aria-label="Документ о квалификации"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  disabled={busy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void upload(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                className="btn solid sm"
                disabled={
                  busy ||
                  !op.education?.trim() ||
                  !data?.documents.length ||
                  op.verificationStatus === 'pending' ||
                  op.verificationStatus === 'approved'
                }
                onClick={() =>
                  void action(async () => {
                    const next = await request<{
                      user: User;
                    }>('POST', '/me/verification/submit');
                    onUser(next.user);
                  })
                }
              >
                {op.verificationStatus === 'pending' ? 'Анкета на проверке' : 'Отправить на проверку'}
              </button>
            </>
          )}
        </div>
        <div
          className="wf-stack wf-rates"
          id="rates"
          onChange={() => {
            setSaved(false);
            setRateError('');
          }}
        >
          <h3>Тарифы и форматы</h3>
          <label className="wf-checkbox">
            <input type="checkbox" checked={takesCalls} onChange={(e) => setCalls(e.target.checked)} />
            Принимаю голосовые и видеозвонки
          </label>
          {takesCalls && (
            <label>
              Цена минуты звонка, ₽
              <input
                type="text"
                inputMode="decimal"
                value={minute ?? (op.pricePerMinute || 0) / 100}
                onChange={(e) => setMinute(e.target.value)}
              />
              <span>От 1 до 10 000 ₽. Оплата по секундам.</span>
            </label>
          )}
          <label className="wf-checkbox">
            <input type="checkbox" checked={takesChat} onChange={(e) => setChat(e.target.checked)} />
            Консультирую в переписке
          </label>
          {takesChat && (
            <label>
              Цена сообщения клиента, ₽
              <input
                type="text"
                inputMode="decimal"
                value={price ?? (op.pricePerMessage ? op.pricePerMessage / 100 : '')}
                onChange={(e) => setPrice(e.target.value)}
              />
              <span>До 500 символов — одно сообщение, до 1000 — два. Ответы специалиста бесплатны.</span>
            </label>
          )}
          <ErrorText text={rateError} />
          {!takesCalls && !takesChat && <p role="alert">Выберите хотя бы один формат.</p>}
          <button
            className="btn solid sm"
            disabled={busy || (!takesCalls && !takesChat)}
            onClick={() =>
              void action(async () => {
                setSaved(false);
                const rate = (text: string, min: number) => {
                  const value = Math.round(Number(text.replace(',', '.')) * 100);
                  if (!/^\d+([.,]\d{1,2})?$/.test(text) || value < min || value > 1000000)
                    throw Error(
                      min === 100 ? 'Цена минуты от 1 до 10 000 ₽' : 'Цена сообщения от 0,01 до 10 000 ₽',
                    );
                  return value;
                };
                const value = takesChat
                  ? rate(price ?? String((op.pricePerMessage || 0) / 100), 1)
                  : op.pricePerMessage || 0;
                const pricePerMinute = takesCalls
                  ? rate(minute ?? String((op.pricePerMinute || 0) / 100), 100)
                  : undefined;
                onUser(
                  await request<User>('PUT', '/me/contact-modes', {
                    acceptsCalls: takesCalls,
                    acceptsChat: takesChat,
                    pricePerMessage: value,
                    pricePerMinute,
                  }),
                );
                setRateError('');
                setSaved(true);
              }, setRateError)
            }
          >
            Сохранить тарифы
          </button>
          {saved && (
            <p role="status">Тарифы сохранены. Новые цены увидят клиенты перед началом консультации.</p>
          )}
        </div>
      </div>
    </section>
  );
}
export function FinancePanel({ user }: { user: User }) {
  const { data, error, reload } = useData(() => request<FinanceInfo>('GET', '/me/finance'), user.id, 15000);
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [bank, setBank] = useState('');
  const [recipient, setRecipient] = useState(user.name);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [notice, setNotice] = useState('');
  const nonce = useRef<{
    key: string;
    data: string;
  } | null>(null);
  async function send() {
    setBusy(true);
    setFailure('');
    try {
      const value = Math.round(Number(amount.replace(',', '.')) * 100);
      if (!Number.isFinite(value)) throw Error('Укажите сумму');
      const body = { amount: value, phone: phone.trim(), bank: bank.trim(), recipient: recipient.trim() };
      const signature = JSON.stringify(body);
      if (!nonce.current || nonce.current.data !== signature)
        nonce.current = { key: crypto.randomUUID(), data: signature };
      await request('POST', '/me/payouts', { ...body, requestKey: nonce.current.key });
      nonce.current = null;
      setAmount('');
      setNotice('Заявка отправлена. Сумма зарезервирована до решения администратора.');
      reload();
    } catch (e) {
      setFailure(failureOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ВАШ ДОХОД</p>
          <h1>Начисления и выплаты</h1>
          <p className="lead">Звонки и переписки, доступная сумма и история заявок.</p>
        </div>
      </div>
      <ErrorText text={failure || error} />
      {notice && (
        <p role="status" className="wf-note">
          {notice}
        </p>
      )}
      {!data ? (
        <p>Загружаем доход…</p>
      ) : (
        <>
          <div className="wf-finance-stats">
            {[
              ['Доступно к выводу', data.finance.available],
              ['В заявках', data.finance.reserved],
              ['Выплачено', data.finance.paid],
              ['Всего начислено', data.finance.earned],
            ].map(([label, value]) => (
              <article className="wf-card" key={String(label)}>
                <small>{label}</small>
                <strong>{rub(Number(value))}</strong>
              </article>
            ))}
          </div>
          <div className="wf-columns">
            <section className="wf-card wf-stack">
              <h2>Запросить выплату</h2>
              <p>
                От 100 ₽, после проверки анкеты. Выплату проверяет и выполняет администратор. Номер карты не
                нужен.
              </p>
              {data.finance.debt > 0 && (
                <p>После возвратов требуется урегулирование {rub(data.finance.debt)}.</p>
              )}
              <label>
                Сумма, ₽
                <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
              </label>
              <label>
                Телефон СБП
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+79991234567" />
              </label>
              <label>
                Банк
                <input value={bank} onChange={(e) => setBank(e.target.value)} />
              </label>
              <label>
                ФИО получателя
                <input value={recipient} onChange={(e) => setRecipient(e.target.value)} />
              </label>
              <button
                className="btn solid sm"
                disabled={busy || data.finance.available < 10000}
                onClick={() => void send()}
              >
                Отправить заявку
              </button>
              <p>
                Комиссия новых звонков: {data.fees.calls}%. Чатов: {data.fees.chat}%. В доходе комиссия уже
                учтена.
              </p>
            </section>
            <section className="wf-card wf-stack">
              <h2>История заявок</h2>
              {!data.payouts.length && <p>У вас пока нет заявок на выплату.</p>}
              {data.payouts.map((p) => (
                <article className="wf-payout" key={p.id}>
                  <div>
                    <b>{rub(p.amount)}</b>
                    <span>{payoutLabels[p.status]}</span>
                  </div>
                  <p>
                    {new Date(p.createdAt).toLocaleDateString('ru-RU')} · {p.bank}
                  </p>
                  {p.note && <p>{p.note}</p>}
                  {p.paymentReference && <small>Перевод: {p.paymentReference}</small>}
                </article>
              ))}
            </section>
          </div>
        </>
      )}
    </>
  );
}
export function ChatDesk({ user, onUser }: { user: User; onUser: (u: User) => void }) {
  const [selected, setSelected] = useState(() => new URLSearchParams(location.search).get('chat') || '');
  const { data, error, reload } = useData(
    async () => ({
      threads: await request<Chat[]>('GET', '/chats'),
      operators:
        user.role === 'client'
          ? (await request<User[]>('GET', '/operators')).filter((u) => u.acceptsChat)
          : [],
    }),
    user.id,
    10000,
  );
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState('');
  const op = new URLSearchParams(location.search).get('operator');
  useEffect(() => {
    if (!op) return;
    let alive = true;
    request<Chat>('POST', '/chats', { operatorId: op })
      .then((c) => {
        if (alive) setSelected(c.id);
      })
      .catch((e) => {
        if (alive) setFailure(failureOf(e));
      });
    return () => {
      alive = false;
    };
  }, [op]);
  async function start(id: string) {
    setBusy(id);
    setFailure('');
    try {
      const c = await request<Chat>('POST', '/chats', { operatorId: id });
      setSelected(c.id);
      reload();
    } catch (e) {
      setFailure(failureOf(e));
    } finally {
      setBusy('');
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">РАЗГОВОР В ПЕРЕПИСКЕ</p>
          <h1>Чаты</h1>
          <p className="lead">
            Оплачиваются сообщения клиента: до 500 символов — одна единица тарифа. Ответы специалиста
            бесплатны.
          </p>
        </div>
      </div>
      <ErrorText text={failure || error} />
      <div className="wf-chat-layout">
        <aside className="wf-chat-list wf-card">
          <h2>Мои переписки</h2>
          {data?.threads.map((c) => (
            <button key={c.id} className={selected === c.id ? 'on' : ''} onClick={() => setSelected(c.id)}>
              <b>{user.role === 'client' ? c.operatorName : c.clientName}</b>
              <small>
                {c.status === 'closed' ? 'Завершён' : `${rub(c.pricePerMessage)} / до 500 символов`}
                {c.unread > 0 ? ` · новых: ${c.unread}` : ''}
              </small>
            </button>
          ))}
          {!data?.threads.length && <p>Переписки появятся здесь после выбора специалиста.</p>}
        </aside>
        {selected ? (
          <ChatConversation key={selected} id={selected} user={user} onUser={onUser} onChange={reload} />
        ) : (
          <section className="wf-card wf-stack">
            <h2>{user.role === 'client' ? 'Выберите специалиста' : 'Обращения клиентов'}</h2>
            {user.role === 'operator' ? (
              <p>Включите приём чатов и задайте тариф в разделе «Мой кабинет».</p>
            ) : !data?.operators.length ? (
              <p>Проверенные специалисты появятся здесь, когда включат консультации в переписке.</p>
            ) : (
              data.operators.map((u) => (
                <article className="wf-chat-expert" key={u.id}>
                  <div>
                    <b>{u.name}</b>
                    <p>{u.about}</p>
                    <small>
                      {u.online ? 'Принимает сообщения' : 'Сейчас не принимает'} · анкета проверена
                    </small>
                  </div>
                  <div>
                    <b>{rub(u.pricePerMessage || 0)}</b>
                    <small>/ до 500 символов</small>
                    <button
                      className="btn solid sm"
                      disabled={!u.online || !!busy}
                      onClick={() => void start(u.id)}
                    >
                      Открыть чат
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        )}
      </div>
      {selected && user.role === 'client' && data?.operators.length ? (
        <section className="wf-card wf-stack" style={{ marginTop: 22 }}>
          <h2>Начать ещё одну консультацию</h2>
          <div className="wf-other-experts">
            {data.operators.map((u) => (
              <button
                className="tiny"
                key={u.id}
                disabled={!u.online || !!busy}
                onClick={() => void start(u.id)}
              >
                {u.name} · {rub(u.pricePerMessage || 0)} / сообщение
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
function ChatConversation({
  id,
  user,
  onUser,
  onChange,
}: {
  id: string;
  user: User;
  onUser: (u: User) => void;
  onChange: () => void;
}) {
  const { data, error, reload } = useData(
    async () => {
      const [chat, messages] = await Promise.all([
        request<Chat>('GET', `/chats/${id}`),
        request<ChatMessage[]>('GET', `/chats/${id}/messages`),
      ]);
      if (messages.length)
        await request('POST', `/chats/${id}/read`, { sequence: messages[messages.length - 1].sequence });
      return { chat, messages };
    },
    id,
    5000,
  );
  const [text, setText] = useState('');
  const [quote, setQuote] = useState<
    | (ChatQuote & {
        text: string;
      })
    | null
  >(null);
  const [earlier, setEarlier] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const nonce = useRef<{
    key: string;
    text: string;
  } | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const draft = text.trim();
  const current = quote?.text === draft ? quote : null;
  const messages = [...new Map([...earlier, ...(data?.messages || [])].map((m) => [m.id, m])).values()].sort(
    (a, b) => a.sequence - b.sequence,
  );
  const lastMessageId = data?.messages.at(-1)?.id;
  useEffect(() => {
    const el = viewport.current;
    if (el && followLatest.current) el.scrollTop = el.scrollHeight;
  }, [lastMessageId]);
  useEffect(() => {
    if (!draft) return;
    let alive = true;
    const timer = setTimeout(() => {
      request<ChatQuote>('POST', `/chats/${id}/quote`, { text: draft })
        .then((v) => {
          if (alive) setQuote({ ...v, text: draft });
        })
        .catch((e) => {
          if (alive) setFailure(failureOf(e));
        });
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [draft, id]);
  async function send() {
    if (!current || busy) return;
    setBusy(true);
    setFailure('');
    try {
      if (!nonce.current || nonce.current.text !== draft)
        nonce.current = { key: crypto.randomUUID(), text: draft };
      await request('POST', `/chats/${id}/messages`, { text: draft, requestKey: nonce.current.key });
      nonce.current = null;
      followLatest.current = true;
      setText('');
      setQuote(null);
      reload();
      onChange();
      onUser(await request<User>('GET', '/me'));
    } catch (e) {
      setFailure(failureOf(e));
    } finally {
      setBusy(false);
    }
  }
  async function older() {
    if (!messages.length) return;
    try {
      const rows = await request<ChatMessage[]>(
        'GET',
        `/chats/${id}/messages?before=${messages[0].sequence}`,
      );
      setEarlier((current) => [...rows, ...current]);
      if (!rows.length) setFailure('Вы дошли до начала переписки.');
    } catch (e) {
      setFailure(failureOf(e));
    }
  }
  async function close() {
    if (!confirm('Завершить консультацию? История и оплаченные сообщения сохранятся.')) return;
    try {
      await request('POST', `/chats/${id}/close`);
      reload();
      onChange();
    } catch (e) {
      setFailure(failureOf(e));
    }
  }
  return (
    <section className="wf-chat-conversation wf-card">
      <header>
        <div>
          <h2>
            {data ? (user.role === 'client' ? data.chat.operatorName : data.chat.clientName) : 'Переписка'}
          </h2>
          <p>{data ? `${rub(data.chat.pricePerMessage)} / до 500 символов` : 'Загрузка…'}</p>
          {data && (
            <small>
              {user.role === 'client'
                ? `Потрачено: ${rub(data.chat.total)}`
                : `Начислено: ${rub(data.chat.operatorShare)} · комиссия ${data.chat.feePercent}%`}
            </small>
          )}
        </div>
        <div className="wf-stack">
          <a href={`/app/support?chatId=${id}`}>Поддержка</a>
          {data?.chat.status === 'open' && (
            <button className="tiny" onClick={() => void close()}>
              Завершить
            </button>
          )}
        </div>
      </header>
      <ErrorText text={failure || error} />
      <div
        ref={viewport}
        className="wf-messages"
        aria-live="polite"
        onScroll={() => {
          const el = viewport.current;
          if (el) followLatest.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        {messages.length >= 100 && (
          <button className="tiny" onClick={() => void older()}>
            Загрузить ранние сообщения
          </button>
        )}
        {!messages.length && (
          <p className="wf-empty">Здесь начнётся ваша консультация. Стоимость видна до отправки.</p>
        )}
        {messages.map((m) => (
          <article className={m.senderId === user.id ? 'own' : ''} key={m.id}>
            <p>{m.body}</p>
            <small>
              {new Date(m.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
              {m.cost > 0 ? ` · ${m.units} ед. · ${rub(m.cost)}${m.refunded ? ' · возвращено' : ''}` : ''}
            </small>
          </article>
        ))}
      </div>
      {data?.chat.status === 'closed' ? (
        <p className="wf-note">Консультация завершена. История доступна для чтения.</p>
      ) : (
        <div className="wf-composer">
          <label>
            Сообщение
            <textarea
              value={text}
              maxLength={65536}
              placeholder="Напишите сообщение…"
              onChange={(e) => {
                setText(e.target.value);
                setFailure('');
              }}
            />
          </label>
          <div>
            <span>
              {current
                ? `${current.characters} символов · ${current.units} ед.`
                : draft
                  ? 'Считаем стоимость…'
                  : 'Пробелы тоже учитываются'}
              <small>
                {user.role === 'client'
                  ? 'Оплачиваются только ваши сообщения'
                  : 'Ваш ответ бесплатен для клиента'}
              </small>
            </span>
            <button
              className="btn solid sm"
              disabled={!draft || !current || busy}
              onClick={() => void send()}
            >
              {user.role === 'client' && current ? `Отправить за ${rub(current.cost)}` : 'Отправить'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
export function SupportDesk() {
  const [selected, setSelected] = useState(() => new URLSearchParams(location.search).get('id') || '');
  const { data, error, reload } = useData(
    () => request<SupportTicket[]>('GET', '/support'),
    'support',
    15000,
  );
  const initialKind = new URLSearchParams(location.search).get('kind');
  const chatId = new URLSearchParams(location.search).get('chatId');
  const [subject, setSubject] = useState(
    initialKind === 'account_deletion' ? 'Удаление аккаунта' : chatId ? 'Вопрос по оплате чата' : '',
  );
  const [kind, setKind] = useState(
    initialKind === 'account_deletion' ? 'account_deletion' : chatId ? 'billing' : 'general',
  );
  const [body, setBody] = useState(chatId ? `Чат: ${chatId}\n\n` : '');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  async function send() {
    setBusy(true);
    setFailure('');
    try {
      const r = await request<{
        id: string;
      }>('POST', '/support', { subject, kind, body });
      setSelected(r.id);
      setSubject('');
      setBody('');
      reload();
    } catch (e) {
      setFailure(failureOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">МЫ НА СВЯЗИ</p>
          <h1>Поддержка</h1>
          <p className="lead">Ответ появится в обращении. Здесь сохранится вся переписка.</p>
        </div>
      </div>
      <ErrorText text={failure || error} />
      <div className="wf-columns">
        <aside className="wf-card wf-stack">
          <h2>Мои обращения</h2>
          <button className="tiny" onClick={() => setSelected('')}>
            Новое обращение
          </button>
          {data?.map((t) => (
            <button className="wf-ticket-link" key={t.id} onClick={() => setSelected(t.id)}>
              <b>{t.subject}</b>
              <small>{ticketLabels[t.status]}</small>
            </button>
          ))}
          {!data?.length && <p>Пока нет обращений.</p>}
        </aside>
        {selected ? (
          <SupportConversation key={selected} id={selected} onChange={reload} />
        ) : (
          <section className="wf-card wf-stack">
            <h2>Чем помочь?</h2>
            <label>
              Тема
              <input value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} />
            </label>
            <label>
              Категория
              <select value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="general">Общий вопрос</option>
                <option value="billing">Оплата</option>
                <option value="technical">Техническая проблема</option>
                <option value="account_deletion">Удаление аккаунта</option>
              </select>
            </label>
            <label>
              Опишите вопрос
              <textarea value={body} maxLength={6000} onChange={(e) => setBody(e.target.value)} />
            </label>
            {kind === 'account_deletion' && (
              <p>
                Поддержка проверит остаток средств и незавершённые консультации. Отправка запроса сама по себе
                не удаляет аккаунт.
              </p>
            )}
            <button
              className="btn solid sm"
              disabled={busy || subject.trim().length < 3 || body.trim().length < 3}
              onClick={() => void send()}
            >
              Отправить обращение
            </button>
          </section>
        )}
      </div>
    </>
  );
}
function SupportConversation({ id, onChange }: { id: string; onChange: () => void }) {
  const { data, error, reload } = useData(() => request<TicketInfo>('GET', `/support/${id}`), id, 10000);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  async function send() {
    setBusy(true);
    setFailure('');
    try {
      await request('POST', `/support/${id}/messages`, { body: text });
      setText('');
      reload();
      onChange();
    } catch (e) {
      setFailure(failureOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="wf-card wf-stack">
      <h2>{data?.ticket.subject || 'Обращение'}</h2>
      {data && <small>{ticketLabels[data.ticket.status]}</small>}
      <ErrorText text={failure || error} />
      {data?.messages.map((m) => (
        <article className={`wf-support-message ${m.role === 'admin' ? 'staff' : ''}`} key={m.id}>
          <b>{m.role === 'admin' ? 'Поддержка' : 'Вы'}</b>
          <p>{m.body}</p>
          <small>{new Date(m.createdAt).toLocaleString('ru-RU')}</small>
        </article>
      ))}
      <label>
        Ваш ответ
        <textarea value={text} maxLength={6000} onChange={(e) => setText(e.target.value)} />
      </label>
      <button className="btn solid sm" disabled={busy || !text.trim()} onClick={() => void send()}>
        {data?.ticket.status === 'closed' ? 'Открыть обращение снова и отправить' : 'Отправить ответ'}
      </button>
    </section>
  );
}
export function SecurityPanel() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function change() {
    setBusy(true);
    setError('');
    try {
      if (next !== repeat) throw Error('Новые пароли не совпадают');
      const r = await request<{
        token: string;
        user: User;
      }>('POST', '/me/password', { currentPassword: current, newPassword: next });
      setToken(r.token);
      location.assign('/app/profile?passwordChanged=1');
    } catch (e) {
      setError(failureOf(e));
    } finally {
      setBusy(false);
    }
  }
  async function revoke() {
    if (!confirm('Выйти на всех устройствах, включая это? Активные звонки завершатся.')) return;
    try {
      await request('POST', '/me/sessions/revoke');
      setToken(null);
      location.assign('/app');
    } catch (e) {
      setError(failureOf(e));
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ВАШ АККАУНТ</p>
          <h1>Безопасность</h1>
        </div>
      </div>
      <ErrorText text={error} />
      <div className="wf-columns">
        <section className="wf-card wf-stack">
          <h2>Изменить пароль</h2>
          <label>
            Текущий пароль
            <input
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </label>
          <label>
            Новый пароль
            <input
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          </label>
          <label>
            Повторите новый пароль
            <input
              type="password"
              autoComplete="new-password"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
            />
          </label>
          <p>Минимум 8 символов. Остальные устройства выйдут из аккаунта.</p>
          <button
            className="btn solid sm"
            disabled={busy || !current || next.length < 8 || next !== repeat}
            onClick={() => void change()}
          >
            Изменить пароль
          </button>
        </section>
        <section className="wf-card wf-stack">
          <h2>Устройства и доступ</h2>
          <p>Если входили на чужом устройстве, завершите все сеансы. Текущий сеанс тоже завершится.</p>
          <button className="tiny" onClick={() => void revoke()}>
            Выйти на всех устройствах
          </button>
          <a href="/app/support">Обратиться в поддержку</a>
          <a href="/app/support?kind=account_deletion">Запросить удаление аккаунта</a>
        </section>
      </div>
    </>
  );
}
export function PasswordRecovery({ confirmMode = false }: { confirmMode?: boolean }) {
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token') || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function submit() {
    setBusy(true);
    setError('');
    try {
      if (confirmMode) {
        if (password !== repeat) throw Error('Пароли не совпадают');
        await request('POST', '/auth/password-reset/confirm', { token, password });
        history.replaceState(null, '', '/app/reset-password');
        setNotice('Пароль изменён. Войдите с новым паролем.');
      } else {
        const r = await request<{
          message: string;
        }>('POST', '/auth/password-reset', { email });
        setNotice(r.message);
      }
    } catch (e) {
      setError(failureOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="cab auth-shell">
      <header className="cab-bar">
        <a className="brand" href="/">
          <span className="mark" />
          Феникс
        </a>
      </header>
      <main className="wf-recovery wf-card wf-stack">
        <h1>{confirmMode ? 'Новый пароль' : 'Восстановить доступ'}</h1>
        <ErrorText text={error} />
        {notice ? (
          <p role="status">{notice}</p>
        ) : (
          <>
            {confirmMode ? (
              <>
                <label>
                  Новый пароль
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                <label>
                  Повторите пароль
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={repeat}
                    onChange={(e) => setRepeat(e.target.value)}
                  />
                </label>
                <p>Минимум 8 символов. Ссылка действует 30 минут и используется один раз.</p>
              </>
            ) : (
              <label>
                Почта аккаунта
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            )}
            <button
              className="btn solid sm"
              disabled={
                busy || (confirmMode ? !token || password.length < 8 || password !== repeat : !email.trim())
              }
              onClick={() => void submit()}
            >
              {confirmMode ? 'Сохранить пароль' : 'Получить ссылку'}
            </button>
          </>
        )}
        <a href="/app">Вернуться к входу</a>
      </main>
    </div>
  );
}
