import { useCallback, useEffect, useRef, useState } from 'react';
import {
  api,
  openSocket,
  rub,
  setToken,
  token,
  type Call,
  type Join,
  type Started,
  type Tx,
  type User,
} from './api';
import './cabinet.css';
import { ChatDesk, FinancePanel, SecurityPanel, SupportDesk, VerificationPanel } from './workflows';
import { PeerCall, type Signal } from './peer';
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
  const [live, setLive] = useState<{
    call: Call;
    join: Join;
    offerer: boolean;
  } | null>(null);
  const peer = useRef<PeerCall | null>(null);
  const pendingSignals = useRef<Signal[]>([]);
  const userId = user?.id;
  const go = (next: Screen, path: string) => {
    history.pushState(null, '', path);
    setScreen(next);
  };
  useEffect(() => {
    const onPop = () => setScreen(page());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    if (!token()) return;
    api<User>('GET', '/v1/me')
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (!userId) return;
    return openSocket((type, data) => {
      if (type === 'call.incoming') setIncoming(data as Call);
      if (type === 'call.canceled' || type === 'call.missed' || type === 'call.ended') {
        const c = data as Call;
        setIncoming((cur) => (cur?.id === c.id ? null : cur));
      }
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
        peer.current?.setActive(true);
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
        <div className="sidebar-note">
          <Icon name="psychology" size={26} />
          <b>В своём темпе</b>
          <p>Здесь можно остановиться, выдохнуть и поговорить.</p>
        </div>
        <button
          className="sidebar-user"
          disabled={navigatingCall}
          onClick={() => go('profile', '/app/profile')}
        >
          <span className="avatar">{user.name.slice(0, 1)}</span>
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
              Ваше пространство поддержки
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
            <span className="topbar-avatar">{user.name.slice(0, 1)}</span>
          </div>
        </header>
        <main className="cab-main">
          {callActionError && (
            <p className="err" role="alert">
              {callActionError}
            </p>
          )}
          {incoming && screen !== 'call' ? (
            <div className="banner">
              <div>
                <b>{incoming.clientName || 'Клиент'}</b> звонит ·{' '}
                {incoming.kind === 'video' ? 'видео' : 'голос'}
              </div>
              <div className="row">
                <button
                  className="tiny"
                  onClick={() =>
                    decline(incoming.id)
                      .then(() => setIncoming(null))
                      .catch((e) => setCallActionError(e.message))
                  }
                >
                  Отклонить
                </button>
                <button
                  className="btn solid sm"
                  onClick={() =>
                    accept(incoming.id)
                      .then((s) => {
                        setIncoming(null);
                        setLive({ call: s.call, join: s.join, offerer: false });
                        go('call', `/app/call/${s.call.id}`);
                      })
                      .catch((e) => setCallActionError(e.message))
                  }
                >
                  Ответить
                </button>
              </div>
            </div>
          ) : null}
          {screen === 'home' && user.role !== 'operator' ? (
            <Catalog
              user={user}
              onCall={(s) => {
                setLive({ call: s.call, join: s.join, offerer: true });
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
      history.replaceState(null, '', '/app');
    } catch (e) {
      setErr((e as Error).message);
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
        <section className="auth-intro">
          <span className="auth-intro-tag">
            <i />
            МЕСТО ДЛЯ ВАШЕГО РАЗГОВОРА
          </span>
          <div>
            <p className="auth-intro-caption">Побудьте на своей стороне.</p>
            <h2>
              Выдохните.
              <br />
              Вы уже
              <br />
              <em>не одни.</em>
            </h2>
            <p>
              Иногда всё начинается с простого
              <br />
              «давайте поговорим».
            </p>
          </div>
          <div className="auth-intro-art" aria-hidden>
            <span />
            <span />
            <span />
            <Icon name="psychology" size={75} />
          </div>
          <span className="auth-intro-bottom">Феникс · Поддержка в вашем темпе</span>
        </section>
        <section className="auth-card">
          <a className="auth-back" href="/">
            <Icon name="arrow" size={16} />
            На главную
          </a>
          <div className="auth-form-heading">
            <p className="eyebrow">ВАШЕ ЛИЧНОЕ ПРОСТРАНСТВО</p>
            <h1>{mode === 'login' ? 'Рады видеть вас' : 'Давайте знакомиться'}</h1>
            <p className="lead">
              {mode === 'login'
                ? 'Войдите, чтобы найти своего специалиста и продолжить с того места, где остановились.'
                : 'Создайте аккаунт, чтобы начать первый разговор. Выберите, как хотите присоединиться.'}
            </p>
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
                      Ищу поддержку<small>Хочу поговорить</small>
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
                      Я специалист<small>Хочу помогать</small>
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
              onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
            >
              {mode === 'login' ? 'Нет аккаунта — зарегистрироваться' : 'Уже есть аккаунт — войти'}
            </button>
          </form>
          {mode === 'login' && (
            <a className="auth-recovery" href="/app/forgot-password">
              Забыли пароль?
            </a>
          )}
          <div className="auth-form-note">
            <Icon name="psychology" size={16} />
            <span>Не нужно готовить правильные слова. Просто начните с себя.</span>
          </div>
        </section>
      </main>
    </div>
  );
}
function Catalog({ user, onCall }: { user: User; onCall: (s: Started) => void }) {
  const [ops, setOps] = useState<User[] | null>(null);
  const [err, setErr] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('rating');
  const [today] = useState(() => new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }));
  const [selected, setSelected] = useState<User | null>(null);
  const closeDetails = useCallback(() => setSelected(null), []);
  const [starting, setStarting] = useState<string | null>(null);
  useEffect(() => {
    api<User[]>('GET', '/v1/operators?online=true')
      .then(setOps)
      .catch((e) => setErr(e.message));
  }, []);
  const call = async (id: string, kind: 'audio' | 'video') => {
    setErr('');
    setStarting(id);
    try {
      onCall(await api<Started>('POST', '/v1/calls', { operatorId: id, kind }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setStarting(null);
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
    .sort((a, b) =>
      sort === 'price'
        ? (a.pricePerMinute || 0) - (b.pricePerMinute || 0)
        : (b.rating || 0) - (a.rating || 0),
    );
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">РАДЫ ВАС ВИДЕТЬ</p>
          <h1>Как вы сегодня, {user.name.split(' ')[0]}?</h1>
          <p className="lead">Найдите человека, с которым станет немного легче.</p>
        </div>
        <span className="today-label">{today}</span>
      </div>
      <section className="welcome-panel">
        <div>
          <span className="welcome-tag">
            <i />
            Живой разговор
          </span>
          <h2>
            Не обязательно
            <br />
            справляться в одиночку.
          </h2>
          <p>
            Выберите специалиста, который подходит именно вам.
            <br />
            Голосом или по видео, без долгого ожидания.
          </p>
          <a href="#cab-specialists" className="welcome-link">
            Найти своего специалиста <Icon name="arrow" size={18} />
          </a>
        </div>
        <div className="welcome-art" aria-hidden>
          <span />
          <span />
          <span />
          <Icon name="psychology" size={94} />
        </div>
      </section>
      <div className="catalog-heading" id="cab-specialists">
        <div>
          <h2>Кто сейчас на линии</h2>
          <p>
            {ops === null
              ? 'Ищем свободных специалистов…'
              : `${ops.filter((o) => !o.busy).length} доступны для разговора`}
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
            placeholder="Имя, направление или то, что волнует"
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
        <button className={category === 'all' ? 'on' : ''} onClick={() => setCategory('all')}>
          Все специалисты
        </button>
        {Object.entries(CATS).map(([id, title]) => (
          <button key={id} className={category === id ? 'on' : ''} onClick={() => setCategory(id)}>
            <Icon name={id} size={15} />
            {title}
          </button>
        ))}
      </div>
      {err && (
        <p className="err" role="alert">
          {err}
        </p>
      )}
      <div className="specialist-grid">
        {filtered.map((op, i) => (
          <article className="specialist-card" key={op.id}>
            <div className={`specialist-cover tone-${i % 3}`}>
              <span className="specialist-initials">
                {op.name
                  .split(' ')
                  .slice(0, 2)
                  .map((n) => n[0])
                  .join('')}
              </span>
              <span className={`availability ${op.busy ? 'busy' : ''}`}>
                <i />
                {op.busy ? 'На звонке' : 'На линии'}
              </span>
            </div>
            <div className="specialist-info">
              <div className="specialist-name">
                <h3>{op.name}</h3>
                <span>
                  <Icon name="star" size={14} />
                  {op.rating ? op.rating.toFixed(1) : 'Новый'}
                </span>
              </div>
              <p className="specialist-category">
                {CATS[op.category || ''] || 'Специалист'}
                {op.experienceYears ? ` · ${op.experienceYears} лет практики` : ''}
              </p>
              <p className="specialist-about">
                {op.about || 'Познакомьтесь со специалистом и расскажите, что вас волнует.'}
              </p>
              <button className="details-link" onClick={() => setSelected(op)}>
                О специалисте <Icon name="arrow" size={15} />
              </button>
              <div className="specialist-footer">
                <div>
                  <b>{rub(op.acceptsCalls === false ? op.pricePerMessage || 0 : op.pricePerMinute || 0)}</b>
                  <small>{op.acceptsCalls === false ? 'за сообщение до 500 символов' : 'за минуту'}</small>
                </div>
                <div className="specialist-actions">
                  <button
                    className="voice-button"
                    disabled={!op.online || op.busy || op.acceptsCalls === false || starting !== null}
                    onClick={() => call(op.id, 'audio')}
                  >
                    <Icon name="phone" size={17} />
                    {starting === op.id ? 'Вызов…' : 'Голос'}
                  </button>
                  <button
                    className="video-button"
                    aria-label={`Видео: ${op.name}`}
                    title="Видеозвонок"
                    disabled={!op.online || op.busy || op.acceptsCalls === false || starting !== null}
                    onClick={() => call(op.id, 'video')}
                  >
                    <Icon name="video" size={19} />
                  </button>
                  {op.acceptsChat && (
                    <button
                      className="tiny"
                      disabled={!op.online}
                      onClick={() => location.assign('/app/chats?operator=' + op.id)}
                    >
                      Написать
                    </button>
                  )}
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
      {ops === null && !err && (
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
          onClose={closeDetails}
          onCall={(kind) => call(selected.id, kind)}
          disabled={starting !== null}
        />
      )}
    </>
  );
}
function SpecialistDetails({
  specialist: op,
  onClose,
  onCall,
  disabled,
}: {
  specialist: User;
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
      if (event.key === 'Tab') {
        const buttons = Array.from(
          document.querySelectorAll<HTMLButtonElement>('.specialist-dialog button:not(:disabled)'),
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
        <span className="avatar">{op.name[0]}</span>
        <p className="eyebrow">{CATS[op.category || ''] || 'Специалист'}</p>
        <h2 id="specialist-title">{op.name}</h2>
        <p className="lead">{op.about || 'Специалист пока не добавил описание.'}</p>
        {op.education && (
          <div className="detail-section">
            <h3>Образование</h3>
            <p>{op.education}</p>
          </div>
        )}
        {!!op.experienceYears && <p className="detail-section">Практика: {op.experienceYears} лет</p>}
        <div className="dialog-rate">
          <b>
            {op.acceptsCalls === false
              ? `${rub(op.pricePerMessage || 0)} / сообщение`
              : `${rub(op.pricePerMinute || 0)} / мин`}
          </b>
          <span>Оплата по секундам</span>
        </div>
        <div className="row">
          <button
            className="btn solid sm"
            disabled={op.busy || op.acceptsCalls === false || disabled}
            onClick={() => onCall('audio')}
          >
            <Icon name="phone" size={18} />
            Голос
          </button>
          <button
            className="tiny"
            disabled={op.busy || op.acceptsCalls === false || disabled}
            onClick={() => onCall('video')}
          >
            <Icon name="video" size={18} />
            Видео
          </button>
          {op.acceptsChat && (
            <button
              className="tiny"
              disabled={!op.online}
              onClick={() => location.assign('/app/chats?operator=' + op.id)}
            >
              Написать
            </button>
          )}
        </div>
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
      .catch((e) => setError(e.message));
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
  const [price, setPrice] = useState(String(Math.round((user.pricePerMinute || 6000) / 100)));
  const [err, setErr] = useState('');
  const complete = !!(user.age && user.gender && user.about);
  const toggle = async () => {
    setErr('');
    try {
      onUser(await api<User>('PUT', '/v1/me/online', { online: !user.online }));
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const savePrice = async () => {
    setErr('');
    try {
      onUser(await api<User>('PUT', '/v1/me/price', { pricePerMinute: Math.round(Number(price) * 100) }));
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <>
      <p className="eyebrow">ВАША ПРАКТИКА</p>
      <h1>Кабинет специалиста</h1>
      <p className="lead">
        {user.online ? 'Вы на линии и можете принимать звонки.' : 'Вы не на линии. Клиенты вас не видят.'}{' '}
        Доход {rub(user.earned || 0)}.
      </p>
      {!complete ? (
        <p className="err">Чтобы выйти на линию, заполните возраст, пол и текст о себе в профиле.</p>
      ) : null}
      {err ? <p className="err">{err}</p> : null}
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
            disabled={!complete && !user.online}
          >
            {user.online ? 'Уйти с линии' : 'Выйти на линию'}
          </button>
        </section>
        <section className="panel">
          <span className="operator-icon">
            <Icon name="wallet" size={22} />
          </span>
          <h2>Стоимость консультации</h2>
          <label>
            Рублей в минуту
            <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ''))} />
          </label>
          <button className="btn solid sm" style={{ marginTop: 12 }} onClick={savePrice}>
            Сохранить
          </button>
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
      const body: Record<string, unknown> = { name };
      if (about) body.about = about;
      if (gender) body.gender = gender;
      if (age) body.age = Number(age);
      if (user.role === 'operator') {
        body.category = category;
        body.education = education;
        if (years) body.experienceYears = Number(years);
      }
      onUser(await api<User>('PATCH', '/v1/me', body));
      setOk(true);
    } catch (e) {
      setErr((e as Error).message);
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
              <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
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
              <textarea value={about} onChange={(e) => setAbout(e.target.value)} />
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
                  <input value={education} onChange={(e) => setEducation(e.target.value)} />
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
            {err ? <p className="err">{err}</p> : null}
            {ok ? <p className="tag ok">Сохранено</p> : null}
            <button className="btn solid" type="submit">
              Сохранить
            </button>
          </form>
        </section>
        <aside className="profile-summary panel">
          <span className="profile-avatar">{name.slice(0, 1) || 'Ф'}</span>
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
    load.then(setList).catch((e) => setErr(e.message));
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
      setErr((e as Error).message);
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
  live: {
    call: Call;
    join: Join;
    offerer: boolean;
  };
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
    const peer = new PeerCall(
      call.id,
      live.join.iceServers,
      call.kind === 'video',
      live.offerer,
      local,
      remote,
    );
    peerRef.current = peer;
    peer.onError = (error) => setErr(error.message);
    peer.onStateChange = setConnection;
    for (const signal of pendingSignals.current.splice(0)) void peer.onSignal(signal);
    const alreadyActive = call.status === 'active';
    peer
      .open()
      .then(() => {
        if (alreadyActive) return peer.setActive(true);
      })
      .catch((e: Error) => setErr(e.message || 'Нет доступа к микрофону'));
    return () => {
      peer.stop();
      if (peerRef.current === peer) peerRef.current = null;
    };
  }, [call.id]);
  useEffect(() => {
    void peerRef.current?.setActive(call.status === 'active');
  }, [call.status, peerRef]);
  useEffect(() => {
    if (call.status !== 'active') return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [call.status]);
  useEffect(() => {
    if (!over) return;
    peerRef.current?.stop();
    peerRef.current = null;
    if (localRef.current) localRef.current.srcObject = null;
    if (remoteRef.current) remoteRef.current.srcObject = null;
  }, [over, peerRef]);
  const hangup = async () => {
    try {
      await api('POST', `/v1/calls/${call.id}/end`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const sendReview = async () => {
    if (!rating) return;
    try {
      await api('POST', `/v1/calls/${call.id}/review`, { rating, comment });
      onLeave();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const spent = Math.ceil((call.pricePerMinute * Math.max(seconds, call.billedSeconds)) / 60);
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
      {err ? <p className="err">{err}</p> : null}
      <div className="meter">
        <div>
          <div className="tag">Время</div>
          <b>
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          </b>
        </div>
        <div>
          <div className="tag">{user.role === 'operator' ? 'Начислено' : 'Списано'}</div>
          <b>{rub(user.role === 'operator' ? call.operatorShare || spent : call.total || spent)}</b>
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
