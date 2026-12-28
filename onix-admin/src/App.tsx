import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { api, ApiError, getToken, setLogoutHandler, setToken, type User } from './api';
import { ErrorBoundary } from './ErrorBoundary';
import { AnalyticsPage } from './pages/Analytics';
import { AuditPage } from './pages/Audit';
import { CallDetail } from './pages/CallDetail';
import { CallsPage } from './pages/Calls';
import { Dashboard } from './pages/Dashboard';
import { ReportsPage } from './pages/Reports';
import { UserDetail } from './pages/UserDetail';
import { VerificationsPage, PayoutsPage, SupportPage, SettingsPage } from './pages/Workflows';
import { UsersPage } from './pages/Users';
import { SessionContext, useSession } from './session';
import { Badge, ErrorBox, Spinner } from './ui';
import { useLoad } from './useLoad';
export default function App() {
  const [admin, setAdmin] = useState<User | null>(null);
  const [loadError, setLoadError] = useState('');
  const [checking, setChecking] = useState(() => !!getToken());
  const logout = () => {
    setToken(null);
    setAdmin(null);
  };
  useEffect(() => {
    setLogoutHandler(logout);
    if (!getToken()) return;
    api
      .me()
      .then((u) => (u.role === 'admin' ? setAdmin(u) : logout()))
      .catch((e) => {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) logout();
        else setLoadError('Не удалось открыть панель. Проверьте соединение и повторите попытку.');
      })
      .finally(() => setChecking(false));
    return () => setLogoutHandler(null);
  }, []);
  if (checking) return <Spinner />;
  if (loadError)
    return (
      <main className="pad stack">
        <ErrorBox error={loadError} />
        <button className="btn primary" onClick={() => location.reload()}>
          Повторить
        </button>
      </main>
    );
  if (!admin) return <Login onLogin={setAdmin} />;
  return (
    <SessionContext.Provider value={{ admin, logout }}>
      <BrowserRouter basename="/admin">
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<Dashboard />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="verifications" element={<VerificationsPage />} />
            <Route path="payouts" element={<PayoutsPage />} />
            <Route path="support" element={<SupportPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="users/:id" element={<UserDetail />} />
            <Route path="calls" element={<CallsPage />} />
            <Route path="calls/:id" element={<CallDetail />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="audit" element={<AuditPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </SessionContext.Provider>
  );
}
function Shell() {
  const { admin, logout } = useSession();
  const location = useLocation();
  const { data: stats } = useLoad(() => api.stats(), [], 30000);
  return (
    <div className="shell">
      <aside className="glass sidebar">
        <div className="brand">
          <img className="brand-logo" src={import.meta.env.BASE_URL + 'fenix.png'} alt="" />
          Феникс
        </div>
        <nav className="nav stack" style={{ gap: 2 }}>
          <NavItem to="/" end icon="◎">
            Обзор
          </NavItem>
          <NavItem to="/users" icon="◉">
            Пользователи
          </NavItem>
          <NavItem to="/verifications" icon="✓">
            Проверка анкет
          </NavItem>
          <NavItem to="/payouts" icon="₽">
            Выплаты
          </NavItem>
          <NavItem to="/support" icon="✉">
            Поддержка
          </NavItem>
          <NavItem to="/analytics" icon="▤">
            Отчёты и резервные копии
          </NavItem>
          <NavItem to="/settings" icon="⚙">
            Комиссии и возвраты
          </NavItem>
          <NavItem to="/calls" icon="☏">
            Звонки
            {stats?.callsLive ? (
              <span className="count">
                <Badge tone="success" dot>
                  {stats.callsLive}
                </Badge>
              </span>
            ) : null}
          </NavItem>
          <NavItem to="/reports" icon="⚑">
            Жалобы
            {stats?.openReports ? (
              <span className="count">
                <Badge tone="danger">{stats.openReports}</Badge>
              </span>
            ) : null}
          </NavItem>
          <NavItem to="/audit" icon="≡">
            Журнал действий
          </NavItem>
        </nav>
        <div className="sidebar-foot">
          <div className="faint">{admin.email}</div>
          <button className="btn small" onClick={logout}>
            Выйти
          </button>
        </div>
      </aside>
      <main className="main">
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
          <button
            type="button"
            className="btn small"
            onClick={() => window.dispatchEvent(new Event('fenix:refresh'))}
          >
            ↻ Обновить данные
          </button>
        </div>
        <ErrorBoundary key={location.pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  );
}
function NavItem({
  to,
  icon,
  end,
  children,
}: {
  to: string;
  icon: string;
  end?: boolean;
  children: ReactNode;
}) {
  return (
    <NavLink to={to} end={end}>
      <span aria-hidden style={{ width: 18, textAlign: 'center', opacity: 0.8 }}>
        {icon}
      </span>
      {children}
    </NavLink>
  );
}
function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { token, user } = await api.login(email, password);
      if (user.role !== 'admin') {
        setError('Это не аккаунт администратора');
        return;
      }
      setToken(token);
      onLogin(user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="login">
      <form className="glass stack" onSubmit={submit}>
        <div className="brand" style={{ padding: 0 }}>
          <img className="brand-logo" src={import.meta.env.BASE_URL + 'fenix.png'} alt="" />
          Феникс
        </div>
        <div>
          <h1>Вход в админку</h1>
        </div>
        <label className="field">
          <span>Почта</span>
          <input
            className="input"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>Пароль</span>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <ErrorBox error={error} />
        <button className="btn primary" disabled={busy}>
          {busy ? 'Входим…' : 'Войти'}
        </button>
      </form>
    </div>
  );
}
