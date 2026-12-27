import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import {
  AUDIT,
  AUTO_OFFLINE_REASON,
  CALL_STATUS,
  CATEGORY,
  dateTime,
  duration,
  money,
  parseRub,
  ROLE,
} from '../format';
import { Avatar, Badge, ErrorBox, Modal, Spinner } from '../ui';
import { useLoad } from '../useLoad';
import { UserStatus } from './UserStatus';
type Dialog = null | 'block' | 'balance';
export function UserDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data, error, reload } = useLoad(() => api.user(id), [id]);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Spinner />;
  const { user: u, calls, transactions, audit, connected } = data;
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      setDialog(null);
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div>
        <Link to="/users">← Пользователи</Link>
        {u.role === 'operator' && (
          <Link style={{ marginLeft: 20 }} to={`/verifications?user=${u.id}`}>
            Проверка анкеты и документов
          </Link>
        )}
      </div>

      <section className="glass card">
        <div className="between wrap">
          <div className="row" style={{ gap: 16 }}>
            <Avatar name={u.name} uri={u.avatarUri} large />
            <div>
              <h1 style={{ fontSize: 24 }}>{u.name}</h1>
              <div className="row wrap" style={{ marginTop: 4 }}>
                <Badge tone="info">{ROLE[u.role]}</Badge>
                {u.category ? <Badge>{CATEGORY[u.category]}</Badge> : null}
                {<UserStatus u={u} />}
                {connected ? (
                  <Badge tone="success">Приложение открыто</Badge>
                ) : (
                  <Badge>Приложение не подключено</Badge>
                )}
              </div>
            </div>
          </div>
          {u.role !== 'admin' ? (
            <div className="row wrap">
              {u.role === 'client' ? (
                <button className="btn" onClick={() => setDialog('balance')}>
                  Изменить баланс
                </button>
              ) : null}
              {u.role === 'operator' && u.online ? (
                <button className="btn" disabled={busy} onClick={() => act(() => api.takeOffline(u.id))}>
                  Снять с линии
                </button>
              ) : null}
              {u.blockedAt ? (
                <button className="btn success" disabled={busy} onClick={() => act(() => api.unblock(u.id))}>
                  Разблокировать
                </button>
              ) : (
                <button className="btn danger" onClick={() => setDialog('block')}>
                  Заблокировать
                </button>
              )}
            </div>
          ) : null}
        </div>
        {!dialog ? (
          <div style={{ marginTop: 12 }}>
            <ErrorBox error={actionError} />
          </div>
        ) : null}
        {u.blockedAt ? (
          <div className="error" style={{ marginTop: 14 }}>
            Заблокирован {dateTime(u.blockedAt)}: {u.blockedReason}
          </div>
        ) : null}
      </section>

      <div className="two-col">
        <section className="glass card">
          <h2 style={{ marginBottom: 12 }}>Профиль</h2>
          <div className="kv">
            <div>Почта</div>
            <div>{u.email}</div>
            <div>ID</div>
            <div className="mono">{u.id}</div>
            <div>Регистрация</div>
            <div>{dateTime(u.createdAt)}</div>
            <div>Возраст</div>
            <div>{u.age ?? '—'}</div>
            {u.role === 'client' ? (
              <>
                <div>Баланс</div>
                <div className="num">{money(u.balance)}</div>
              </>
            ) : null}
            {u.role === 'operator' ? (
              <>
                <div>Цена</div>
                <div className="num">{money(u.pricePerMinute)}/мин</div>
                <div>Заработано</div>
                <div className="num">{money(u.earned)}</div>
                <div>Рейтинг</div>
                <div>{u.reviewsCount ? `${u.rating?.toFixed(1)} ★ (${u.reviewsCount})` : 'нет отзывов'}</div>
                <div>Образование</div>
                <div>{u.education ?? '—'}</div>
              </>
            ) : null}
            <div>О себе</div>
            <div>{u.about ?? '—'}</div>
          </div>
        </section>

        <section className="glass">
          <h2 className="card" style={{ paddingBottom: 6 }}>
            Операции
          </h2>
          {transactions.length === 0 ? (
            <div className="empty">Нет операций</div>
          ) : (
            <div className="table-wrap" style={{ maxHeight: 360, overflowY: 'auto' }}>
              <table>
                <tbody>
                  {transactions.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <div>{t.title}</div>
                        <div className="faint">{dateTime(t.createdAt)}</div>
                      </td>
                      <td className={`num ${t.amount > 0 ? 'pos' : ''}`} style={{ textAlign: 'right' }}>
                        {money(t.amount, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="glass">
        <div className="between card" style={{ paddingBottom: 6 }}>
          <h2>Звонки</h2>
          <Link to={`/calls?userId=${u.id}`}>Все звонки →</Link>
        </div>
        {calls.length === 0 ? (
          <div className="empty">Звонков не было</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Когда</th>
                  <th>{u.role === 'client' ? 'Специалист' : 'Клиент'}</th>
                  <th>Статус</th>
                  <th>Длительность</th>
                  <th>Сумма</th>
                </tr>
              </thead>
              <tbody>
                {calls.map((c) => (
                  <tr key={c.id} className="link" onClick={() => navigate(`/calls/${c.id}`)}>
                    <td className="faint">{dateTime(c.createdAt)}</td>
                    <td>{u.id === c.clientId ? c.operatorName : c.clientName}</td>
                    <td>
                      <Badge tone={CALL_STATUS[c.status].tone}>{CALL_STATUS[c.status].label}</Badge>
                    </td>
                    <td className="num">{duration(c.billedSeconds)}</td>
                    <td className="num">{money(c.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {audit.length > 0 ? (
        <section className="glass">
          <h2 className="card" style={{ paddingBottom: 6 }}>
            История модерации
          </h2>
          <table>
            <tbody>
              {audit.map((a) => (
                <tr key={a.id}>
                  <td>
                    {AUDIT[a.action] ?? a.action}
                    {typeof a.details.reason === 'string' ? (
                      <div className="faint">{AUTO_OFFLINE_REASON[a.details.reason] ?? a.details.reason}</div>
                    ) : null}
                    {typeof a.details.amount === 'number' ? (
                      <div className="faint">
                        {money(a.details.amount, true)} · {String(a.details.comment ?? '')}
                      </div>
                    ) : null}
                  </td>
                  <td className="faint">{a.actorName ?? 'Система'}</td>
                  <td className="faint">{dateTime(a.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {dialog === 'block' ? (
        <BlockDialog
          busy={busy}
          error={actionError}
          onClose={() => setDialog(null)}
          onSubmit={(reason) => act(() => api.block(u.id, reason))}
        />
      ) : null}
      {dialog === 'balance' ? (
        <BalanceDialog
          busy={busy}
          error={actionError}
          balance={u.balance ?? 0}
          onClose={() => setDialog(null)}
          onSubmit={(amount, comment) => act(() => api.adjustBalance(u.id, amount, comment))}
        />
      ) : null}
    </>
  );
}
function BlockDialog(p: {
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <Modal title="Блокировка" onClose={p.onClose}>
      <div className="muted">
        Пользователь сразу потеряет доступ, текущие звонки завершатся, специалист уйдёт из сети.
      </div>
      <label className="field">
        <span>Причина (увидит пользователь)</span>
        <textarea
          className="input"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
        />
      </label>
      <ErrorBox error={p.error} />
      <button
        className="btn danger"
        disabled={p.busy || !reason.trim()}
        onClick={() => p.onSubmit(reason.trim())}
      >
        Заблокировать
      </button>
    </Modal>
  );
}
function BalanceDialog(p: {
  busy: boolean;
  error: string | null;
  balance: number;
  onClose: () => void;
  onSubmit: (amount: number, comment: string) => void;
}) {
  const [amount, setAmount] = useState('');
  const [comment, setComment] = useState('');
  const kop = parseRub(amount);
  return (
    <Modal title="Корректировка баланса" onClose={p.onClose}>
      <div className="muted">
        Сейчас: <b className="num">{money(p.balance)}</b>. Отрицательная сумма — списание. Клиент увидит
        операцию в истории.
      </div>
      <label className="field">
        <span>Сумма, ₽</span>
        <input
          className="input"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="например, 150 или −50"
        />
      </label>
      <label className="field">
        <span>Комментарий (обязательно)</span>
        <input
          className="input"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Компенсация за сбой связи"
        />
      </label>
      {Number.isFinite(kop) && kop !== 0 ? (
        <div className="faint">Новый баланс: {money(p.balance + kop)}</div>
      ) : null}
      <ErrorBox error={p.error} />
      <button
        className="btn primary"
        disabled={p.busy || !Number.isFinite(kop) || kop === 0 || !comment.trim()}
        onClick={() => p.onSubmit(kop, comment.trim())}
      >
        Применить
      </button>
    </Modal>
  );
}
