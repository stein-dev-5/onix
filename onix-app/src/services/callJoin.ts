import type { Join } from '../types';
const joins = new Map<string, Join>();
export function stashJoin(callId: string, join: Join) {
  joins.set(callId, join);
}
export function takeJoin(callId: string): Join | null {
  const j = joins.get(callId) ?? null;
  joins.delete(callId);
  return j;
}
