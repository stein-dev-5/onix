import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { CATEGORY, dateTime, money, ROLE } from '../format';
import { Avatar, ErrorBox, Segmented, Spinner } from '../ui';
import { useLoad } from '../useLoad';
import { UserStatus } from './UserStatus';
const PAGE = 30;
export function UsersPage() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<'' | 'client' | 'operator' | 'admin'>('');
  const [blocked, setBlocked] = useState(false);
  const [offset, setOffset] = useState(0);
  const { data, error } = useLoad(
    () => api.users({ q: query, role, blocked, limit: PAGE, offset }),
    [query, role, blocked, offset],
  );
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Пользователи</h1>
          <div className="muted">{data ? `Найдено: ${data.total}` : ' '}</div>
        </div>
      </div>

      <div className="row wrap">
        <form
          style={{ flex: '1 1 280px' }}
          onSubmit={(e) => {
            e.preventDefault();
            setOffset(0);
            setQuery(q.trim());
          }}
        >
          <input
            className="input"
            placeholder="Имя, почта или ID — Enter для поиска"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </form>
        <Segmented
          value={role}
          onChange={(v) => {
            setRole(v);
            setOffset(0);
          }}
          items={[
            { id: '', label: 'Все' },
            { id: 'client', label: 'Клиенты' },
            { id: 'operator', label: 'Специалисты' },
            { id: 'admin', label: 'Админы' },
          ]}
        />
        <label className="row" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={blocked}
            onChange={(e) => {
              setBlocked(e.target.checked);
              setOffset(0);
            }}
          />
          только заблокированные
        </label>
      </div>

      <ErrorBox error={error} />
      <section className="glass">
        {!data ? (
          <Spinner />
        ) : data.items.length === 0 ? (
          <div className="empty">Никого не нашли</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Пользователь</th>
                  <th>Роль</th>
                  <th>Статус</th>
                  <th>Баланс / доход</th>
                  <th>Цена</th>
                  <th>Регистрация</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((u) => (
                  <tr key={u.id} className="link" onClick={() => navigate(`/users/${u.id}`)}>
                    <td>
                      <div className="row">
                        <Avatar name={u.name} uri={u.avatarUri} />
                        <div>
                          <div>{u.name}</div>
                          <div className="faint">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      {ROLE[u.role]}
                      {u.category ? <div className="faint">{CATEGORY[u.category]}</div> : null}
                    </td>
                    <td>{<UserStatus u={u} />}</td>
                    <td className="num">
                      {u.role === 'client' ? money(u.balance) : u.role === 'operator' ? money(u.earned) : '—'}
                    </td>
                    <td className="num">{u.pricePerMinute ? `${money(u.pricePerMinute)}/мин` : '—'}</td>
                    <td className="faint">{dateTime(u.createdAt)}</td>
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
