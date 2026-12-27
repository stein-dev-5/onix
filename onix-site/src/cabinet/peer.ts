import { sendSignal, type Ice } from './api';
export type Signal = {
  callId: string;
  kind: 'offer' | 'answer' | 'ice';
  sdp?: string;
  candidate?: RTCIceCandidateInit;
};
export class PeerCall {
  private pc: RTCPeerConnection | null = null;
  private local: MediaStream | null = null;
  private errorHandler: (error: Error) => void = () => {};
  set onError(handler: (error: Error) => void) {
    this.errorHandler = handler;
  }
  get onError() {
    return this.errorHandler;
  }
  private stateHandler: (state: RTCPeerConnectionState) => void = () => {};
  set onStateChange(handler: (state: RTCPeerConnectionState) => void) {
    this.stateHandler = handler;
  }
  get onStateChange() {
    return this.stateHandler;
  }
  private stopped = false;
  private signals: Promise<void> = Promise.resolve();
  private offered = false;
  private retry = 0;
  private wantOffer = false;
  private queue: Signal[] = [];
  private ice: RTCIceCandidateInit[] = [];
  private callId: string;
  private servers: Ice[];
  private video: boolean;
  private offerer: boolean;
  private localEl: HTMLVideoElement;
  private remoteEl: HTMLVideoElement;
  constructor(
    callId: string,
    servers: Ice[],
    video: boolean,
    offerer: boolean,
    localEl: HTMLVideoElement,
    remoteEl: HTMLVideoElement,
  ) {
    this.callId = callId;
    this.servers = servers;
    this.video = video;
    this.offerer = offerer;
    this.localEl = localEl;
    this.remoteEl = remoteEl;
  }
  async open() {
    this.local = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: this.video ? { facingMode: 'user' } : false,
    });
    if (this.stopped) {
      this.local.getTracks().forEach((t) => t.stop());
      this.local = null;
      return;
    }
    this.localEl.srcObject = this.local;
    this.localEl.muted = true;
    void this.localEl.play().catch(() => {});
    this.pc = new RTCPeerConnection({
      iceServers: this.servers.map((s) => ({
        urls: s.urls,
        username: s.username || undefined,
        credential: s.credential || undefined,
      })),
    });
    this.local.getTracks().forEach((t) => this.pc!.addTrack(t, this.local!));
    this.pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      sendSignal({ type: 'signal', callId: this.callId, kind: 'ice', candidate: e.candidate.toJSON() });
    };
    this.pc.onconnectionstatechange = () => {
      if (this.pc) this.onStateChange(this.pc.connectionState);
      if (this.pc?.connectionState === 'failed')
        this.onError(new Error('Не удалось соединиться. Проверьте сеть и повторите звонок.'));
    };
    this.pc.ontrack = (e) => {
      const stream = e.streams[0];
      if (!stream) return;
      this.remoteEl.srcObject = stream;
      this.remoteEl.play().catch(() => {});
    };
    const pending = this.queue.splice(0);
    for (const item of pending) await this.onSignal(item);
    if (this.wantOffer) await this.offer();
  }
  async setActive(active: boolean) {
    if (!active || !this.offerer || this.offered) return;
    this.wantOffer = true;
    await this.offer();
  }
  private async offer() {
    if (!this.wantOffer || this.offered || !this.pc) return;
    this.offered = true;
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    sendSignal({ type: 'signal', callId: this.callId, kind: 'offer', sdp: offer.sdp });
    let count = 0;
    this.retry = window.setInterval(() => {
      if (!this.pc || this.pc.remoteDescription || ++count > 5) {
        window.clearInterval(this.retry);
        return;
      }
      if (this.pc.localDescription)
        sendSignal({ type: 'signal', callId: this.callId, kind: 'offer', sdp: this.pc.localDescription.sdp });
    }, 2500);
  }
  async onSignal(data: Signal) {
    if (this.stopped || data.callId !== this.callId) return;
    if (!this.pc) {
      this.queue.push(data);
      return;
    }
    this.signals = this.signals.then(() => this.take(data)).catch((error: Error) => this.onError(error));
    await this.signals;
  }
  private async take(data: Signal) {
    const pc = this.pc;
    if (!pc) return;
    if (data.kind === 'offer' && data.sdp) {
      if (pc.remoteDescription?.type === 'offer' && pc.localDescription?.type === 'answer') {
        sendSignal({ type: 'signal', callId: this.callId, kind: 'answer', sdp: pc.localDescription.sdp });
        return;
      }
      await pc.setRemoteDescription({ type: 'offer', sdp: data.sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendSignal({ type: 'signal', callId: this.callId, kind: 'answer', sdp: answer.sdp });
      await this.flushIce();
      return;
    }
    if (data.kind === 'answer' && data.sdp) {
      if (!pc.currentRemoteDescription) await pc.setRemoteDescription({ type: 'answer', sdp: data.sdp });
      await this.flushIce();
      return;
    }
    if (data.kind === 'ice' && data.candidate) {
      if (!pc.remoteDescription) this.ice.push(data.candidate);
      else await pc.addIceCandidate(data.candidate);
    }
  }
  private async flushIce() {
    const pc = this.pc;
    if (!pc) return;
    const queued = this.ice.splice(0);
    for (const candidate of queued) await pc.addIceCandidate(candidate);
  }
  mute(muted: boolean) {
    this.local?.getAudioTracks().forEach((t) => (t.enabled = !muted));
  }
  camera(off: boolean) {
    this.local?.getVideoTracks().forEach((t) => (t.enabled = !off));
  }
  stop() {
    this.stopped = true;
    window.clearInterval(this.retry);
    this.queue = [];
    this.ice = [];
    this.pc?.close();
    this.pc = null;
    this.local?.getTracks().forEach((t) => t.stop());
    this.local = null;
  }
}
