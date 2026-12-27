import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { AUDIT, AUTO_OFFLINE_REASON, dateTime, money, REPORT_REASON } from '../format';
import { Badge, ErrorBox, Spinner, Stat } from '../ui';
import { useLoad } from '../useLoad';
export function Dashboard() {
  const navigate = useNavigate();
  const stats = useLoad(() => api.stats(), [], 10000);
  const reports = useLoad(() => api.reports('open'), [], 30000);
  const audit = useLoad(() => api.audit(), [], 30000);
  const s = stats.data;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Обзор</h1>
          <div className="muted">Обновляется каждые 10 секунд</div>
        </div>
      </div>
      <ErrorBox error={stats.error} />
      {!s ? (
        <Spinner />
      ) : (
        <div className="grid stats">
          <Stat
            accent
            label="Выручка сегодня"
            value={money(s.revenueToday)}
            hint={`комиссия ${money(s.feeToday)}`}
          />
          <Stat label="Пополнения сегодня" value={money(s.topUpsToday)} />
          <Stat
            label="Звонков сегодня"
            value={s.callsToday}
            hint={s.callsLive ? `${s.callsLive} идёт сейчас` : 'сейчас нет'}
          />
          <Stat label="Специалисты в сети" value={`${s.operatorsOnline} / ${s.operators}`} />
          <Stat label="Клиенты" value={s.clients} />
          <Stat
            label="Открытые жалобы"
            value={s.openReports}
            hint={s.openReports ? 'требуют решения' : 'всё разобрано'}
          />
          <Stat label="Выручка всего" value={money(s.revenueTotal)} hint={`комиссия ${money(s.feeTotal)}`} />
          <Stat label="Заблокировано" value={s.blockedUsers} />
        </div>
      )}

      <div className="two-col">
        <section className="glass">
          <div className="between card" style={{ paddingBottom: 6 }}>
            <h2>Очередь жалоб</h2>
            <Link to="/reports">Все →</Link>
          </div>
          {!reports.data ? (
            <Spinner />
          ) : reports.data.length === 0 ? (
            <div className="empty">Открытых жалоб нет</div>
          ) : (
            <div className="table-wrap">
              <table>
                <tbody>
                  {reports.data.slice(0, 6).map((r) => (
                    <tr key={r.id} className="link" onClick={() => navigate(`/calls/${r.callId}`)}>
                      <td>
                        <Badge tone="danger">{REPORT_REASON[r.reason] ?? r.reason}</Badge>
                      </td>
                      <td>
                        <div>
                          {r.reporterName} → {r.reportedName}
                        </div>
                        <div className="faint">{r.comment ?? 'без комментария'}</div>
                      </td>
                      <td className="faint">{dateTime(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="glass">
          <div className="between card" style={{ paddingBottom: 6 }}>
            <h2>Последние действия</h2>
            <Link to="/audit">Журнал →</Link>
          </div>
          {!audit.data ? (
            <Spinner />
          ) : audit.data.length === 0 ? (
            <div className="empty">Пока пусто</div>
          ) : (
            <div className="table-wrap">
              <table>
                <tbody>
                  {audit.data.slice(0, 8).map((a) => (
                    <tr key={a.id}>
                      <td>
                        <div>{AUDIT[a.action] ?? a.action}</div>
                        <div className="faint">
                          {a.actorName ?? 'Система'}
                          {a.action === 'operator.auto_offline' && typeof a.details.reason === 'string'
                            ? ` · ${AUTO_OFFLINE_REASON[a.details.reason] ?? a.details.reason}`
                            : ''}
                        </div>
                      </td>
                      <td>
                        {a.targetId && !a.action.startsWith('call.') && !a.action.startsWith('report.') ? (
                          <Link to={`/users/${a.targetId}`}>профиль</Link>
                        ) : a.targetId && a.action.startsWith('call.') ? (
                          <Link to={`/calls/${a.targetId}`}>звонок</Link>
                        ) : null}
                      </td>
                      <td className="faint">{dateTime(a.at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
