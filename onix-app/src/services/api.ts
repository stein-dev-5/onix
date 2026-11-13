/**
 * Феникс API client (Go server in ../onix-server). Money is always kopecks.
 */
import type {
  CallKind,
  CallSession,
  CategoryId,
  Gender,
  Join,
  Lesson,
  OperatorUser,
  Review,
  Role,
  Transaction,
  User,
} from '../types';
import { http, loadToken, saveToken } from './http';

export { ApiError } from './http';

// ─── Auth ────────────────────────────────────────────────────────────────────

export interface RegisterInput {
  role: Role;
  name: string;
  email: string;
  password: string;
}

interface AuthResponse {
  token: string;
  user: User;
}

export async function register(input: RegisterInput): Promise<User> {
  const r = await http<AuthResponse>('POST', '/auth/register', input);
  await saveToken(r.token);
  return r.user;
}

export async function login(email: string, password: string): Promise<User> {
  const r = await http<AuthResponse>('POST', '/auth/login', { email, password });
  await saveToken(r.token);
  return r.user;
}

export async function logout(): Promise<void> {
  await saveToken(null);
}

export async function restoreSession(): Promise<User | null> {
  if (!(await loadToken())) return null;
  try {
    return await getMe();
  } catch (e) {
    if ((e as { status?: number }).status === 401) await saveToken(null);
    throw e;
  }
}

// ─── Profile ─────────────────────────────────────────────────────────────────

export function getMe(): Promise<User> {
  return http<User>('GET', '/me');
}

/** Empty string / 0 clears a field. */
export interface ProfilePatch {
  name?: string;
  age?: number;
  gender?: Gender | '';
  about?: string;
  category?: CategoryId;
  education?: string;
  experienceYears?: number;
}

export function updateProfile(patch: ProfilePatch): Promise<User> {
  return http<User>('PATCH', '/me', patch);
}

export function uploadAvatar(uri: string, mimeType = 'image/jpeg'): Promise<User> {
  const form = new FormData();
  const ext = mimeType.split('/')[1] ?? 'jpg';
  // React Native's FormData accepts { uri, name, type } file descriptors.
  form.append('file', { uri, name: `avatar.${ext}`, type: mimeType } as unknown as Blob);
  return http<User>('POST', '/me/avatar', form);
}

export function registerDevice(token: string, platform: 'android' | 'ios', nativeCalls = false): Promise<void> {
  return http<void>('POST', '/me/devices', { token, platform, nativeCalls });
}

// ─── Operators ───────────────────────────────────────────────────────────────

export function setOnline(online: boolean): Promise<OperatorUser> {
  return http<OperatorUser>('PUT', '/me/online', { online });
}

export function setPrice(pricePerMinute: number): Promise<OperatorUser> {
  return http<OperatorUser>('PUT', '/me/price', { pricePerMinute });
}

export function listOperators(filter: { category?: CategoryId; online?: boolean } = {}): Promise<OperatorUser[]> {
  const q = new URLSearchParams();
  if (filter.category) q.set('category', filter.category);
  if (filter.online) q.set('online', 'true');
  const qs = q.toString();
  return http<OperatorUser[]>('GET', `/operators${qs ? `?${qs}` : ''}`);
}

export function getOperator(id: string): Promise<OperatorUser> {
  return http<OperatorUser>('GET', `/operators/${id}`);
}

// ─── Wallet ──────────────────────────────────────────────────────────────────

/** Dev-only direct credit (server DEV_TOPUP=true). Production goes through the acquirer. */
export async function topUp(amount: number): Promise<number> {
  return (await http<{ balance: number }>('POST', '/wallet/topup', { amount })).balance;
}

export function listTransactions(): Promise<Transaction[]> {
  return http<Transaction[]>('GET', '/wallet/transactions');
}

// ─── Calls ───────────────────────────────────────────────────────────────────

export interface StartedCall {
  call: CallSession;
  join: Join;
}

export function startCall(operatorId: string, kind: CallKind): Promise<StartedCall> {
  return http<StartedCall>('POST', '/calls', { operatorId, kind });
}

export function acceptCall(id: string): Promise<StartedCall> {
  return http<StartedCall>('POST', `/calls/${id}/accept`);
}

export function declineCall(id: string): Promise<CallSession> {
  return http<CallSession>('POST', `/calls/${id}/decline`);
}

export function endCall(id: string): Promise<CallSession> {
  return http<CallSession>('POST', `/calls/${id}/end`);
}

export function joinCall(id: string): Promise<Join> {
  return http<Join>('POST', `/calls/${id}/join`);
}

export function getCall(id: string): Promise<CallSession> {
  return http<CallSession>('GET', `/calls/${id}`);
}

export function listCalls(): Promise<CallSession[]> {
  return http<CallSession[]>('GET', '/calls');
}

// ─── Lessons ─────────────────────────────────────────────────────────────────

export function listLessons(): Promise<Lesson[]> {
  return http<Lesson[]>('GET', '/lessons');
}

export async function getLesson(id: string): Promise<Lesson | null> {
  return (await listLessons()).find((l) => l.id === id) ?? null;
}

// ─── Reviews & favorites ─────────────────────────────────────────────────────

export function reviewCall(id: string, rating: number, comment: string): Promise<void> {
  return http<void>('POST', `/calls/${id}/review`, { rating, comment });
}

export function listReviews(operatorId: string): Promise<Review[]> {
  return http<Review[]>('GET', `/operators/${operatorId}/reviews`);
}

export function setFavorite(operatorId: string, on: boolean): Promise<void> {
  return http<void>(on ? 'PUT' : 'DELETE', `/operators/${operatorId}/favorite`);
}

// ─── Support ─────────────────────────────────────────────────────────────────

export type ReportReason = 'rude' | 'no_help' | 'technical' | 'fraud' | 'inappropriate' | 'billing' | 'other';

export function reportCall(id: string, reason: ReportReason, comment: string): Promise<{ id: string }> {
  return http<{ id: string }>('POST', `/calls/${id}/report`, { reason, comment });
}

export type CallDiagnostic =
  | 'screen_opened'
  | 'screen_closed'
  | 'media_joining'
  | 'media_joined'
  | 'media_error'
  | 'permission_denied'
  | 'remote_joined'
  | 'remote_left'
  | 'app_background'
  | 'app_foreground';

/** Fire-and-forget line in the call's support log; never throws. */
export function logCallEvent(id: string, type: CallDiagnostic, details?: Record<string, string | number | boolean>) {
  http<void>('POST', `/calls/${id}/events`, { type, details }).catch(() => {});
}

export { http as workflowHTTP } from './http';
