import { useEffect, useRef } from 'react';

import { API_URL } from './http';

/** Server → app events (see onix-server/internal/realtime). */
export type RealtimeType =
  | 'chat.message'
  | 'chat.sent'
  | 'chat.closed'
  | 'support.reply'
  | 'profile.reviewed'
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
export type Signal = { callId: string; kind: 'offer' | 'answer' | 'ice'; sdp?: string; candidate?: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null } };
const signalHandlers = new Map<string, Set<(data: Signal) => void>>();
const inbox = new Map<string, { at: number; data: Signal }[]>();
let outgoing: { at: number; payload: object }[] = [];

function deliverSignal(data: Signal) {
  if (!data?.callId || !['offer', 'answer', 'ice'].includes(data.kind)) return;
  const listeners = signalHandlers.get(data.callId);
  if (listeners?.size) { listeners.forEach(listener => listener(data)); return; }
  const now = Date.now();
  for (const [id, messages] of inbox) if (now - messages[messages.length - 1].at > 30_000) inbox.delete(id);
  if (!inbox.has(data.callId) && inbox.size >= 8) inbox.delete(inbox.keys().next().value!);
  inbox.set(data.callId, [...(inbox.get(data.callId) || []).slice(-127), { at: now, data }]);
}

/** A call can receive its offer before the accept response or route has mounted. */
export function subscribeSignals(callId: string, handler: (data: Signal) => void): () => void {
  if (!signalHandlers.has(callId)) signalHandlers.set(callId, new Set());
  signalHandlers.get(callId)!.add(handler);
  const pending = inbox.get(callId) || [];
  inbox.delete(callId);
  pending.filter(item => Date.now() - item.at < 30_000).forEach(item => handler(item.data));
  return () => { signalHandlers.get(callId)?.delete(handler); if (!signalHandlers.get(callId)?.size) signalHandlers.delete(callId); };
}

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
  inbox.clear();
  outgoing = [];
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
    for (const item of outgoing.splice(0)) if (Date.now() - item.at < 10_000) socket.send(JSON.stringify(item.payload));
  };
  socket.onmessage = (m) => {
    try {
      const ev = JSON.parse(String(m.data)) as { type: RealtimeType; data: unknown };
      if (ev.type === 'signal') deliverSignal(ev.data as Signal);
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

/** Sends one WebRTC signal to the other participant. Buffered briefly while the socket reconnects. */
export function sendSignal(payload: object) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
  else if (currentToken) outgoing = [...outgoing.slice(-127), { at: Date.now(), payload }];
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
