import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Base URL of the Onix Go server. Override with EXPO_PUBLIC_API_URL
 * (a real phone needs the computer's LAN IP, e.g. http://192.168.1.10:8080).
 */
export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === 'android' ? 'http://10.0.2.2:8080' : 'http://localhost:8080')
).replace(/\/$/, '');

const TOKEN_KEY = 'onix.token';
let token: string | null = null;
/** Called when the session is no longer valid; `message` is set when the account was blocked. */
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
  let res: Response;
  try {
    res = await fetch(`${API_URL}/v1${path}`, {
      method,
      headers: {
        ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Нет связи с сервером. Проверьте интернет.', 'network', 0);
  }

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = data?.error;
    if (token && res.status === 401) onUnauthorized?.();
    if (token && res.status === 403 && err?.code === 'blocked') onUnauthorized?.(err.message);
    throw new ApiError(err?.message ?? 'Что-то пошло не так', err?.code ?? 'unknown', res.status);
  }
  return data as T;
}
