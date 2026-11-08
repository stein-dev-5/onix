import type { Join } from '../types';

// WebRTC join info is handed from the screen that started/accepted the call to the
// call screen in memory — never via route params, which end up in URLs and logs.
const joins = new Map<string, Join>();

export function stashJoin(callId: string, join: Join) {
  joins.set(callId, join);
}

export function takeJoin(callId: string): Join | null {
  const j = joins.get(callId) ?? null;
  joins.delete(callId);
  return j;
}
