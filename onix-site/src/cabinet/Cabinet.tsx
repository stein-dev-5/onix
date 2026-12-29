import { useCallback, useEffect, useRef, useState } from 'react';
import {
  api,
  openSocket,
  rub,
  setToken,
  token,
  type Call,
  ApiError,
  failureOf,
  type Started,
  type Tx,
  type User,
} from './api';
import './cabinet.css';
import { ProfileMedia, Portrait, Voice, ContactActions } from './ProfileMedia';
import { ChatDesk, FinancePanel, SecurityPanel, SupportDesk, VerificationPanel } from './workflows';
import { PeerCall, type Signal } from './peer';
import { connectionError, prepareCall, stopStream, type PreparedCall } from './media';
import { Icon } from '../icons';
const CATS: Record<string, string> = {
  psychology: 'Психология',
  coaching: 'Коучинг',
  plumbing: 'Сантехника',
  electrics: 'Электрика',
  repair: 'Ремонт',
  law: 'Право',
};
type Screen = 'home' | 'profile' | 'wallet' | 'history' | 'call' | 'chats' | 'support' | 'security';
function page(): Screen {
  const p = location.pathname;
  if (p.startsWith('/app/chats')) return 'chats';
  if (p.startsWith('/app/support')) return 'support';
  if (p.startsWith('/app/security')) return 'security';
  if (p.startsWith('/app/history')) return 'history';
  if (p.startsWith('/app/profile')) return 'profile';
  if (p.startsWith('/app/wallet')) return 'wallet';
  if (p.startsWith('/app/call/')) return 'call';
  return 'home';
}
export default function Cabinet() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(() => !token());
  const [screen, setScreen] = useState<Screen>(page);
  const [incoming, setIncoming] = useState<Call | null>(null);
  const [callActionError, setCallActionError] = useState('');
  const [live, setLive] = useState<(PreparedCall & { offerer: boolean }) | null>(null);
  const incomingId = useRef<string | null>(null);
  const [answering, setAnswering] = useState(false);
  const [loadError, setLoadError] = useState('');
  const stream = live?.stream;
  useEffect(
    () => () => {
      if (stream) stopStream(stream);
    },
    [stream],
  );
  const peer = useRef<PeerCall | null>(null);
  const pendingSignals = useRef<Signal[]>([]);
  const userId = user?.id;
  const go = (next: Screen, path: string) => {
    history.pushState(null, '', path);
    setScreen(next);
  };
  useEffect(() => {
    const onPop = () => {
      if (live && ['ringing', 'active'].includes(live.call.status)) {
        history.pushState(null, '', '/app/call/' + live.call.id);
        return;
      }
      setScreen(page());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [live]);
  useEffect(() => {
    if (!token()) return;
    api<User>('GET', '/v1/me')
      .then(setUser)
      .catch((e) => {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) setToken(null);
        else setLoadError(failureOf(e));
      })
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (!userId) return;
    return openSocket((type, data) => {
      if (type === 'call.incoming') {
        setCallActionError('');
        incomingId.current = (data as Call).id;
        setIncoming(data as Call);
      }
      if (['call.declined', 'call.canceled', 'call.missed', 'call.ended'].includes(type)) {
        const c = data as Call;
        if (incomingId.current === c.id) incomingId.current = null;
        setIncoming((cur) => (cur?.id === c.id ? null : cur));
      }
      if (type === 'profile.reviewed')
        void api<User>('GET', '/v1/me')
          .then(setUser)
          .catch(() => {});
      if (type === 'balance.updated') {
        const b = data as {
          balance?: number;
        };
        if (typeof b.balance === 'number') setUser((u) => (u ? { ...u, balance: b.balance } : u));
      }
      if (type === 'signal') {
        const signal = data as Signal;
        if (peer.current) void peer.current.onSignal(signal);
        else pendingSignals.current = [...pendingSignals.current.slice(-127), signal];
      }
      if (type === 'call.accepted') {
        const c = data as Call;
        setLive((cur) => (cur && cur.call.id === c.id ? { ...cur, call: c } : cur));
      }
      if (type === 'call.billed') {
        const d = data as {
          call: Call;
          balance?: number;
        };
        setLive((cur) => (cur && cur.call.id === d.call.id ? { ...cur, call: d.call } : cur));
        if (typeof d.balance === 'number') setUser((u) => (u ? { ...u, balance: d.balance } : u));
      }
      if (['call.ended', 'call.declined', 'call.missed', 'call.canceled'].includes(type)) {
        const c = data as Call;
        setLive((cur) => (cur && cur.call.id === c.id ? { ...cur, call: c } : cur));
      }
    });
  }, [userId]);
  const logout = () => {
    setToken(null);
    setUser(null);
    peer.current?.stop();
    location.href = '/';
  };
  if (!ready) {
    return (
      <div className="cab">
        <p className="cab-main">Открываем кабинет…</p>
      </div>
    );
  }
  if (loadError)
    return (
      <div className="cab">
        <main className="cab-main">
          <p className="err" role="alert">
            {loadError}
          </p>
          <button className="btn solid sm" onClick={() => location.reload()}>
            Повторить
          </button>
        </main>
      </div>
    );
  if (!user) return <Auth onUser={setUser} />;
  const navigatingCall = !!live && !['ended', 'declined', 'missed', 'canceled'].includes(live.call.status);
  const navigation = [
    {
      id: 'home' as Screen,
      label: user.role === 'operator' ? 'Мой кабинет' : 'Специалисты',
      icon: 'psychology',
      path: '/app',
    },
    { id: 'chats' as Screen, label: 'Чаты', icon: 'user', path: '/app/chats' },
    { id: 'history' as Screen, label: 'Мои звонки', icon: 'clock', path: '/app/history' },
    {
      id: 'wallet' as Screen,
      label: user.role === 'operator' ? 'Доход' : 'Баланс',
      icon: 'wallet',
      path: '/app/wallet',
    },
    { id: 'profile' as Screen, label: 'Профиль', icon: 'user', path: '/app/profile' },
  ];
  return (
    <div className="cab workspace">
      <aside className="cab-sidebar">
        <a className="brand" href="/">
          <span className="mark" aria-hidden />
          Феникс
        </a>
        <p className="sidebar-label">ЛИЧНОЕ ПРОСТРАНСТВО</p>
        <nav aria-label="Личный кабинет">
          {navigation.map((item) => (
            <button
              key={item.id}
              className={screen === item.id ? 'nav-item on' : 'nav-item'}
              aria-current={screen === item.id ? 'page' : undefined}
              disabled={navigatingCall}
              onClick={() => go(item.id, item.path)}
            >
              <Icon name={item.icon} size={20} />
              <span>{item.label}</span>
              {screen === item.id && <i />}
            </button>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <button
          className="sidebar-user"
          disabled={navigatingCall}
          onClick={() => go('profile', '/app/profile')}
        >
          <Portrait user={user} />
          <span>
            <b>{user.name}</b>
            <small>{user.role === 'operator' ? 'Специалист' : 'Личный аккаунт'}</small>
          </span>
          <Icon name="chevron" size={16} />
        </button>
        <button className="logout" onClick={logout}>
          <Icon name="arrow" size={17} />
          Выйти из аккаунта
        </button>
      </aside>
      <div className="workspace-content">
        <header className="workspace-topbar">
          <a className="workspace-home" href="/" aria-label="Феникс — на главную">
            <span className="topbar-caption">
              <span className="topbar-dot" />
              Феникс · На главную
            </span>
            <span className="topbar-brand">Феникс</span>
          </a>
          <div>
            <button
              className="tiny"
              aria-label="Поддержка"
              disabled={navigatingCall}
              onClick={() => go('support', '/app/support')}
            >
              ?
            </button>
            <button
              className="balance-link"
              disabled={navigatingCall}
              onClick={() => go('wallet', '/app/wallet')}
            >
              <Icon name="wallet" size={18} />
              <span>{rub(user.role === 'operator' ? user.earned || 0 : user.balance || 0)}</span>
            </button>
            <button
              className="open-profile"
              aria-label="Открыть профиль"
              disabled={navigatingCall}
              onClick={() => go('profile', '/app/profile')}
            >
              <Portrait user={user} className="topbar-avatar" />
            </button>
          </div>
        </header>
        <main className="cab-main">
          {incoming && callActionError && (
            <p className="err" role="alert">
              {callActionError}
            </p>
          )}
          {incoming && !navigatingCall ? (
            <div className="banner">
              <div>
                <b>{incoming.clientName || 'Клиент'}</b> звонит ·{' '}
                {incoming.kind === 'video' ? 'видео' : 'голос'}
              </div>
              <div className="row">
                <button
                  className="tiny"
                  disabled={answering}
                  onClick={() =>
                    decline(incoming.id)
                      .then(() => setIncoming(null))
                      .catch((e) => setCallActionError(failureOf(e)))
                  }
                >
                  Отклонить
                </button>
                <button
                  className="btn solid sm"
                  disabled={answering}
                  onClick={async () => {
                    setAnswering(true);
                    setCallActionError('');
                    try {
                      const prepared = await prepareCall(
                        incoming.kind === 'video',
                        () => accept(incoming.id),
                        () => incomingId.current !== incoming.id,
                      );
                      if (!prepared) return;
                      incomingId.current = null;
                      setIncoming(null);
                      setLive({ ...prepared, offerer: false });
                      go('call', '/app/call/' + prepared.call.id);
                    } catch (e) {
                      setCallActionError(failureOf(e));
                    } finally {
                      setAnswering(false);
                    }
                  }}
                >
                  Ответить
                </button>
              </div>
            </div>
          ) : null}
          {screen === 'home' && user.role !== 'operator' ? (
            <Catalog
              onCall={(s) => {
                setLive({ ...s, offerer: true });
                go('call', `/app/call/${s.call.id}`);
              }}
            />
          ) : null}
          {screen === 'home' && user.role === 'operator' ? (
            <>
              <VerificationPanel user={user} onUser={setUser} />
              <OperatorHome user={user} onUser={setUser} />
            </>
          ) : null}
          {screen === 'chats' ? <ChatDesk user={user} onUser={setUser} /> : null}
          {screen === 'support' ? <SupportDesk /> : null}
          {screen === 'security' ? <SecurityPanel /> : null}
          {screen === 'history' ? <CallHistory user={user} /> : null}
          {screen === 'wallet' ? (
            user.role === 'operator' ? (
              <FinancePanel user={user} />
            ) : (
              <Wallet user={user} onUser={setUser} />
            )
          ) : null}
          {screen === 'profile' ? (
            <>
              <Profile user={user} onUser={setUser} onLogout={logout} />
              <div className="wf-profile-links">
                <button className="tiny" onClick={() => go('security', '/app/security')}>
                  Безопасность и пароль
                </button>
                <button className="tiny" onClick={() => go('support', '/app/support')}>
                  Поддержка
                </button>
              </div>
              {new URLSearchParams(location.search).has('passwordChanged') && (
                <p className="wf-note">Пароль изменён. Остальные устройства вышли из аккаунта.</p>
              )}
            </>
          ) : null}
          {screen === 'call' && live ? (
            <CallRoom
              key={live.call.id}
              user={user}
              live={live}
              peerRef={peer}
              pendingSignals={pendingSignals}
              onLeave={() => {
                peer.current?.stop();
                peer.current = null;
                setLive(null);
                go('home', '/app');
                api<User>('GET', '/v1/me')
                  .then(setUser)
                  .catch(() => {});
              }}
            />
          ) : null}
          {screen === 'call' && !live ? <p>Этот звонок уже закрыт. Вернитесь в каталог.</p> : null}
        </main>
      </div>
    </div>
  );
}
function Auth({ onUser }: { onUser: (u: User) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>(() =>
    new URLSearchParams(location.search).get('mode') === 'register' ? 'register' : 'login',
  );
  const [role, setRole] = useState<'client' | 'operator'>(() =>
    new URLSearchParams(location.search).get('role') === 'operator' ? 'operator' : 'client',
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const submit = async () => {
    setBusy(true);
    setErr('');
    try {
      const path = mode === 'login' ? '/v1/auth/login' : '/v1/auth/register';
      const body = mode === 'login' ? { email, password } : { role, name, email, password };
      const res = await api<{
        token: string;
        user: User;
      }>('POST', path, body);
      setToken(res.token);
      onUser(res.user);
      history.replaceState(
        null,
        '',
        mode === 'register' && res.user.role === 'operator' ? '/app/profile' : '/app',
      );
      window.dispatchEvent(new PopStateEvent('popstate'));
    } catch (e) {
      setErr(failureOf(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="cab auth-shell">
      <header className="cab-bar">
        <a className="brand" href="/">
          <span className="mark" aria-hidden />
          Феникс
        </a>
      </header>
      <main className="auth-layout">
        <section className="auth-card">
          <a className="auth-back" href="/">
            <Icon name="arrow" size={16} />
            На главную
          </a>
          <div className="auth-form-heading">
            <h1>{mode === 'login' ? 'Вход в кабинет' : 'Регистрация'}</h1>
          </div>
          <form
            className="form"
            style={{ marginTop: 22 }}
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            {mode === 'register' ? (
              <>
                <div className="roles auth-roles">
                  <button
                    type="button"
                    aria-pressed={role === 'client'}
                    className={role === 'client' ? 'on' : ''}
                    onClick={() => setRole('client')}
                  >
                    <Icon name="psychology" size={20} />
                    <span>
                      Я клиент<small>Найти специалиста</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={role === 'operator'}
                    className={role === 'operator' ? 'on' : ''}
                    onClick={() => setRole('operator')}
                  >
                    <Icon name="user" size={20} />
                    <span>
                      Я специалист<small>Консультировать</small>
                    </span>
                  </button>
                </div>
                <label>
                  Имя
                  <input
                    autoComplete="name"
                    placeholder="Как к вам обращаться"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    minLength={2}
                    maxLength={80}
                  />
                </label>
              </>
            ) : null}
            <label>
              Почта
              <input
                autoComplete="email"
                placeholder="you@example.com"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label>
              Пароль
              <span className="password-field">
                <input
                  aria-label="Пароль"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'login' ? 'Ваш пароль' : 'Не менее 6 символов'}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? 'Скрыть' : 'Показать'}
                </button>
              </span>
            </label>
            {err ? (
              <p className="err" role="alert">
                {err}
              </p>
            ) : null}
            <button className="btn solid" type="submit" disabled={busy}>
              {busy ? 'Подождите…' : mode === 'login' ? 'Войти в кабинет' : 'Создать аккаунт'}
              <Icon name="arrow" size={18} />
            </button>
            <button
              type="button"
              className="link auth-switch"
              onClick={() => {
                setErr('');
                setMode(mode === 'login' ? 'register' : 'login');
              }}
            >
              {mode === 'login' ? 'Нет аккаунта — зарегистрироваться' : 'Уже есть аккаунт — войти'}
            </button>
          </form>
          {mode === 'login' && (
            <a className="auth-recovery" href="/app/forgot-password">
              Забыли пароль?
            </a>
          )}
        </section>
      </main>
    </div>
  );
}
function previewOnly(op: User) {
  return op.acceptsCalls === false && op.acceptsChat === false;
}
function Qualification({ op }: { op: User }) {
  if (previewOnly(op)) return null;
  const approved = op.verificationStatus === 'approved';
  return (
    <span className="qualification" data-approved={approved}>
      {approved && <Icon name="shield" size={15} />}{' '}
      {approved ? 'Квалификация подтверждена' : 'Квалификация не подтверждена'}
    </span>
  );
}
function Catalog({ onCall }: { onCall: (s: PreparedCall) => void }) {
  const [listError, setListError] = useState('');
  const [failedId, setFailedId] = useState('');
  const requestId = useRef(0);
  const mounted = useRef(false);
  const [ops, setOps] = useState<User[] | null>(null);
  const [err, setErr] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('rating');
  const [selected, setSelected] = useState<User | null>(null);
  const [starting, setStarting] = useState<string | null>(null);
  const closeDetails = useCallback(() => {
    requestId.current++;
    setStarting(null);
    setSelected(null);
    setErr('');
  }, []);
  useEffect(() => {
    mounted.current = true;
    let alive = true;
    const load = () =>
      api<User[]>('GET', '/v1/operators').then((rows) => {
        if (!alive) return;
        setOps(rows);
        setListError('');
        setSelected((cur) => (cur ? (rows.find((row) => row.id === cur.id) ?? null) : null));
      });
    void load().catch((e) => {
      if (alive) setListError(failureOf(e));
    });
    const timer = window.setInterval(() => {
      if (!document.hidden) void load().catch(() => {});
    }, 15000);
    return () => {
      alive = false;
      mounted.current = false;
      window.clearInterval(timer);
    };
  }, []);
  const call = async (id: string, kind: 'audio' | 'video') => {
    if (starting) return;
    const request = ++requestId.current;
    setFailedId(id);
    setErr('');
    setStarting(id);
    document.querySelectorAll('audio').forEach((player) => player.pause());
    try {
      const prepared = await prepareCall(
        kind === 'video',
        () => api<Started>('POST', '/v1/calls', { operatorId: id, kind }),
        () => !mounted.current || request !== requestId.current,
      );
      if (!prepared) return;
      if (!mounted.current || request !== requestId.current) {
        stopStream(prepared.stream);
        await api('POST', '/v1/calls/' + prepared.call.id + '/end');
        return;
      }
      onCall(prepared);
    } catch (e) {
      if (request === requestId.current) setErr(failureOf(e));
    } finally {
      if (request === requestId.current) setStarting(null);
    }
  };
  const filtered = (ops || [])
    .filter(
      (op) =>
        (category === 'all' || op.category === category) &&
        `${op.name} ${op.about || ''} ${CATS[op.category || ''] || ''}`
          .toLocaleLowerCase('ru')
          .includes(search.toLocaleLowerCase('ru')),
    )
    .sort(
      (a, b) =>
        Number(!!b.online && !b.busy && !previewOnly(b)) - Number(!!a.online && !a.busy && !previewOnly(a)) ||
        Number(!!b.online) - Number(!!a.online) ||
        (sort === 'price'
          ? (a.pricePerMinute || 0) - (b.pricePerMinute || 0)
          : (b.rating || 0) - (a.rating || 0)),
    );
  return (
    <>
      <div className="catalog-heading directory-title" id="cab-specialists">
        <div>
          <h1>
            Каталог <em>специалистов</em>
          </h1>
          <p>
            {ops === null
              ? 'Ищем свободных специалистов…'
              : `В сети: ${ops.filter((o) => o.online).length} из ${ops.length} · Принимают звонки: ${ops.filter((o) => o.online && !o.busy && o.acceptsCalls !== false).length}`}
          </p>
        </div>
        <span className="subtle-badge">
          <Icon name="clock" size={15} /> Оплата по секундам
        </span>
      </div>
      <div className="catalog-tools">
        <label className="search-field">
          <Icon name="search" size={19} />
          <input
            aria-label="Поиск специалиста"
            type="search"
            placeholder="Имя или тема"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select aria-label="Сортировка специалистов" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="rating">По рейтингу</option>
          <option value="price">Сначала дешевле</option>
        </select>
      </div>
      <div className="category-filters" aria-label="Направления">
        <button
          aria-pressed={category === 'all'}
          className={category === 'all' ? 'on' : ''}
          onClick={() => setCategory('all')}
        >
          Все специалисты
        </button>
        {Object.entries(CATS).map(([id, title]) => (
          <button
            key={id}
            aria-pressed={category === id}
            className={category === id ? 'on' : ''}
            onClick={() => setCategory(id)}
          >
            <Icon name={id} size={15} />
            {title}
          </button>
        ))}
      </div>
      {listError && (
        <p className="err" role="alert">
          {listError}
        </p>
      )}
      <div className="specialist-grid">
        {filtered.map((op) => (
          <article className="specialist-card" key={op.id}>
            <div className="specialist-info">
              <div className="directory-person">
                <Portrait user={op} className="specialist-initials" />
                <div>
                  <h3>{op.name}</h3>
                  <div className="directory-meta">
                    <span className={`availability ${op.busy || !op.online ? 'busy' : ''}`}>
                      <i />
                      {op.busy ? 'На звонке' : op.online ? 'В сети' : 'Не в сети'}
                    </span>
                    {op.rating ? (
                      <span className="directory-rating">
                        <Icon name="star" size={14} fill />
                        {op.rating.toFixed(1)}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
              <Qualification op={op} />
              <p className="specialist-category">
                {CATS[op.category || ''] || 'Специалист'}
                {op.experienceYears ? ` · ${yearsLabel(op.experienceYears)} практики` : ''}
              </p>
              <p className="specialist-about">
                {op.about || 'Познакомьтесь со специалистом и расскажите, что вас волнует.'}
              </p>
              <button
                className="details-link"
                onClick={() => {
                  setErr('');
                  setSelected(op);
                }}
              >
                О специалисте <Icon name="arrow" size={15} />
              </button>
              {err && failedId === op.id && !selected && (
                <p className="err" role="alert">
                  {err}
                </p>
              )}
              <div className="specialist-footer">
                {previewOnly(op) ? (
                  <span className="preview-only">Только просмотр</span>
                ) : (
                  <div className="directory-prices">
                    {op.acceptsCalls !== false && (
                      <span>
                        <b>{rub(op.pricePerMinute || 0)}</b> / мин
                      </span>
                    )}
                    {op.acceptsChat && (
                      <span>
                        <b>{rub(op.pricePerMessage || 0)}</b> / 500 знаков
                      </span>
                    )}
                  </div>
                )}
                <ContactActions op={op} disabled={starting !== null} onCall={(kind) => call(op.id, kind)} />
              </div>
            </div>
          </article>
        ))}
      </div>
      {ops === null && !listError && (
        <div className="catalog-loading" role="status">
          Подбираем специалистов…
        </div>
      )}
      {ops !== null && filtered.length === 0 && (
        <div className="empty-state">
          <Icon name="search" size={32} />
          <h3>{ops.length ? 'Никого не нашли' : 'Сейчас специалисты отдыхают'}</h3>
          <p>
            {ops.length
              ? 'Попробуйте другое имя или направление.'
              : 'Загляните чуть позже — здесь появятся те, кто готов поговорить.'}
          </p>
          {(search || category !== 'all') && (
            <button
              className="tiny"
              onClick={() => {
                setSearch('');
                setCategory('all');
              }}
            >
              Сбросить фильтры
            </button>
          )}
        </div>
      )}
      <div className="cab-reassurance">
        <Icon name="shield" size={20} />
        <span>Вы сами решаете, сколько длится разговор. Цена видна до звонка.</span>
      </div>
      {selected && (
        <SpecialistDetails
          specialist={selected}
          error={err}
          onClose={closeDetails}
          onCall={(kind) => call(selected.id, kind)}
          disabled={starting !== null}
        />
      )}
    </>
  );
}
function yearsLabel(n: number) {
  const form = new Intl.PluralRules('ru').select(n);
  return n + ' ' + (form === 'one' ? 'год' : form === 'few' ? 'года' : 'лет');
}
function SpecialistDetails({
  specialist: op,
  error,
  onClose,
  onCall,
  disabled,
}: {
  specialist: User;
  error: string;
  onClose: () => void;
  onCall: (kind: 'audio' | 'video') => void;
  disabled: boolean;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const buttons = Array.from(
        document.querySelectorAll<HTMLElement>(
          '.specialist-dialog button:not(:disabled), .specialist-dialog input:not(:disabled)',
        ),
      );
      const first = buttons[0],
        last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      previous?.focus();
    };
  }, [onClose]);
  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <section
        className="specialist-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="specialist-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button ref={closeRef} className="dialog-close" onClick={onClose} aria-label="Закрыть карточку">
          ×
        </button>
        <div className="expert-head">
          <Portrait user={op} className="expert-photo" />
          <div>
            <p className="expert-role">{CATS[op.category || ''] || 'Специалист'}</p>
            <h2 id="specialist-title">{op.name}</h2>
            <Qualification op={op} />
            <div className="expert-meta">
              <span>{op.busy ? 'На звонке' : op.online ? 'В сети' : 'Не в сети'}</span>
              {op.rating ? <span>★ {op.rating.toFixed(1)}</span> : null}
            </div>
          </div>
        </div>
        {op.voiceUri && <Voice src={op.voiceUri} />}
        {op.about && <p className="expert-bio">{op.about}</p>}
        <dl className="expert-info">
          {op.education && (
            <div>
              <dt>Образование</dt>
              <dd>{op.education}</dd>
            </div>
          )}
          {!!op.experienceYears && (
            <div>
              <dt>Стаж</dt>
              <dd>{yearsLabel(op.experienceYears)}</dd>
            </div>
          )}
        </dl>
        {previewOnly(op) ? (
          <p className="preview-only">
            Только просмотр. Для звонка или переписки выберите специалиста без пометки «Демо».
          </p>
        ) : (
          <div className="expert-rates">
            {op.acceptsCalls !== false && (
              <div>
                <span>Голос и видео</span>
                <strong>{rub(op.pricePerMinute || 0)} / мин</strong>
              </div>
            )}
            {op.acceptsChat && (
              <div>
                <span>Чат · до 500 символов</span>
                <strong>{rub(op.pricePerMessage || 0)} / сообщение</strong>
              </div>
            )}
          </div>
        )}
        {error && (
          <p className="err" role="alert">
            {error}
          </p>
        )}
        <ContactActions op={op} disabled={disabled} onCall={onCall} />
      </section>
    </div>
  );
}
function CallHistory({ user }: { user: User }) {
  const [calls, setCalls] = useState<Call[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<Call[]>('GET', '/v1/calls')
      .then(setCalls)
      .catch((e) => setError(failureOf(e)));
  }, []);
  const status: Record<string, string> = {
    ended: 'Завершён',
    missed: 'Пропущен',
    declined: 'Отклонён',
    canceled: 'Отменён',
    ringing: 'Вызов',
    active: 'На линии',
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ВАШИ РАЗГОВОРЫ</p>
          <h1>Мои звонки</h1>
          <p className="lead">История встреч и время, которое вы посвятили себе.</p>
        </div>
      </div>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      {calls === null && !error && <p role="status">Загружаем историю…</p>}
      {calls?.length === 0 && (
        <div className="empty-state">
          <Icon name="phone" size={32} />
          <h3>Ваш первый разговор ещё впереди</h3>
          <p>После звонка здесь появятся его продолжительность и стоимость.</p>
        </div>
      )}
      <div className="history-list">
        {calls?.map((call) => (
          <article key={call.id} className="history-row">
            <span className="history-icon">
              <Icon name={call.kind === 'video' ? 'video' : 'phone'} size={21} />
            </span>
            <div>
              <h3>{(user.role === 'operator' ? call.clientName : call.operatorName) || 'Разговор'}</h3>
              <p>
                {call.kind === 'video' ? 'Видеозвонок' : 'Голосовой звонок'} ·{' '}
                {new Date(call.createdAt).toLocaleDateString('ru-RU')} · {Math.floor(call.billedSeconds / 60)}{' '}
                мин {call.billedSeconds % 60} сек
              </p>
            </div>
            <span className="history-status">{status[call.status] || call.status}</span>
            <b>{rub(user.role === 'operator' ? call.operatorShare : call.total)}</b>
          </article>
        ))}
      </div>
    </>
  );
}
function OperatorHome({ user, onUser }: { user: User; onUser: (u: User) => void }) {
  const [err, setErr] = useState('');
  const complete = !!(user.age && user.gender && user.about);
  const toggle = async () => {
    setErr('');
    try {
      onUser(await api<User>('PUT', '/v1/me/online', { online: !user.online }));
    } catch (e) {
      setErr(failureOf(e));
    }
  };
  return (
    <>
      <p className="eyebrow">ВАША ПРАКТИКА</p>
      <h1>Кабинет специалиста</h1>
      <p className="lead">
        {user.online
          ? 'Вы на линии и можете принимать звонки.'
          : 'Вы не на линии. Новые звонки не поступают.'}{' '}
        Доход {rub(user.earned || 0)}.
      </p>
      {!complete ? <p className="err">Для проверки укажите возраст, пол и информацию о себе.</p> : null}
      {err ? (
        <p className="err" role="alert">
          {err}
        </p>
      ) : null}
      <div
        className="grid"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', marginTop: 18 }}
      >
        <section className="panel">
          <span className="operator-icon">
            <Icon name="phone" size={22} />
          </span>
          <h2>Ваш статус</h2>
          <p className="lead">{user.online ? 'Принимаете звонки' : 'Не в сети'}</p>
          <button
            className="btn solid sm"
            style={{ marginTop: 12 }}
            onClick={toggle}
            disabled={(!complete || !user.canConsult) && !user.online}
          >
            {user.online ? 'Уйти с линии' : 'Выйти на линию'}
          </button>
        </section>
        <section className="panel">
          <span className="operator-icon">
            <Icon name="wallet" size={22} />
          </span>
          <h2>Ваши тарифы</h2>
          {user.acceptsCalls !== false && (
            <p className="lead">Звонки · {rub(user.pricePerMinute || 0)} / мин</p>
          )}
          {user.acceptsChat && <p className="lead">Чат · {rub(user.pricePerMessage || 0)} / сообщение</p>}
          <a className="btn solid sm" style={{ marginTop: 12 }} href="#rates">
            Изменить тарифы
          </a>
        </section>
      </div>
    </>
  );
}
function Profile({
  user,
  onUser,
  onLogout,
}: {
  user: User;
  onUser: (u: User) => void;
  onLogout: () => void;
}) {
  const [name, setName] = useState(user.name);
  const [age, setAge] = useState(user.age ? String(user.age) : '');
  const [gender, setGender] = useState(user.gender || '');
  const [about, setAbout] = useState(user.about || '');
  const [category, setCategory] = useState(user.category || 'psychology');
  const [education, setEducation] = useState(user.education || '');
  const [years, setYears] = useState(user.experienceYears ? String(user.experienceYears) : '');
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);
  const save = async () => {
    setErr('');
    setOk(false);
    try {
      const body: Record<string, unknown> = { name, age: Number(age), gender, about: about.trim() };
      if (user.role === 'operator') {
        body.category = category;
        body.education = education;
        if (years) body.experienceYears = Number(years);
      }
      onUser(await api<User>('PATCH', '/v1/me', body));
      setOk(true);
    } catch (e) {
      setErr(failureOf(e));
    }
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ДАВАЙТЕ ПОЗНАКОМИМСЯ</p>
          <h1>Мой профиль</h1>
          <p className="lead">Немного о вас — для более личного разговора.</p>
        </div>
      </div>
      <div className="profile-layout">
        <section className="profile-form panel">
          <h2>Личные данные</h2>
          <p className="lead">{user.email}</p>
          <form
            className="form"
            style={{ marginTop: 18 }}
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <label>
              Имя
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                maxLength={80}
              />
            </label>
            <label>
              Возраст
              <input
                value={age}
                onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))}
                inputMode="numeric"
              />
            </label>
            <label>
              Пол
              <select value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="">Не указан</option>
                <option value="female">Женский</option>
                <option value="male">Мужской</option>
                <option value="other">Другой</option>
              </select>
            </label>
            <label>
              О себе
              <textarea maxLength={600} value={about} onChange={(e) => setAbout(e.target.value)} />
            </label>
            {user.role === 'operator' ? (
              <>
                <label>
                  Направление
                  <select value={category} onChange={(e) => setCategory(e.target.value)}>
                    {Object.entries(CATS).map(([id, title]) => (
                      <option key={id} value={id}>
                        {title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Образование
                  <input maxLength={200} value={education} onChange={(e) => setEducation(e.target.value)} />
                </label>
                <label>
                  Лет практики
                  <input
                    value={years}
                    onChange={(e) => setYears(e.target.value.replace(/\D/g, '').slice(0, 2))}
                  />
                </label>
              </>
            ) : null}
            {err ? (
              <p className="err" role="alert">
                {err}
              </p>
            ) : null}
            {ok &&
              (user.role === 'operator' ? (
                <p className="tag ok">
                  Сохранено. <a href="/app">Перейти к проверке анкеты</a>
                </p>
              ) : (
                <p className="tag ok">Сохранено</p>
              ))}
            <button className="btn solid" type="submit">
              Сохранить
            </button>
          </form>
        </section>
        <aside className="profile-summary panel">
          <ProfileMedia user={user} onUser={onUser} />
          <h2>{name || 'Ваше имя'}</h2>
          <span className="subtle-badge">{user.role === 'operator' ? CATS[category] : 'Личный аккаунт'}</span>
          <div className="profile-completion">
            <div>
              <b>Ваш профиль</b>
              <span>{[name, age, gender, about].filter(Boolean).length} из 4</span>
            </div>
            <progress max={4} value={[name, age, gender, about].filter(Boolean).length} />
            <p>
              {user.role === 'operator'
                ? 'Заполненная анкета помогает клиентам выбрать своего специалиста.'
                : 'Расскажите о себе столько, сколько вам комфортно.'}
            </p>
          </div>
          <div className="profile-privacy">
            <Icon name="lock" size={19} />
            <p>Вы можете изменить данные в любой момент.</p>
          </div>
          <button className="profile-logout" onClick={onLogout}>
            Выйти из аккаунта
          </button>
        </aside>
      </div>
    </>
  );
}
function Wallet({ user, onUser }: { user: User; onUser: (u: User) => void }) {
  const [list, setList] = useState<Tx[] | null>(null);
  const [err, setErr] = useState('');
  const [amount, setAmount] = useState(500);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const load =
      user.role === 'operator'
        ? api<Call[]>('GET', '/v1/calls').then((calls) =>
            calls
              .filter((call) => call.operatorShare > 0)
              .map((call) => ({
                id: call.id,
                type: 'earning',
                amount: call.operatorShare,
                title: `Консультация · ${call.clientName || 'Клиент'}`,
                createdAt: call.createdAt,
              })),
          )
        : api<Tx[]>('GET', '/v1/wallet/transactions');
    load.then(setList).catch((e) => setErr(failureOf(e)));
  }, [user.role]);
  const topup = async () => {
    setErr('');
    setBusy(true);
    try {
      const res = await api<{
        balance: number;
      }>('POST', '/v1/wallet/topup', { amount: amount * 100 });
      onUser({ ...user, balance: res.balance });
      setList(await api<Tx[]>('GET', '/v1/wallet/transactions'));
    } catch (e) {
      setErr(failureOf(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">ВСЁ ПОД КОНТРОЛЕМ</p>
          <h1>{user.role === 'operator' ? 'Мой доход' : 'Мой баланс'}</h1>
          <p className="lead">Прозрачно до последней секунды.</p>
        </div>
      </div>
      <div className="wallet-layout">
        <section className="wallet-card">
          <span>
            <Icon name="wallet" size={21} />
            {user.role === 'operator' ? 'Заработано' : 'Доступно для разговоров'}
          </span>
          <strong>{rub(user.role === 'operator' ? user.earned || 0 : user.balance || 0)}</strong>
          <p>
            {user.role === 'operator'
              ? 'Начисления за проведённые консультации'
              : 'Ваш баланс не сгорает. Используйте его в своём темпе.'}
          </p>
          <span className="wallet-wordmark">Феникс</span>
        </section>
        <section className="wallet-topup panel">
          {user.role !== 'operator' ? (
            <>
              <h2>Пополнить баланс</h2>
              <p className="lead">Выберите удобную сумму.</p>
              <div className="amount-options">
                {[300, 500, 1000, 2000].map((value) => (
                  <button
                    key={value}
                    className={amount === value ? 'on' : ''}
                    onClick={() => setAmount(value)}
                  >
                    {value.toLocaleString('ru-RU')} ₽
                  </button>
                ))}
              </div>
              <button className="btn solid" disabled={busy} onClick={topup}>
                {busy ? 'Подождите…' : `Пополнить на ${amount.toLocaleString('ru-RU')} ₽`}
                <Icon name="arrow" size={18} />
              </button>
            </>
          ) : (
            <>
              <h2>Ваша работа в цифрах</h2>
              <p className="lead">
                Каждая оплаченная секунда отражается в начислениях. Подробности — в истории операций ниже.
              </p>
              <Icon name="chart" size={44} />
            </>
          )}
        </section>
      </div>
      {err && (
        <p className="err" role="alert">
          {err}
        </p>
      )}
      <div className="catalog-heading">
        <div>
          <h2>{user.role === 'operator' ? 'Начисления за консультации' : 'История операций'}</h2>
          <p>{user.role === 'operator' ? 'По последним 100 звонкам' : 'Пополнения и расчёты за разговоры'}</p>
        </div>
        <Icon name="clock" size={22} />
      </div>
      {list === null && !err && <p role="status">Загружаем операции…</p>}
      <div className="transaction-list">
        {list?.map((t) => (
          <article className="transaction-row" key={t.id}>
            <span className={t.amount > 0 ? 'transaction-icon credit' : 'transaction-icon'}>
              <Icon name={t.amount > 0 ? 'wallet' : 'phone'} size={20} />
            </span>
            <div>
              <h3>{t.title}</h3>
              <p>
                {new Date(t.createdAt).toLocaleString('ru-RU', {
                  day: 'numeric',
                  month: 'long',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>
            <b className={t.amount > 0 ? 'credit' : ''}>
              {t.amount > 0 ? '+' : ''}
              {rub(t.amount)}
            </b>
          </article>
        ))}
      </div>
      {list?.length === 0 && (
        <div className="empty-state">
          <Icon name="wallet" size={32} />
          <h3>Здесь пока тихо</h3>
          <p>После первой операции её дата и сумма появятся в истории.</p>
        </div>
      )}
    </>
  );
}
function CallRoom({
  user,
  live,
  peerRef,
  pendingSignals,
  onLeave,
}: {
  user: User;
  live: PreparedCall & { offerer: boolean };
  peerRef: {
    current: PeerCall | null;
  };
  pendingSignals: {
    current: Signal[];
  };
  onLeave: () => void;
}) {
  const localRef = useRef<HTMLVideoElement>(null);
  const remoteRef = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  const [connection, setConnection] = useState<RTCPeerConnectionState>('new');
  const [muted, setMuted] = useState(false);
  const [cam, setCam] = useState(false);
  const [seconds, setSeconds] = useState(live.call.billedSeconds || 0);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const call = live.call;
  const over = ['ended', 'declined', 'missed', 'canceled'].includes(call.status);
  const peerName = user.role === 'operator' ? call.clientName : call.operatorName;
  useEffect(() => {
    const local = localRef.current;
    const remote = remoteRef.current;
    if (!local || !remote) return;
    const peer = new PeerCall(call.id, live.join.iceServers, live.offerer, local, remote);
    peerRef.current = peer;
    peer.onError = () => {
      if (peerRef.current === peer) setErr(connectionError);
    };
    peer.onStateChange = setConnection;
    for (const signal of pendingSignals.current.splice(0)) void peer.onSignal(signal);
    void peer.open(live.stream).catch(peer.onError);
    return () => {
      peer.stop();
      if (peerRef.current === peer) peerRef.current = null;
    };
  }, [call.id, live.stream, live.offerer, live.join.iceServers, peerRef, pendingSignals]);
  useEffect(() => {
    void peerRef.current?.setActive(call.status === 'active');
  }, [call.status, peerRef, call.id]);
  useEffect(() => {
    if (call.status !== 'active') return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [call.status]);
  useEffect(() => {
    if (!over) return;
    stopStream(live.stream);
    peerRef.current?.stop();
    peerRef.current = null;
    if (localRef.current) localRef.current.srcObject = null;
    if (remoteRef.current) remoteRef.current.srcObject = null;
  }, [over, peerRef, live.stream]);
  const hangup = async () => {
    try {
      await api('POST', `/v1/calls/${call.id}/end`);
    } catch (e) {
      setErr(failureOf(e));
    }
  };
  const sendReview = async () => {
    if (!rating) return;
    try {
      await api('POST', `/v1/calls/${call.id}/review`, { rating, comment });
      onLeave();
    } catch (e) {
      setErr(failureOf(e));
    }
  };
  const duration = over ? call.billedSeconds : Math.max(seconds, call.billedSeconds);
  const amount = user.role === 'operator' ? call.operatorShare : call.total;
  return (
    <>
      <div className="call-stage">
        <video ref={remoteRef} autoPlay playsInline />
        <video
          ref={localRef}
          className={call.kind === 'video' ? 'local' : 'local off'}
          autoPlay
          playsInline
          muted
        />
        {call.kind === 'audio' && call.status === 'active' ? (
          <div className="audio-call">
            <div className="avatar">{peerName?.slice(0, 1) || 'Ф'}</div>
            <h2>{peerName || 'Собеседник'}</h2>
            <p>
              {connection === 'connected'
                ? 'Аудиозвонок'
                : connection === 'failed'
                  ? 'Не удалось соединиться'
                  : 'Соединяем с собеседником…'}
            </p>
          </div>
        ) : null}
        {call.status !== 'active' ? (
          <div className="wait">
            <h2>{peerName || 'Собеседник'}</h2>
            <p>
              {call.status === 'ringing' ? (live.offerer ? 'Вызов…' : 'Подключение…') : 'Звонок завершён'}
            </p>
          </div>
        ) : null}
      </div>
      {err ? (
        <p className="err" role="alert">
          {err}
        </p>
      ) : null}
      <div className="meter">
        <div>
          <div className="tag">Время</div>
          <b>
            {Math.floor(duration / 60)}:{String(duration % 60).padStart(2, '0')}
          </b>
        </div>
        <div>
          <div className="tag">{user.role === 'operator' ? 'Начислено' : 'Списано'}</div>
          <b>{rub(amount)}</b>
        </div>
        <div>
          <div className="tag">Ставка</div>
          <b>{rub(call.pricePerMinute)}/мин</b>
        </div>
      </div>
      {!over ? (
        <div className="row call-controls" style={{ marginTop: 14 }}>
          <button
            className="tiny"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              peerRef.current?.mute(next);
            }}
          >
            {muted ? 'Включить микрофон' : 'Выключить микрофон'}
          </button>
          {call.kind === 'video' ? (
            <button
              className="tiny"
              onClick={() => {
                const next = !cam;
                setCam(next);
                peerRef.current?.camera(next);
              }}
            >
              {cam ? 'Включить камеру' : 'Выключить камеру'}
            </button>
          ) : null}
          <button className="btn solid sm" onClick={hangup}>
            Завершить
          </button>
        </div>
      ) : (
        <div style={{ marginTop: 16 }}>
          {user.role === 'client' && call.status === 'ended' && !call.reviewed ? (
            <div className="panel">
              <h2>Как прошёл разговор?</h2>
              <div className="stars">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    className={n <= rating ? 'on' : ''}
                    type="button"
                    onClick={() => setRating(n)}
                  >
                    ★
                  </button>
                ))}
              </div>
              <label>
                Отзыв
                <textarea value={comment} onChange={(e) => setComment(e.target.value)} />
              </label>
              <button className="btn solid sm" style={{ marginTop: 10 }} onClick={sendReview}>
                Отправить
              </button>
            </div>
          ) : (
            <button className="btn solid sm" onClick={onLeave}>
              Готово
            </button>
          )}
        </div>
      )}
    </>
  );
}
function decline(id: string) {
  return api('POST', `/v1/calls/${id}/decline`);
}
function accept(id: string) {
  return api<Started>('POST', `/v1/calls/${id}/accept`);
}
