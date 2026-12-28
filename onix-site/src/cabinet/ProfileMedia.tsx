import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons';
import { openDevices } from './media';
import { api, failureOf, type User } from './api';

export function Portrait({ user, className = 'avatar' }: { user: User; className?: string }) {
  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join('');
  return (
    <span className={className}>
      {user.avatarUri ? <img className="portrait-photo" src={user.avatarUri} alt="" /> : initials}
    </span>
  );
}
const wave = [
  5, 9, 15, 11, 7, 5, 12, 19, 24, 16, 10, 14, 9, 5, 7, 10, 16, 12, 20, 17, 10, 6, 4, 8, 14, 11, 6, 9, 16, 22,
  18, 12, 15, 8, 5, 4, 7, 12, 18, 15, 9, 6, 10, 17, 23, 19, 14, 8, 5, 7, 11, 16, 12, 8, 5, 9, 14, 10, 6, 4,
];
function clock(seconds: number) {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}
export function Voice({ src }: { src: string }) {
  return <VoicePlayer key={src} src={src} />;
}
function VoicePlayer({ src }: { src: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const player = audio.current!;
    return () => player.pause();
  }, []);
  async function toggle() {
    const player = audio.current!;
    if (!player.paused) return player.pause();
    if (failed) {
      setFailed(false);
      player.load();
    }
    try {
      await player.play();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setFailed(true);
    }
  }
  const title = failed ? 'Повторить загрузку' : playing ? 'Пауза' : 'Послушать голос';
  return (
    <div className="voice-intro">
      <audio
        ref={audio}
        preload="metadata"
        src={src}
        onDurationChange={({ currentTarget: p }) => setDuration(Number.isFinite(p.duration) ? p.duration : 0)}
        onTimeUpdate={({ currentTarget: p }) => setTime(p.ended ? 0 : p.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setTime(0);
        }}
        onError={() => {
          setFailed(true);
          setPlaying(false);
        }}
      />
      <div className="voice-player">
        <button type="button" className="voice-play" aria-label={title} title={title} onClick={toggle}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            {playing ? (
              <path d="M5 5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1zm9 0a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1z" />
            ) : (
              <path d="M6.5 5.3a1.6 1.6 0 0 1 2.4-1.4l11 6.7a1.65 1.65 0 0 1 0 2.8l-11 6.7a1.6 1.6 0 0 1-2.4-1.4z" />
            )}
          </svg>
        </button>
        <div className="voice-track">
          <div className="voice-caption">
            <b>Голосовая визитка</b>
            <span>
              {duration
                ? clock(time > 0 ? time : Math.max(1, Math.round(duration)))
                : time
                  ? clock(time)
                  : '–:––'}
            </span>
          </div>
          {failed ? (
            <span role="alert">Запись недоступна</span>
          ) : (
            <div className="voice-wave">
              <div aria-hidden="true">
                {wave.map((height, i) => (
                  <i
                    key={i}
                    style={{ height }}
                    className={duration && time / duration > i / wave.length ? 'played' : ''}
                  />
                ))}
              </div>
              <input
                type="range"
                min="0"
                max={duration || 1}
                step="0.05"
                disabled={!duration}
                value={duration ? time : 0}
                aria-label="Перемотка голосовой визитки"
                aria-valuetext={clock(time) + ' из ' + clock(duration)}
                onChange={(e) => {
                  audio.current!.currentTime = e.currentTarget.valueAsNumber;
                  setTime(e.currentTarget.valueAsNumber);
                }}
              />
            </div>
          )}
        </div>
        <button
          className="voice-volume"
          type="button"
          aria-label={muted ? 'Включить звук' : 'Выключить звук'}
          onClick={() => {
            audio.current!.muted = !muted;
            setMuted(!muted);
          }}
        >
          {muted ? (
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              aria-hidden="true"
            >
              <path d="M11 4 5 9H2v6h3l6 5V4zm5 5 6 6m0-6-6 6" />
            </svg>
          ) : (
            <Icon name="volume" size={19} />
          )}
        </button>
      </div>
    </div>
  );
}
export function ContactActions({
  op,
  disabled,
  onCall,
}: {
  op: User;
  disabled: boolean;
  onCall: (kind: 'audio' | 'video') => void;
}) {
  if (op.acceptsCalls === false && op.acceptsChat === false) return null;
  const blocked = disabled || !op.online || op.busy;
  return (
    <div className="contact-actions">
      {op.acceptsCalls !== false && (
        <>
          <button className="voice-button" disabled={blocked} onClick={() => onCall('audio')}>
            <Icon name="phone" size={17} />
            Голос
          </button>
          <button
            className="video-button"
            disabled={blocked}
            aria-label={'Видео: ' + op.name}
            onClick={() => onCall('video')}
          >
            <Icon name="video" size={18} />
            Видео
          </button>
        </>
      )}
      {op.acceptsChat && (
        <button
          className="chat-action"
          disabled={!op.online || disabled}
          onClick={() => location.assign('/app/chats?operator=' + op.id)}
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 2-2Z" />
          </svg>
          Написать
        </button>
      )}
    </div>
  );
}
async function resize(file: File) {
  const image = await createImageBitmap(file);
  try {
    const size = Math.min(image.width, image.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(960, size);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fffcf6';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      image,
      (image.width - size) / 2,
      (image.height - size) / 2,
      size,
      size,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error('Не удалось обработать фото'))),
        'image/jpeg',
        0.88,
      ),
    );
  } finally {
    image.close();
  }
}
export function ProfileMedia({ user, onUser }: { user: User; onUser: (u: User) => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [msg, setMsg] = useState('');
  const [recording, setRecording] = useState(false);
  const [draft, setBlob] = useState<Blob>();
  const [url, setUrl] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);
  function setDraft(file?: Blob) {
    setBlob(file);
    setUrl(file ? URL.createObjectURL(file) : '');
    setFailed(false);
    setMsg('');
  }
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  async function send(kind: 'avatar' | 'voice', file?: Blob) {
    setBusy(true);
    setFailed(false);
    setMsg('');
    try {
      const form = new FormData();
      if (file)
        form.append(
          'file',
          kind === 'avatar' ? await resize(file as File) : file,
          kind === 'avatar' ? 'avatar.jpg' : 'voice',
        );
      onUser(await api<User>(file ? 'POST' : 'DELETE', '/v1/me/' + kind, file ? form : undefined));
      if (kind === 'voice') setDraft(undefined);
      setMsg(kind === 'avatar' ? 'Фото сохранено' : file ? 'Визитка опубликована' : 'Визитка удалена');
    } catch (e) {
      setFailed(true);
      setMsg(
        failureOf(
          e,
          kind === 'avatar'
            ? 'Не удалось обработать фото. Выберите другое изображение.'
            : 'Не удалось отправить запись. Попробуйте ещё раз.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function record() {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    setBusy(true);
    setFailed(false);
    setMsg('');
    let stream: MediaStream | undefined;
    try {
      stream = await openDevices(false);
      if (closed.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = new MediaRecorder(stream);
      recorder.current = r;
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => {
        clearTimeout(timer);
        r.stream.getTracks().forEach((t) => t.stop());
        if (!closed.current) {
          setDraft(new Blob(chunks, { type: r.mimeType }));
          setRecording(false);
        }
      };
      r.start();
      setRecording(true);
      const timer = setTimeout(() => {
        if (r.state === 'recording') r.stop();
      }, 60000);
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      setFailed(true);
      setMsg(failureOf(e, 'Запись недоступна. Выберите готовый аудиофайл.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="profile-media">
      <Portrait user={user} className="profile-avatar" />
      <label className="file-control">
        Изменить фото
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void send('avatar', f);
            e.target.value = '';
          }}
        />
      </label>
      {user.role === 'operator' && (
        <>
          <small>После смены фото повторно отправьте анкету на проверку.</small>
          {recording || !(url || user.voiceUri) ? (
            <strong>Голосовая визитка</strong>
          ) : (
            <Voice src={url || user.voiceUri!} />
          )}
          <small>Клиенты услышат первую минуту записи.</small>
          {draft ? (
            <>
              <button className="tiny" disabled={busy} onClick={() => send('voice', draft)}>
                Опубликовать
              </button>
              <button className="tiny" disabled={busy} onClick={() => setDraft(undefined)}>
                Отменить
              </button>
            </>
          ) : (
            <>
              <button className="tiny" disabled={busy} onClick={record}>
                {recording ? '● Остановить запись' : 'Записать голос'}
              </button>
              {!recording && (
                <label className="file-control">
                  Загрузить аудио
                  <input
                    type="file"
                    accept="audio/*"
                    disabled={busy}
                    onChange={(e) => {
                      setDraft(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
              {user.voiceUri && !recording && (
                <button
                  className="tiny"
                  disabled={busy}
                  onClick={() => {
                    if (confirm('Удалить визитку?')) void send('voice');
                  }}
                >
                  Удалить запись
                </button>
              )}
            </>
          )}
        </>
      )}
      <small className={failed ? 'err' : undefined} role={failed ? 'alert' : 'status'}>
        {busy ? 'Подождите…' : msg}
      </small>
    </div>
  );
}
