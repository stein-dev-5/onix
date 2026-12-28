export const connectionError = 'Не удалось соединиться. Проверьте сеть и повторите звонок.';

export function mediaError(error: unknown, video: boolean): string {
  const err = error as { name?: string; message?: string } | null;
  const details = String(err?.name ?? '') + ' ' + String(err?.message ?? error);
  const target = video ? 'камеру и микрофон' : 'микрофон';
  if (/NotAllowed|Permission|SecurityError|denied/i.test(details))
    return video
      ? 'Разрешите «Фениксу» доступ к камере и микрофону в настройках телефона.'
      : 'Разрешите «Фениксу» доступ к микрофону в настройках телефона.';
  if (
    /NotFound|DevicesNotFound|no (video|audio|camera)|no suitable|device not found|Overconstrained/i.test(
      details,
    )
  )
    return video && !/audio|microphone/i.test(details)
      ? 'Камера не найдена. Попробуйте аудиозвонок.'
      : 'Микрофон не найден. Подключите гарнитуру и повторите попытку.';
  if (/NotReadable|TrackStart|busy|in use|could not start|AbortError/i.test(details))
    return 'Закройте приложения, которые используют ' + target + ', и попробуйте снова.';
  return 'Не удалось включить ' + target + '. Проверьте доступ в настройках телефона.';
}
