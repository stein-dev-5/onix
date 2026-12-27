import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Report, type ReportStatus } from '../api';
import { dateTime, duration, money, parseRub, REPORT_REASON, ROLE } from '../format';
import { Badge, ErrorBox, Segmented, Spinner } from '../ui';
import { useLoad } from '../useLoad';
export function ReportsPage() {
  const [status, setStatus] = useState<ReportStatus>('open');
  const { data, error, reload } = useLoad(() => api.reports(status), [status], 20000);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Жалобы</h1>
          <div className="muted">{status === 'open' ? 'Очередь: сначала самые старые' : 'Архив решений'}</div>
        </div>
        <Segmented
          value={status}
          onChange={setStatus}
          items={[
            { id: 'open', label: 'Открытые' },
            { id: 'resolved', label: 'Удовлетворённые' },
            { id: 'rejected', label: 'Отклонённые' },
          ]}
        />
      </div>
      <ErrorBox error={error} />
      {!data ? (
        <Spinner />
      ) : data.length === 0 ? (
        <div className="glass empty">{status === 'open' ? 'Открытых жалоб нет 🎉' : 'Пусто'}</div>
      ) : (
        <div
          className="grid"
          style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(360px, 100%), 1fr))' }}
        >
          {data.map((r) => (
            <ReportCard key={r.id} report={r} onChanged={reload} showCallLink />
          ))}
        </div>
      )}
    </>
  );
}
export function ReportCard({
  report: r,
  onChanged,
  showCallLink,
}: {
  report: Report;
  onChanged: () => void;
  showCallLink?: boolean;
}) {
  const refundable = r.callTotal - r.callRefunded;
  const [resolution, setResolution] = useState('');
  const [refund, setRefund] = useState('');
  const [block, setBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refundKop = refund.trim() ? parseRub(refund) : 0;
  const refundValid = Number.isFinite(refundKop) && refundKop >= 0 && refundKop <= refundable;
  const decide = async (status: 'resolved' | 'rejected') => {
    setBusy(true);
    setError(null);
    try {
      await api.resolveReport(r.id, {
        status,
        resolution: resolution.trim(),
        refund: status === 'resolved' ? refundKop : 0,
        blockReported: status === 'resolved' && block,
      });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <article className="glass card stack" style={{ gap: 12 }}>
      <div className="between">
        <Badge tone={r.status === 'open' ? 'danger' : r.status === 'resolved' ? 'success' : 'neutral'}>
          {REPORT_REASON[r.reason] ?? r.reason}
        </Badge>
        <span className="faint">{dateTime(r.createdAt)}</span>
      </div>
      <div>
        <Link to={`/users/${r.reporterId}`}>{r.reporterName}</Link>{' '}
        <span className="faint">({ROLE[r.reporterRole]})</span> жалуется на{' '}
        <Link to={`/users/${r.reportedId}`}>{r.reportedName}</Link>
      </div>
      {r.comment ? (
        <div className="glass" style={{ padding: '10px 12px', borderRadius: 12 }}>
          {r.comment}
        </div>
      ) : null}
      <div className="faint">
        Звонок: {duration(r.callSeconds)} · оплачено {money(r.callTotal)}
        {r.callRefunded ? ` · уже возвращено ${money(r.callRefunded)}` : ''}
        {showCallLink ? (
          <>
            {' · '}
            <Link to={`/calls/${r.callId}`}>журнал звонка →</Link>
          </>
        ) : null}
      </div>

      {r.status === 'open' ? (
        <>
          <label className="field">
            <span>Решение (увидит только поддержка)</span>
            <textarea
              className="input"
              style={{ minHeight: 64 }}
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
              placeholder="Что проверили и что решили"
            />
          </label>
          <div className="row wrap">
            <label className="field" style={{ flex: '1 1 140px' }}>
              <span>Возврат клиенту, ₽ (до {money(refundable)})</span>
              <input
                className="input"
                value={refund}
                onChange={(e) => setRefund(e.target.value)}
                placeholder="0"
                disabled={refundable <= 0}
              />
            </label>
            <label className="row" style={{ cursor: 'pointer', marginTop: 18 }}>
              <input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} />
              заблокировать {r.reportedName.split(' ')[0]}
            </label>
          </div>
          <ErrorBox error={error} />
          <div className="row">
            <button
              className="btn success"
              disabled={busy || !resolution.trim() || !refundValid}
              onClick={() => decide('resolved')}
            >
              Удовлетворить
            </button>
            <button className="btn" disabled={busy || !resolution.trim()} onClick={() => decide('rejected')}>
              Отклонить
            </button>
          </div>
        </>
      ) : (
        <div className="faint">
          {r.status === 'resolved' ? 'Удовлетворена' : 'Отклонена'} {dateTime(r.resolvedAt)}
          {r.refundAmount ? ` · возврат ${money(r.refundAmount)}` : ''}
          {r.resolution ? (
            <div className="muted" style={{ marginTop: 4 }}>
              {r.resolution}
            </div>
          ) : null}
        </div>
      )}
    </article>
  );
}
