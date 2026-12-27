import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons';
import { api, type User } from './api';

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
export function Voice({ src }: { src: string }) {
  return (
    <div className="voice-intro">
      <b>Голосовая визитка</b>
      <audio aria-label="Голосовая визитка" controls preload="metadata" src={src} />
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
  const [msg, setMsg] = useState('');
  const [recording, setRecording] = useState(false);
  const [draft, setDraft] = useState<Blob>();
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
  useEffect(() => {
    if (!draft) {
      setUrl('');
      return;
    }
    const src = URL.createObjectURL(draft);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [draft]);
  async function send(kind: 'avatar' | 'voice', file?: Blob) {
    setBusy(true);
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
      setMsg((e as Error).message);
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
    setMsg('');
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      setMsg('Проверьте доступ к микрофону или выберите аудиофайл.');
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
          <strong>Голосовая визитка</strong>
          <small>Клиенты услышат первую минуту записи.</small>
          {recording ? null : url || user.voiceUri ? (
            <audio controls preload="metadata" src={url || user.voiceUri} />
          ) : null}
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
      <small role="status">{busy ? 'Подождите…' : msg}</small>
    </div>
  );
}
