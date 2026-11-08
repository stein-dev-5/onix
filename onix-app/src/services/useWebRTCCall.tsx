import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';

import type { Join } from '../types';
import { sendSignal, useRealtime } from './realtime';

export type MediaStatus = 'idle' | 'joining' | 'joined' | 'error';

type Signal = {
  callId: string;
  kind: 'offer' | 'answer' | 'ice';
  sdp?: string;
  candidate?: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null };
};

type NativeWebRTC = {
  RTCPeerConnection: new (config: object) => RTCPeerConnection;
  RTCSessionDescription: new (desc: object) => RTCSessionDescription;
  RTCIceCandidate: new (candidate: object) => RTCIceCandidate;
  mediaDevices: { getUserMedia: (constraints: object) => Promise<MediaStream> };
  RTCView: ComponentType<{ streamURL: string; style?: object; objectFit?: 'cover' | 'contain'; mirror?: boolean; zOrder?: number }>;
};

function loadNative(): NativeWebRTC | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-webrtc') as NativeWebRTC;
  } catch {
    return null;
  }
}

export interface CallMedia {
  available: boolean;
  status: MediaStatus;
  error?: string;
  /** 1 when the remote side is sending media, otherwise null. */
  remoteUid: number | null;
  muted: boolean;
  cameraOff: boolean;
  speakerOn: boolean;
  toggleMute: () => void;
  toggleCamera: () => void;
  switchCamera: () => void;
  toggleSpeaker: () => void;
  leave: () => void;
  RemoteView: ComponentType<{ style?: object }> | null;
  LocalView: ComponentType<{ style?: object }> | null;
}

async function requestPermissions(video: boolean): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const perms = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
  if (video) perms.push(PermissionsAndroid.PERMISSIONS.CAMERA);
  const res = await PermissionsAndroid.requestMultiple(perms);
  return perms.every((p) => res[p] === PermissionsAndroid.RESULTS.GRANTED);
}

function streamURL(stream: MediaStream | null): string | null {
  if (!stream) return null;
  const withURL = stream as MediaStream & { toURL?: () => string };
  return withURL.toURL ? withURL.toURL() : null;
}

