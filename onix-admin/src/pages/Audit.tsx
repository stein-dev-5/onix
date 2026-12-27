import { Link } from 'react-router-dom';
import { api } from '../api';
import { AUDIT, AUTO_OFFLINE_REASON, dateTime, money } from '../format';
import { Badge, ErrorBox, Spinner } from '../ui';
import { useLoad } from '../useLoad';
export function AuditPage() {
  const { data, error } = useLoad(() => api.audit(), [], 30000);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Журнал действий</h1>
          <div className="muted">Решения администраторов и автоматические действия системы</div>
        </div>
      </div>
      <ErrorBox error={error} />
      <section className="glass">
        {!data ? (
          <Spinner />
        ) : data.length === 0 ? (
          <div className="empty">Пока ничего не происходило</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Когда</th>
                  <th>Кто</th>
                  <th>Действие</th>
                  <th>Подробности</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.map((a) => {
                  const d = a.details ?? {};
                  const bits: string[] = [];
                  if (typeof d.reason === 'string') bits.push(AUTO_OFFLINE_REASON[d.reason] ?? d.reason);
                  if (typeof d.amount === 'number') bits.push(money(d.amount, true));
                  if (typeof d.refund === 'number' && d.refund) bits.push(`возврат ${money(d.refund)}`);
                  if (typeof d.comment === 'string' && d.comment) bits.push(d.comment);
                  if (typeof d.resolution === 'string') bits.push(d.resolution);
                  if (typeof d.note === 'string' && d.note) bits.push(d.note);
                  if (typeof d.title === 'string') bits.push(d.title);
                  const kind = a.action.split('.')[0];
                  return (
                    <tr key={a.id}>
                      <td className="faint">{dateTime(a.at)}</td>
                      <td>{a.actorName ?? <Badge tone="info">Система</Badge>}</td>
                      <td>{AUDIT[a.action] ?? a.action}</td>
                      <td className="muted">{bits.join(' · ') || '—'}</td>
                      <td>
                        {a.targetId && (kind === 'user' || kind === 'operator') ? (
                          <Link to={`/users/${a.targetId}`}>профиль</Link>
                        ) : null}
                        {a.targetId && kind === 'call' ? (
                          <Link to={`/calls/${a.targetId}`}>звонок</Link>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
