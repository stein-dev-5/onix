import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { logCallEvent } from './api';
import type { CallMedia } from './useWebRTCCall';

/**
 * Writes what this device saw during a call into the server-side support log:
 * screen open/close, media join/errors, the other side joining/leaving, app
 * going to background. Support reads it next to the server's own events.
 */
export function useCallDiagnostics(callId: string, media: CallMedia, active: boolean) {
  useEffect(() => {
    logCallEvent(callId, 'screen_opened', { platform: Platform.OS, media: media.available });
    return () => logCallEvent(callId, 'screen_closed');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId]);

  const prevStatus = useRef(media.status);
  useEffect(() => {
    if (prevStatus.current === media.status) return;
    prevStatus.current = media.status;
    if (media.status === 'joining') logCallEvent(callId, 'media_joining');
    if (media.status === 'joined') logCallEvent(callId, 'media_joined');
    if (media.status === 'error') {
      const denied = media.error?.includes('доступа');
      logCallEvent(callId, denied ? 'permission_denied' : 'media_error', { error: media.error ?? '' });
    }
  }, [callId, media.status, media.error]);

  const prevRemote = useRef<number | null>(null);
  useEffect(() => {
    if (prevRemote.current === media.remoteUid) return;
    logCallEvent(callId, media.remoteUid != null ? 'remote_joined' : 'remote_left');
    prevRemote.current = media.remoteUid;
  }, [callId, media.remoteUid]);

  useEffect(() => {
    if (!active) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') logCallEvent(callId, 'app_background');
      if (s === 'active') logCallEvent(callId, 'app_foreground');
    });
    return () => sub.remove();
  }, [callId, active]);
}
