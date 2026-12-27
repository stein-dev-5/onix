import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type CallEvent } from '../api';
import {
  CALL_STATUS,
  dateTime,
  duration,
  END_REASON,
  EVENT,
  money,
  parseRub,
  REPORT_REASON,
  SOURCE,
  time,
} from '../format';
import { Badge, ErrorBox, Modal, Spinner } from '../ui';
import { useLoad } from '../useLoad';
import { ReportCard } from './Reports';
const BAD = new Set([
  'media_error',
  'permission_denied',
  'billing_error',
  'insufficient_funds',
  'server_restart',
  'remote_left',
  'missed',
]);
function describe(e: CallEvent): string {
  const d = e.details ?? {};
  const parts: string[] = [];
  if (typeof d.reason === 'string') {
    parts.push(
      e.type === 'report_filed' ? (REPORT_REASON[d.reason] ?? d.reason) : (END_REASON[d.reason] ?? d.reason),
    );
  }
  if (typeof d.billedSeconds === 'number') parts.push(`оплачено ${duration(d.billedSeconds)}`);
  if (typeof d.total === 'number') parts.push(money(d.total));
  if (typeof d.balance === 'number') parts.push(`баланс ${money(d.balance)}`);
  if (typeof d.websockets === 'number')
    parts.push(
      d.websockets ? `открытых приложений: ${d.websockets}` : 'приложение специалиста не было подключено',
    );
  if (typeof d.devices === 'number')
    parts.push(d.pushEnabled === false ? 'push не настроен на сервере' : `устройств: ${d.devices}`);
  if (typeof d.amount === 'number') parts.push(money(d.amount));
  if (typeof d.error === 'string' && d.error) parts.push(d.error);
  if (typeof d.platform === 'string') parts.push(d.platform);
  if (d.media === false) parts.push('без звука (сборка без WebRTC)');
  if (typeof d.note === 'string' && d.note) parts.push(d.note);
  if (typeof d.comment === 'string' && d.comment) parts.push(d.comment);
  return parts.join(' · ');
}
export function CallDetail() {
  const { id = '' } = useParams();
  const [dialog, setDialog] = useState<null | 'end' | 'refund'>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const load = useLoad(() => api.call(id), [id], 5000);
  if (load.error) return <ErrorBox error={load.error} />;
  if (!load.data) return <Spinner />;
  const { call: c, events, reports } = load.data;
  const live = c.status === 'active' || c.status === 'ringing';
  const refundable = c.total - c.refunded;
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      setDialog(null);
      load.reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div>
        <Link to="/calls">← Звонки</Link>
      </div>
      <section className="glass card">
        <div className="between wrap">
          <div>
            <h1 style={{ fontSize: 24 }}>
              <Link to={`/users/${c.clientId}`}>{c.clientName}</Link> →{' '}
              <Link to={`/users/${c.operatorId}`}>{c.operatorName}</Link>
            </h1>
            <div className="row wrap" style={{ marginTop: 6 }}>
              <Badge tone={CALL_STATUS[c.status].tone} dot={c.status === 'active'}>
                {CALL_STATUS[c.status].label}
              </Badge>
              <Badge>{c.kind === 'video' ? 'Видео' : 'Аудио'}</Badge>
              {c.endReason ? <Badge tone="info">{END_REASON[c.endReason] ?? c.endReason}</Badge> : null}
              {reports.length ? <Badge tone="danger">Жалоб: {reports.length}</Badge> : null}
            </div>
          </div>
          <div className="row">
            {live ? (
              <button className="btn danger" onClick={() => setDialog('end')}>
                Завершить звонок
              </button>
            ) : null}
            {!live && refundable > 0 ? (
              <button className="btn" onClick={() => setDialog('refund')}>
                Возврат клиенту
              </button>
            ) : null}
          </div>
        </div>
        <div className="grid stats" style={{ marginTop: 16 }}>
          <Mini label="Длительность" value={duration(c.billedSeconds)} />
          <Mini label="Тариф" value={`${money(c.pricePerMinute)}/мин`} />
          <Mini label="Оплачено клиентом" value={money(c.total)} />
          <Mini label="Доход специалиста" value={money(c.operatorShare)} />
          <Mini label="Комиссия" value={money(c.total - c.operatorShare)} />
          <Mini label="Возвращено" value={money(c.refunded)} />
        </div>
        <div className="kv" style={{ marginTop: 16 }}>
          <div>Создан</div>
          <div>{dateTime(c.createdAt)}</div>
          <div>Начало разговора</div>
          <div>{dateTime(c.startedAt)}</div>
          <div>Окончание</div>
          <div>{dateTime(c.endedAt)}</div>
          <div>Комната</div>
          <div className="mono">{c.channel}</div>
        </div>
      </section>

      <div className="two-col">
        <section className="glass card">
          <div className="between wrap" style={{ marginBottom: 12 }}>
            <h2>Журнал звонка</h2>
            <div className="row wrap faint">
              <span className="tl-dot server" style={{ display: 'inline-block' }} /> сервер
              <span className="tl-dot client" style={{ display: 'inline-block' }} /> клиент
              <span className="tl-dot operator" style={{ display: 'inline-block' }} /> специалист
            </div>
          </div>
          {events.length === 0 ? (
            <div className="empty">Событий нет (звонок до включения журнала)</div>
          ) : (
            <div className="timeline">
              {events.map((e) => (
                <div className="tl-item" key={e.id}>
                  <div className="tl-time num">{time(e.at)}</div>
                  <div className="tl-rail">
                    <div className={`tl-dot ${BAD.has(e.type) ? 'bad' : e.source}`} />
                  </div>
                  <div>
                    <div>
                      {EVENT[e.type] ?? e.type} <span className="faint">· {SOURCE[e.source]}</span>
                    </div>
                    {describe(e) ? <div className="tl-details">{describe(e)}</div> : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="stack">
          <h2>Жалобы</h2>
          {reports.length === 0 ? (
            <div className="glass empty">Жалоб на этот звонок нет</div>
          ) : (
            reports.map((r) => <ReportCard key={r.id} report={r} onChanged={load.reload} />)
          )}
        </section>
      </div>

      {dialog === 'end' ? (
        <EndDialog
          busy={busy}
          error={actionError}
          onClose={() => setDialog(null)}
          onSubmit={(note) => act(() => api.endCall(c.id, note))}
        />
      ) : null}
      {dialog === 'refund' ? (
        <RefundDialog
          max={refundable}
          busy={busy}
          error={actionError}
          onClose={() => setDialog(null)}
          onSubmit={(amount, comment) => act(() => api.refundCall(c.id, amount, comment))}
        />
      ) : null}
    </>
  );
}
function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass stat" style={{ padding: '12px 14px' }}>
      <div className="label">{label}</div>
      <div className="value num" style={{ fontSize: 18 }}>
        {value}
      </div>
    </div>
  );
}
function EndDialog(p: {
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (note: string) => void;
}) {
  const [note, setNote] = useState('');
  return (
    <Modal title="Завершить звонок" onClose={p.onClose}>
      <div className="muted">Звонок прервётся у обеих сторон. Оплата будет посчитана до текущей секунды.</div>
      <label className="field">
        <span>Причина (для журнала)</span>
        <input
          className="input"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Жалоба в процессе звонка"
        />
      </label>
      <ErrorBox error={p.error} />
      <button className="btn danger" disabled={p.busy} onClick={() => p.onSubmit(note.trim())}>
        Завершить
      </button>
    </Modal>
  );
}
export function RefundDialog(p: {
  max: number;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (amount: number, comment: string) => void;
}) {
  const [amount, setAmount] = useState(String(p.max / 100));
  const [comment, setComment] = useState('');
  const kop = parseRub(amount);
  const valid = Number.isFinite(kop) && kop > 0 && kop <= p.max;
  return (
    <Modal title="Возврат клиенту" onClose={p.onClose}>
      <div className="muted">
        Доступно к возврату: <b className="num">{money(p.max)}</b>. Деньги вернутся на баланс клиента; доля
        специалиста уменьшится пропорционально.
      </div>
      <label className="field">
        <span>Сумма, ₽</span>
        <input className="input" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <label className="field">
        <span>Комментарий</span>
        <input
          className="input"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Плохая связь"
        />
      </label>
      <ErrorBox error={p.error} />
      <button
        className="btn primary"
        disabled={p.busy || !valid}
        onClick={() => p.onSubmit(kop, comment.trim())}
      >
        Вернуть {valid ? money(kop) : ''}
      </button>
    </Modal>
  );
}
