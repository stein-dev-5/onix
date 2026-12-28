import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { AppState, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { connectionError, mediaError } from './mediaErrors';
import { nativeCalls } from './nativeCalls';
import type { Join } from '../types';
import { sendSignal, subscribeSignals, type Signal } from './realtime';
export type MediaStatus = 'idle' | 'joining' | 'joined' | 'error';
type NativeWebRTC = {
  RTCPeerConnection: new (config: object) => RTCPeerConnection;
  RTCSessionDescription: new (desc: object) => RTCSessionDescription;
  RTCIceCandidate: new (candidate: object) => RTCIceCandidate;
  mediaDevices: {
    enumerateDevices: () => Promise<{ kind: string }[]>;
    getUserMedia: (constraints: object) => Promise<MediaStream>;
  };
  RTCView: ComponentType<{
    streamURL: string;
    style?: object;
    objectFit?: 'cover' | 'contain';
    mirror?: boolean;
    zOrder?: number;
  }>;
};
function loadNative(): NativeWebRTC | null {
  if (Platform.OS === 'web') return null;
  try {
    return require('react-native-webrtc') as NativeWebRTC;
  } catch {
    return null;
  }
}
export interface CallMedia {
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
  RemoteView: ComponentType<{
    style?: object;
  }> | null;
  LocalView: ComponentType<{
    style?: object;
  }> | null;
}
export async function checkCallDevices(video: boolean): Promise<string | undefined> {
  if (Platform.OS !== 'android') return;
  const devices = loadNative()?.mediaDevices;
  if (!devices) return 'Звонки недоступны. Обновите приложение и попробуйте снова.';
  try {
    const { RECORD_AUDIO, CAMERA } = PermissionsAndroid.PERMISSIONS;
    const permissions = await PermissionsAndroid.requestMultiple(
      video ? [RECORD_AUDIO, CAMERA] : [RECORD_AUDIO],
    );
    if (permissions[RECORD_AUDIO] !== PermissionsAndroid.RESULTS.GRANTED)
      return mediaError('Permission denied', false);
    if (!video) return;
    if (permissions[CAMERA] !== PermissionsAndroid.RESULTS.GRANTED)
      return 'Разрешите доступ к камере в настройках телефона или выберите аудиозвонок.';
    const list = await devices.enumerateDevices();
    if (!list.some((device) => device.kind === 'videoinput')) return mediaError('No camera', true);
  } catch (error) {
    return mediaError(error, video);
  }
}
function streamURL(stream: MediaStream | null): string | null {
  if (!stream) return null;
  const withURL = stream as MediaStream & {
    toURL?: () => string;
  };
  return withURL.toURL ? withURL.toURL() : null;
}
export function useWebRTCCall(
  join: Join | null,
  video: boolean,
  offerer: boolean,
  active: boolean,
  peer = 'Феникс',
): CallMedia {
  const [native] = useState<NativeWebRTC | null>(loadNative);
  const available = Platform.OS === 'web' ? typeof RTCPeerConnection !== 'undefined' : !!native;
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const queue = useRef<Signal[]>([]);
  const iceQueue = useRef<Signal['candidate'][]>([]);
  const offered = useRef(false);
  const serial = useRef<Promise<void>>(Promise.resolve());
  const peerReady = useRef(false);
  const webMedia = useRef<HTMLMediaElement | null>(null);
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
  useEffect(() => {
    if (!callId || !active || !offerer || !ready) return;
    let attempts = 0;
    const retry = setInterval(() => {
      const pc = pcRef.current;
      if (!pc || pc.remoteDescription || ++attempts > 5) {
        clearInterval(retry);
        return;
      }
      if (pc.localDescription?.type === 'offer')
        sendSignal({ type: 'signal', callId, kind: 'offer', sdp: pc.localDescription.sdp });
    }, 2500);
    return () => clearInterval(retry);
  }, [callId, active, offerer, ready]);
  const apply = async (pc: RTCPeerConnection, data: Signal) => {
    if (data.kind === 'offer' && data.sdp) {
      if (pc.remoteDescription?.type === 'offer' && pc.localDescription?.type === 'answer') {
        sendSignal({ type: 'signal', callId: data.callId, kind: 'answer', sdp: pc.localDescription.sdp });
        return;
      }
      await pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendSignal({ type: 'signal', callId: data.callId, kind: 'answer', sdp: answer.sdp });
      await flushIce(pc);
      return;
    }
    if (data.kind === 'answer' && data.sdp) {
      if (!pc.remoteDescription) await pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
      await flushIce(pc);
      return;
    }
    if (data.kind === 'ice' && data.candidate) {
      if (!pc.remoteDescription) iceQueue.current.push(data.candidate);
      else await pc.addIceCandidate(data.candidate);
    }
  };
  const flushIce = async (pc: RTCPeerConnection) => {
    const queued = iceQueue.current.splice(0);
    for (const candidate of queued) if (candidate) await pc.addIceCandidate(candidate);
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
      setError(undefined);
      setRemoteUid(null);
      offered.current = false;
      peerReady.current = false;
      serial.current = Promise.resolve();
      setCameraOff(!video);
      setRemoteURL(null);
      setLocalURL(null);
      const problem = await checkCallDevices(video);
      if (cancelled) return;
      if (problem) {
        setError(problem);
        setStatus('error');
        return;
      }
      if (Platform.OS === 'android' && callId) await nativeCalls?.start(callId, peer, video);
      if (cancelled) {
        if (callId) await nativeCalls?.stop(callId);
        return;
      }
      const devices = Platform.OS === 'web' ? navigator.mediaDevices : native!.mediaDevices;
      const stream = await devices.getUserMedia({
        audio: true,
        video: video ? { facingMode: 'user', width: 640, height: 480, frameRate: 24 } : false,
      });
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      localRef.current = stream;
      if (!stream.getAudioTracks().length) throw Error('No audio');
      if (video && !stream.getVideoTracks().length) throw Error('No camera');
      if (Platform.OS === 'android') await NativeModules.CallAudio?.start(video);
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        void NativeModules.CallAudio?.stop().catch(() => {});
        return;
      }
      setLocalURL(streamURL(stream));
      const Ctor = Platform.OS === 'web' ? RTCPeerConnection : native!.RTCPeerConnection;
      const pc = new Ctor({ iceServers });
      pcRef.current = pc;
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      pc.onicecandidate = (e) => {
        if (!e.candidate || !callId) return;
        const json = e.candidate.toJSON?.() ?? {
          candidate: e.candidate.candidate,
          sdpMid: e.candidate.sdpMid,
          sdpMLineIndex: e.candidate.sdpMLineIndex,
        };
        sendSignal({ type: 'signal', callId, kind: 'ice', candidate: json });
      };
      pc.onconnectionstatechange = () => {
        if (cancelled) return;
        const state = pc.connectionState;
        if (state === 'connected') {
          setError(undefined);
          setStatus('joined');
        }
        if (state === 'failed') {
          setError('Не удалось соединиться. Проверьте сеть и повторите звонок.');
          setStatus('error');
        }
        if (state === 'disconnected') setStatus('joining');
      };
      pc.ontrack = (e) => {
        if (cancelled) return;
        const remote = e.streams[0];
        if (!remote) return;
        setRemoteUid(1);
        setRemoteURL(streamURL(remote));
        if (Platform.OS === 'web') {
          const el = document.createElement(video ? 'video' : 'audio');
          webMedia.current?.pause();
          webMedia.current = el;
          el.autoplay = true;
          el.srcObject = remote;
          el.play().catch(() => {});
        }
      };
      const pending = queue.current.splice(0);
      for (const item of pending)
        serial.current = serial.current.then(() => {
          if (!cancelled) return apply(pc, item);
        });
      peerReady.current = true;
      await serial.current;
      if (!cancelled) setReady(true);
    })().catch((e: Error) => {
      if (!cancelled) {
        if (callId) void nativeCalls?.stop(callId).catch(() => {});
        localRef.current?.getTracks().forEach((t) => t.stop());
        void NativeModules.CallAudio?.stop().catch(() => {});
        setError(pcRef.current ? connectionError : mediaError(e, video));
        setStatus('error');
      }
    });
    return () => {
      cancelled = true;
      setReady(false);
      peerReady.current = false;
      queue.current = [];
      iceQueue.current = [];
      webMedia.current?.pause();
      webMedia.current = null;
      if (callId) void nativeCalls?.stop(callId).catch(() => {});
      void NativeModules.CallAudio?.stop().catch(() => {});
      offered.current = false;
      pcRef.current?.close();
      pcRef.current = null;
      localRef.current?.getTracks().forEach((t) => t.stop());
      localRef.current = null;
    };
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
      .catch(() => {
        if (pcRef.current !== pc) return;
        setError(connectionError);
        setStatus('error');
      });
  }, [active, offerer, ready, callId]);
  useEffect(() => {
    if (!callId) return;
    return subscribeSignals(callId, (data) => {
      const pc = pcRef.current;
      if (!pc || !peerReady.current) {
        queue.current.push(data);
        return;
      }
      serial.current = serial.current
        .then(() => {
          if (pcRef.current === pc) return apply(pc, data);
        })
        .catch(() => {
          if (pcRef.current !== pc || pc.connectionState === 'connected') return;
          setError(connectionError);
          setStatus('error');
        });
    });
  }, [callId]);
  useEffect(() => {
    if (!video || Platform.OS === 'web') return;
    const update = (state: string) =>
      localRef.current?.getVideoTracks().forEach((track) => {
        track.enabled = state === 'active' && !cameraOff;
      });
    const sub = AppState.addEventListener('change', update);
    update(AppState.currentState);
    return () => sub.remove();
  }, [video, cameraOff, ready]);
  const View = native?.RTCView;
  const leave = useCallback(() => {
    pcRef.current?.close();
    localRef.current?.getTracks().forEach((t) => t.stop());
    webMedia.current?.pause();
    if (callId) void nativeCalls?.stop(callId).catch(() => {});
    void NativeModules.CallAudio?.stop().catch(() => {});
  }, [callId]);
  const RemoteView = useMemo<ComponentType<{
    style?: object;
  }> | null>(() => {
    if (!remoteURL || !View) return null;
    return function Remote({ style }) {
      return <View streamURL={remoteURL} style={style} objectFit="cover" />;
    };
  }, [remoteURL, View]);
  const LocalView = useMemo<ComponentType<{
    style?: object;
  }> | null>(() => {
    if (!localURL || !View || !video) return null;
    return function Local({ style }) {
      return <View streamURL={localURL} style={style} objectFit="cover" mirror zOrder={1} />;
    };
  }, [localURL, View, video]);
  return {
    available,
    status: !available && join ? 'error' : status,
    error: !available ? 'Звонки недоступны. Обновите приложение и попробуйте снова.' : error,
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
        localRef.current
          ?.getVideoTracks()
          .forEach((t) => (t.enabled = off && AppState.currentState === 'active'));
        return !off;
      });
    },
    switchCamera: () => {
      const track = localRef.current?.getVideoTracks()[0] as
        | (MediaStreamTrack & {
            _switchCamera?: () => void;
          })
        | undefined;
      track?._switchCamera?.();
    },
    toggleSpeaker: () => {
      const next = !speakerOn;
      if (Platform.OS !== 'android') {
        setSpeakerOn(next);
        return;
      }
      void NativeModules.CallAudio?.setSpeaker(next)
        .then(() => setSpeakerOn(next))
        .catch(() => setError('Не удалось переключить звук. Проверьте подключение гарнитуры.'));
    },
    leave,
    RemoteView,
    LocalView,
  };
}