/** Opens a 1:1 WebRTC call. The client sends the offer once the call is active. */
export function useWebRTCCall(join: Join | null, video: boolean, offerer: boolean, active: boolean): CallMedia {
  const [native] = useState<NativeWebRTC | null>(loadNative);
  const available = Platform.OS === 'web' ? typeof RTCPeerConnection !== 'undefined' : !!native;
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const queue = useRef<Signal[]>([]);
  const iceQueue = useRef<Signal['candidate'][]>([]);
  const offered = useRef(false);

  const [status, setStatus] = useState<MediaStatus>('idle');
  const [error, setError] = useState<string>();
  const [remoteUid, setRemoteUid] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(!video);
  const [speakerOn, setSpeakerOn] = useState(video);
  const [ready, setReady] = useState(false);
  const [remoteURL, setRemoteURL] = useState<string | null>(null);
  const [localURL, setLocalURL] = useState<string | null>(null);

  const callId = join?.callId;

  const apply = async (pc: RTCPeerConnection, data: Signal) => {
    if (data.kind === 'offer' && data.sdp) {
      await pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendSignal({ type: 'signal', callId: data.callId, kind: 'answer', sdp: answer.sdp });
      flushIce(pc);
    } else if (data.kind === 'answer' && data.sdp) {
      if (!pc.currentRemoteDescription) await pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
      flushIce(pc);
    } else if (data.kind === 'ice' && data.candidate) {
      if (!pc.remoteDescription) iceQueue.current.push(data.candidate);
      else await pc.addIceCandidate(data.candidate);
    }
  };

  const flushIce = (pc: RTCPeerConnection) => {
    const queued = iceQueue.current.splice(0);
    queued.forEach((c) => c && pc.addIceCandidate(c).catch(() => {}));
  };

  useEffect(() => {
    if (!available || !join) return;
    let cancelled = false;
    const iceServers = join.iceServers.map((s) => ({
      urls: s.urls,
      username: s.username || undefined,
      credential: s.credential || undefined,
    }));

    (async () => {
      setStatus('joining');
      if (!(await requestPermissions(video))) {
        setError('Нет доступа к микрофону или камере');
        setStatus('error');
        return;
      }
      if (cancelled) return;
      const devices = Platform.OS === 'web' ? navigator.mediaDevices : native!.mediaDevices;
      const stream = await devices.getUserMedia({
        audio: true,
        video: video ? { facingMode: 'user' } : false,
      });
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      localRef.current = stream;
      setLocalURL(streamURL(stream));
      const Ctor = Platform.OS === 'web' ? RTCPeerConnection : native!.RTCPeerConnection;
      const pc = new Ctor({ iceServers });
      pcRef.current = pc;
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      pc.onicecandidate = (e) => {
        if (!e.candidate || !callId) return;
        const json = e.candidate.toJSON?.() ?? { candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex };
        sendSignal({ type: 'signal', callId, kind: 'ice', candidate: json });
      };
      pc.ontrack = (e) => {
        const remote = e.streams[0];
        if (!remote) return;
        setRemoteUid(1);
        setRemoteURL(streamURL(remote));
        if (Platform.OS === 'web') {
          const el = document.createElement(video ? 'video' : 'audio');
          el.autoplay = true;
          el.srcObject = remote;
          el.play().catch(() => {});
        }
        setStatus('joined');
      };
      const pending = queue.current.splice(0);
      for (const item of pending) await apply(pc, item);
      setReady(true);
      setStatus((s) => (s === 'error' ? s : 'joined'));
    })().catch((e: Error) => {
      if (!cancelled) {
        setError(e.message || 'Не удалось открыть камеру или микрофон');
        setStatus('error');
      }
    });

    return () => {
      cancelled = true;
      setReady(false);
      offered.current = false;
      pcRef.current?.close();
      pcRef.current = null;
      localRef.current?.getTracks().forEach((t) => t.stop());
      localRef.current = null;
    };
    // The peer connection lives for one call.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId, video, available]);

  useEffect(() => {
    if (!active || !offerer || !ready || offered.current || !callId || !pcRef.current) return;
    offered.current = true;
    const pc = pcRef.current;
    pc.createOffer({})
      .then(async (offer) => {
        await pc.setLocalDescription(offer);
        sendSignal({ type: 'signal', callId, kind: 'offer', sdp: offer.sdp });
      })
      .catch((e: Error) => setError(e.message));
  }, [active, offerer, ready, callId]);

  useRealtime('signal', (data: Signal) => {
    if (!data || data.callId !== callId) return;
    const pc = pcRef.current;
    if (!pc) {
      queue.current.push(data);
      return;
    }
    apply(pc, data).catch((e: Error) => setError(e.message));
  });

  const View = native?.RTCView;
  const leave = useCallback(() => {
    pcRef.current?.close();
    localRef.current?.getTracks().forEach((t) => t.stop());
  }, []);
  const RemoteView = useMemo<ComponentType<{ style?: object }> | null>(() => {
    if (!remoteURL || !View) return null;
    return function Remote({ style }) {
      return <View streamURL={remoteURL} style={style} objectFit="cover" />;
    };
  }, [remoteURL, View]);
  const LocalView = useMemo<ComponentType<{ style?: object }> | null>(() => {
    if (!localURL || !View || !video) return null;
    return function Local({ style }) {
      return <View streamURL={localURL} style={style} objectFit="cover" mirror zOrder={1} />;
    };
  }, [localURL, View, video]);
  return {
    available,
    status,
    error,
    remoteUid,
    muted,
    cameraOff,
    speakerOn,
    toggleMute: () => {
      setMuted((m) => {
        localRef.current?.getAudioTracks().forEach((t) => (t.enabled = m));
        return !m;
      });
    },
    toggleCamera: () => {
      setCameraOff((off) => {
        localRef.current?.getVideoTracks().forEach((t) => (t.enabled = off));
        return !off;
      });
    },
    switchCamera: () => {
      const track = localRef.current?.getVideoTracks()[0] as (MediaStreamTrack & { _switchCamera?: () => void }) | undefined;
      track?._switchCamera?.();
    },
    toggleSpeaker: () => setSpeakerOn((v) => !v),
    leave,
    RemoteView,
    LocalView,
  };
}
