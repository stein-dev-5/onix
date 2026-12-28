import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
const productionHost = 'https://fenix.80-71-224-68.sslip.io';
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || productionHost).replace(/\/$/, '');
const TOKEN_KEY = 'onix.token';
let token: string | null = null;
let onUnauthorized: ((message?: string) => void) | null = null;
export class ApiError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
  ) {
    super(message);
  }
}
export function setUnauthorizedHandler(fn: ((message?: string) => void) | null) {
  onUnauthorized = fn;
}
export function getToken(): string | null {
  return token;
}
export async function loadToken(): Promise<string | null> {
  token = Platform.OS === 'web' ? localStorage.getItem(TOKEN_KEY) : await SecureStore.getItemAsync(TOKEN_KEY);
  return token;
}
export async function saveToken(value: string | null): Promise<void> {
  token = value;
  if (Platform.OS === 'web') {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  } else if (value) {
    await SecureStore.setItemAsync(TOKEN_KEY, value);
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
}
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export async function http<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    isForm || path.endsWith('/verification/materials') ? 60000 : 15000,
  );
  let res: Response;
  try {
    res = await fetch(`${API_URL}/v1${path}`, {
      method,
      signal: controller.signal,
      headers: {
        ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch {
    const message = controller.signal.aborted
      ? 'Сервер не отвечает. Проверьте интернет и попробуйте ещё раз.'
      : 'Нет связи с сервером. Проверьте интернет.';
    throw new ApiError(message, 'network', 0);
  } finally {
    clearTimeout(timeout);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  return readResponse<T>(res.status, data);
}
export function readResponse<T>(status: number, data: unknown): T {
  if (status < 200 || status >= 300) {
    const response = data as { error?: { code?: string; message?: string } } | null;
    const err = response?.error;
    const message = typeof err?.message === 'string' && /[а-яё]/i.test(err.message) ? err.message : undefined;
    if (token && status === 401) onUnauthorized?.();
    if (token && status === 403 && err?.code === 'blocked') onUnauthorized?.(message);
    const fallback =
      status === 413
        ? 'Файл слишком большой'
        : status === 401
          ? 'Войдите в аккаунт ещё раз.'
          : status === 429
            ? 'Слишком много попыток. Попробуйте позже.'
            : 'Не удалось выполнить запрос. Попробуйте ещё раз.';
    throw new ApiError(message ?? fallback, err?.code ?? 'unknown', status);
  }
  return data as T;
}
