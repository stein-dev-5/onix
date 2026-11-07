import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';

import type { Join } from '../types';
import { agora, type AgoraModule } from './agoraModule';

export type MediaStatus = 'idle' | 'joining' | 'joined' | 'error';

export interface AgoraCall {
  /** False in Expo Go / on web — the call still runs on the server, just without audio/video. */
  available: boolean;
  status: MediaStatus;
  error?: string;
  remoteUid: number | null;
  muted: boolean;
  cameraOff: boolean;
  speakerOn: boolean;
  toggleMute: () => void;
  toggleCamera: () => void;
  switchCamera: () => void;
  toggleSpeaker: () => void;
  leave: () => void;
  SurfaceView: ComponentType<{ canvas: { uid: number }; style?: object; zOrderMediaOverlay?: boolean }> | null;
}

async function requestPermissions(video: boolean): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const perms = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
  if (video) perms.push(PermissionsAndroid.PERMISSIONS.CAMERA);
  const res = await PermissionsAndroid.requestMultiple(perms);
  return perms.every((p) => res[p] === PermissionsAndroid.RESULTS.GRANTED);
}

/** Joins the Agora channel described by `join` (server-issued) and leaves on unmount. */
export function useAgoraCall(join: Join | null, video: boolean): AgoraCall {
  const available = !!agora;
  const engineRef = useRef<ReturnType<AgoraModule['createAgoraRtcEngine']> | null>(null);

  const [status, setStatus] = useState<MediaStatus>('idle');
  const [error, setError] = useState<string>();
  const [remoteUid, setRemoteUid] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(!video);
  const [speakerOn, setSpeakerOn] = useState(video);

  const channel = join?.channel;
  useEffect(() => {
    if (!agora || !join) return;
    const a = agora;
    let cancelled = false;

    (async () => {
      setStatus('joining');
      if (!(await requestPermissions(video))) {
        setError('Нет доступа к микрофону или камере');
        setStatus('error');
        return;
      }
      if (cancelled) return;

      const engine = a.createAgoraRtcEngine();
      engineRef.current = engine;
      engine.initialize({ appId: join.appId, channelProfile: a.ChannelProfileType.ChannelProfileCommunication });
      engine.registerEventHandler({
        onJoinChannelSuccess: () => setStatus('joined'),
        onUserJoined: (_c, remote) => setRemoteUid(remote),
        onUserOffline: () => setRemoteUid(null),
        onError: (code, msg) => setError(`${code}: ${msg}`),
      });
      if (video) {
        engine.enableVideo();
        engine.startPreview();
      }
      engine.setEnableSpeakerphone(video);
      engine.joinChannel(join.token, join.channel, join.uid, {
        clientRoleType: a.ClientRoleType.ClientRoleBroadcaster,
        publishMicrophoneTrack: true,
        publishCameraTrack: video,
        autoSubscribeAudio: true,
        autoSubscribeVideo: true,
      });
    })().catch((e: Error) => {
      setError(e.message);
      setStatus('error');
    });

    return () => {
      cancelled = true;
      const engine = engineRef.current;
      engineRef.current = null;
      engine?.leaveChannel();
      engine?.release();
    };
    // Re-join only when the channel changes, not when the token object is re-created.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, video]);

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      engineRef.current?.muteLocalAudioStream(!m);
      return !m;
    });
  }, []);

  const toggleCamera = useCallback(() => {
    setCameraOff((off) => {
      engineRef.current?.muteLocalVideoStream(!off);
      engineRef.current?.enableLocalVideo(off);
      return !off;
    });
  }, []);

  const switchCamera = useCallback(() => {
    engineRef.current?.switchCamera();
  }, []);

  const toggleSpeaker = useCallback(() => {
    setSpeakerOn((s) => {
      engineRef.current?.setEnableSpeakerphone(!s);
      return !s;
    });
  }, []);

  const leave = useCallback(() => {
    engineRef.current?.leaveChannel();
  }, []);

  return {
    available,
    status,
    error,
    remoteUid,
    muted,
    cameraOff,
    speakerOn,
    toggleMute,
    toggleCamera,
    switchCamera,
    toggleSpeaker,
    leave,
    SurfaceView: agora ? (agora.RtcSurfaceView as unknown as AgoraCall['SurfaceView']) : null,
  };
}
