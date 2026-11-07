import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';

import * as api from '../services/api';
import { getToken, setUnauthorizedHandler } from '../services/http';
import { registerForPush } from '../services/push';
import { connectRealtime, disconnectRealtime, subscribe } from '../services/realtime';
import type { User } from '../types';

interface AuthState {
  user: User | null;
  ready: boolean;
  /** Set when the saved session could not be checked (e.g. server unreachable). */
  bootError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: api.RegisterInput) => Promise<void>;
  signOut: () => Promise<void>;
  /** Replace the cached user after any mutation returned by the API. */
  setUser: (user: User) => void;
  /** Re-read the current user (balance, online status, ...). */
  refresh: () => Promise<void>;
  retryBoot: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [bootAttempt, setBootAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    api
      .restoreSession()
      .then((u) => {
        if (!alive) return;
        setUserState(u);
        setBootError(null);
      })
      .catch((e: Error) => alive && setBootError(e.message))
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [bootAttempt]);

  const signOut = useCallback(async () => {
    await api.logout();
    setUserState(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler((message) => {
      api.logout().then(() => setUserState(null));
      if (message) Alert.alert('Доступ закрыт', message);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Realtime + push follow the logged-in user.
  const userId = user?.id;
  useEffect(() => {
    const token = getToken();
    if (!userId || !token) {
      disconnectRealtime();
      return;
    }
    connectRealtime(token);
    registerForPush();
    const offBalance = subscribe('balance.updated', (d: { balance: number }) =>
      setUserState((u) => (u && u.role === 'client' ? { ...u, balance: d.balance } : u)),
    );
    const offBilled = subscribe('call.billed', (d: { balance?: number }) => {
      if (d.balance === undefined) return;
      setUserState((u) => (u && u.role === 'client' ? { ...u, balance: d.balance! } : u));
    });
    return () => {
      offBalance();
      offBilled();
    };
  }, [userId]);

  const signIn = useCallback(async (email: string, password: string) => {
    setUserState(await api.login(email, password));
  }, []);

  const signUp = useCallback(async (input: api.RegisterInput) => {
    setUserState(await api.register(input));
  }, []);

  const refresh = useCallback(async () => {
    if (!getToken()) return;
    try {
      setUserState(await api.getMe());
    } catch {
      // keep the cached user; screens show their own errors
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      ready,
      bootError,
      signIn,
      signUp,
      signOut,
      setUser: setUserState,
      refresh,
      retryBoot: () => {
        setReady(false);
        setBootAttempt((n) => n + 1);
      },
    }),
    [user, ready, bootError, signIn, signUp, signOut, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
