import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, type CallStatus } from '../api';
import { CALL_STATUS, dateTime, duration, END_REASON, money } from '../format';
import { Badge, ErrorBox, Segmented, Spinner } from '../ui';
import { useLoad } from '../useLoad';
const PAGE = 50;
export function CallsPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const userId = params.get('userId') ?? '';
  const [status, setStatus] = useState<'' | CallStatus>('');
  const [offset, setOffset] = useState(0);
  const { data, error } = useLoad(
    () => api.calls({ status, userId, limit: PAGE, offset }),
    [status, userId, offset],
    status === 'active' || status === 'ringing' ? 3000 : 15000,
  );
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Звонки</h1>
          <div className="muted">
            {userId ? (
              <>
                Звонки пользователя · <Link to="/calls">показать все</Link>
              </>
            ) : data ? (
              `Всего: ${data.total}`
            ) : (
              ' '
            )}
          </div>
        </div>
        <Segmented
          value={status}
          onChange={(v) => {
            setStatus(v);
            setOffset(0);
          }}
          items={[
            { id: '', label: 'Все' },
            { id: 'active', label: 'Идут' },
            { id: 'ringing', label: 'Вызов' },
            { id: 'ended', label: 'Завершённые' },
            { id: 'missed', label: 'Пропущенные' },
            { id: 'declined', label: 'Отклонённые' },
          ]}
        />
      </div>
      <ErrorBox error={error} />
      <section className="glass">
        {!data ? (
          <Spinner />
        ) : data.items.length === 0 ? (
          <div className="empty">Звонков нет</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Начало</th>
                  <th>Клиент → специалист</th>
                  <th>Тип</th>
                  <th>Статус</th>
                  <th>Причина завершения</th>
                  <th>Длит.</th>
                  <th>Сумма</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((c) => (
                  <tr key={c.id} className="link" onClick={() => navigate(`/calls/${c.id}`)}>
                    <td className="faint">{dateTime(c.createdAt)}</td>
                    <td>
                      {c.clientName} → {c.operatorName}
                    </td>
                    <td>{c.kind === 'video' ? 'Видео' : 'Аудио'}</td>
                    <td>
                      <Badge tone={CALL_STATUS[c.status].tone} dot={c.status === 'active'}>
                        {CALL_STATUS[c.status].label}
                      </Badge>
                    </td>
                    <td className="faint">{c.endReason ? (END_REASON[c.endReason] ?? c.endReason) : '—'}</td>
                    <td className="num">{duration(c.billedSeconds)}</td>
                    <td className="num">
                      {money(c.total)}
                      {c.refunded ? <div className="faint">возврат {money(c.refunded)}</div> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.total > PAGE ? (
          <div className="pager">
            <span className="faint">
              {offset + 1}–{Math.min(offset + PAGE, data.total)} из {data.total}
            </span>
            <div className="row">
              <button
                className="btn small"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - PAGE))}
              >
                ← Назад
              </button>
              <button
                className="btn small"
                disabled={offset + PAGE >= data.total}
                onClick={() => setOffset(offset + PAGE)}
              >
                Дальше →
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </>
  );
}
