import type { Started } from './api';

export const connectionError = 'Не удалось соединиться. Проверьте сеть и повторите звонок.';

export function stopStream(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop());
}

export async function openDevices(video: boolean): Promise<MediaStream> {
  const devices = navigator.mediaDevices;
  if (!devices?.getUserMedia)
    throw Error('Нет доступа к устройствам. Откройте сайт через HTTPS в современном браузере.');
  const target = video ? 'камеру и микрофон' : 'микрофон';
  const noCamera = 'Камера не найдена. Подключите её или выберите голосовой звонок.';
  const noMic = 'Микрофон не найден. Подключите микрофон или гарнитуру и попробуйте снова.';
  let stream: MediaStream;
  try {
    stream = await devices.getUserMedia({ audio: true, video: video ? { facingMode: 'user' } : false });
  } catch (e) {
    const name = (e as DOMException)?.name;
    if (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(name))
      throw Error(
        video
          ? 'Разрешите сайту доступ к камере и микрофону в настройках браузера.'
          : 'Разрешите сайту доступ к микрофону в настройках браузера.',
      );
    if (
      [
        'NotFoundError',
        'DevicesNotFoundError',
        'OverconstrainedError',
        'ConstraintNotSatisfiedError',
      ].includes(name)
    ) {
      if (!video) throw Error(noMic);
      const inputs = await devices.enumerateDevices?.().catch(() => []);
      if (inputs?.some((d) => d.kind === 'videoinput') && !inputs.some((d) => d.kind === 'audioinput'))
        throw Error(noMic);
      throw Error(noCamera);
    }
    if (['NotReadableError', 'TrackStartError', 'AbortError'].includes(name))
      throw Error('Закройте приложения, которые используют ' + target + ', и попробуйте снова.');
    throw Error('Не удалось включить ' + target + '. Проверьте настройки браузера.');
  }
  if (!stream.getAudioTracks().length || (video && !stream.getVideoTracks().length)) {
    stopStream(stream);
    throw Error(!stream.getAudioTracks().length ? noMic : noCamera);
  }
  return stream;
}

export type PreparedCall = Started & { stream: MediaStream };
export async function prepareCall(
  video: boolean,
  start: () => Promise<Started>,
  cancelled: () => boolean,
): Promise<PreparedCall | undefined> {
  if (typeof RTCPeerConnection === 'undefined')
    throw Error('Этот браузер не поддерживает звонки. Откройте сайт в другом браузере.');
  const stream = await openDevices(video);
  if (cancelled()) {
    stopStream(stream);
    return;
  }
  try {
    return { ...(await start()), stream };
  } catch (e) {
    stopStream(stream);
    throw e;
  }
}
