const TOKEN = 'fenix.token';
export function token(): string | null {
  return localStorage.getItem(TOKEN);
}
export function setToken(value: string | null) {
  if (value) localStorage.setItem(TOKEN, value);
  else localStorage.removeItem(TOKEN);
}
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export function failureOf(error: unknown, fallback = 'Не удалось выполнить действие. Попробуйте ещё раз.') {
  return error instanceof Error && /[а-яё]/i.test(error.message) ? error.message : fallback;
}
export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const t = token();
  if (t) headers.Authorization = `Bearer ${t}`;
  let res: Response;
  const controller = new AbortController();
  const timeout = window.setTimeout(
    () => controller.abort(),
    body instanceof FormData || path.endsWith('/verification/materials') ? 60000 : 20000,
  );
  try {
    res = await fetch(path, {
      method,
      headers,
      signal: controller.signal,
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      controller.signal.aborted
        ? 'Сервер долго не отвечает. Повторите попытку.'
        : 'Нет связи с сервером. Проверьте интернет и попробуйте снова.',
      0,
    );
  } finally {
    window.clearTimeout(timeout);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => undefined);
  if (!res.ok || data === undefined) {
    const fallback: Record<number, string> = {
      401: 'Войдите в аккаунт ещё раз.',
      403: 'Нет доступа к этому действию.',
      413: 'Файл слишком большой. Выберите файл меньшего размера.',
      429: 'Слишком много попыток. Попробуйте чуть позже.',
    };
    const message = data?.error?.message;
    throw new ApiError(
      typeof message === 'string' && /[а-яё]/i.test(message)
        ? message
        : fallback[res.status] || 'Сервис временно недоступен. Попробуйте ещё раз.',
      res.status,
    );
  }
  return data as T;
}
export type User = {
  id: string;
  role: 'client' | 'operator' | 'admin';
  email?: string;
  avatarUri?: string;
  voiceUri?: string;
  name: string;
  balance?: number;
  age?: number;
  gender?: string;
  about?: string;
  category?: string;
  education?: string;
  experienceYears?: number;
  online?: boolean;
  pricePerMinute?: number;
  rating?: number;
  reviewsCount?: number;
  earned?: number;
  canConsult?: boolean;
  materialCheck?: { photo: boolean; voice: boolean; description: boolean };
  verificationStatus?: 'draft' | 'unverified' | 'pending' | 'approved' | 'rejected';
  verificationNote?: string;
  acceptsCalls?: boolean;
  acceptsChat?: boolean;
  pricePerMessage?: number;
  busy?: boolean;
};
export type Call = {
  id: string;
  clientId: string;
  operatorId: string;
  clientName?: string;
  operatorName?: string;
  kind: 'audio' | 'video';
  status: string;
  pricePerMinute: number;
  createdAt: number;
  billedSeconds: number;
  total: number;
  operatorShare: number;
  reviewed: boolean;
  endReason?: string;
};
export type Ice = {
  urls: string;
  username?: string;
  credential?: string;
};
export type Join = {
  callId: string;
  iceServers: Ice[];
};
export type Started = {
  call: Call;
  join: Join;
};
export type Tx = {
  id: string;
  type: string;
  amount: number;
  title: string;
  createdAt: number;
};
let socket: WebSocket | null = null;
let outgoing: {
  at: number;
  payload: object;
}[] = [];
export function sendSignal(payload: object) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
  else outgoing = [...outgoing.slice(-127), { at: Date.now(), payload }];
}
export function openSocket(onEvent: (type: string, data: unknown) => void): () => void {
  const t = token();
  if (!t) return () => {};
  let stop = false;
  let retry = 0;
  let timer = 0;
  const connect = () => {
    if (stop) return;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/v1/ws?token=${encodeURIComponent(t)}`);
    socket = ws;
    ws.onopen = () => {
      for (const item of outgoing.splice(0)) {
        if (Date.now() - item.at < 10000) ws.send(JSON.stringify(item.payload));
      }
      retry = 0;
    };
    ws.onmessage = (m) => {
      try {
        const ev = JSON.parse(String(m.data)) as {
          type: string;
          data: unknown;
        };
        onEvent(ev.type, ev.data);
      } catch {}
    };
    ws.onclose = () => {
      if (socket === ws) socket = null;
      if (stop) return;
      const delay = Math.min(30000, 1000 * 2 ** retry++);
      timer = window.setTimeout(connect, delay);
    };
  };
  connect();
  return () => {
    stop = true;
    outgoing = [];
    window.clearTimeout(timer);
    socket?.close();
    socket = null;
  };
}
export function rub(kopecks: number): string {
  return (
    (kopecks / 100).toLocaleString('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' ₽'
  );
}
