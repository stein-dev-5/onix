import { useEffect, useRef } from 'react';

import { API_URL } from './http';

/** Server → app events (see onix-server/internal/realtime). */
export type RealtimeType =
  | 'call.incoming'
  | 'call.accepted'
  | 'call.declined'
  | 'call.canceled'
  | 'call.missed'
  | 'call.ended'
  | 'call.billed'
  | 'balance.updated'
  | 'operator.auto_offline'
  | 'signal';

type Handler = (data: any) => void;

const handlers = new Map<RealtimeType, Set<Handler>>();
let ws: WebSocket | null = null;
let currentToken: string | null = null;
let retry = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

/** Opens (or keeps) the socket for this token; reconnects with backoff. */
export function connectRealtime(token: string) {
  if (currentToken === token && ws) return;
  disconnectRealtime();
  currentToken = token;
  open();
}

export function disconnectRealtime() {
  currentToken = null;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  const s = ws;
  ws = null;
  s?.close();
}

function open() {
  if (!currentToken) return;
  const socket = new WebSocket(`${API_URL.replace(/^http/, 'ws')}/v1/ws?token=${encodeURIComponent(currentToken)}`);
  ws = socket;
  socket.onopen = () => {
    retry = 0;
  };
  socket.onmessage = (m) => {
    try {
      const ev = JSON.parse(String(m.data)) as { type: RealtimeType; data: unknown };
      handlers.get(ev.type)?.forEach((h) => h(ev.data));
    } catch {
      // ignore malformed frames
    }
  };
  socket.onclose = () => {
    if (ws !== socket || !currentToken) return;
    ws = null;
    const delay = Math.min(30_000, 1000 * 2 ** retry++);
    retryTimer = setTimeout(open, delay);
  };
}

/** Sends one WebRTC signal to the other participant. Dropped if the socket is down. */
export function sendSignal(payload: object) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
}

export function subscribe(type: RealtimeType, handler: Handler): () => void {
  if (!handlers.has(type)) handlers.set(type, new Set());
  handlers.get(type)!.add(handler);
  return () => handlers.get(type)?.delete(handler);
}

/** Subscribes for the component's lifetime; always calls the latest handler. */
export function useRealtime(type: RealtimeType, handler: Handler) {
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => subscribe(type, (d) => ref.current(d)), [type]);
}
