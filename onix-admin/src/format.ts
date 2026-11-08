const rub = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function money(kopecks: number | undefined, sign = false): string {
  const v = kopecks ?? 0;
  const s = sign && v > 0 ? '+' : v < 0 ? '−' : '';
  return `${s}${rub.format(Math.abs(v) / 100)} ₽`;
}

export function dateTime(ms: number | undefined): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleString('ru-RU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function time(ms: number): string {
  return new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function duration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** "150,50" / "150.5" / "150" → kopecks; NaN when invalid. */
export function parseRub(input: string): number {
  const cleaned = input.replace(/\s/g, '').replace(',', '.').replace(/[−–]/g, '-');
  if (cleaned === '') return NaN;
  const v = Number(cleaned);
  return Number.isFinite(v) ? Math.round(v * 100) : NaN;
}

export const ROLE: Record<string, string> = { client: 'Клиент', operator: 'Специалист', admin: 'Админ' };

export const CATEGORY: Record<string, string> = {
  psychology: 'Психолог',
  coaching: 'Коуч',
  plumbing: 'Сантехник',
  electrics: 'Электрик',
  repair: 'Мастер',
  law: 'Юрист',
};

export const CALL_STATUS: Record<string, { label: string; tone: Tone }> = {
  ringing: { label: 'Вызов', tone: 'info' },
  active: { label: 'Идёт', tone: 'success' },
  ended: { label: 'Завершён', tone: 'neutral' },
  declined: { label: 'Отклонён', tone: 'warning' },
  missed: { label: 'Пропущен', tone: 'warning' },
  canceled: { label: 'Отменён', tone: 'neutral' },
};

export const END_REASON: Record<string, string> = {
  hangup_client: 'Клиент положил трубку',
  hangup_operator: 'Специалист положил трубку',
  insufficient_funds: 'Закончились деньги',
  declined: 'Специалист отклонил',
  no_answer: 'Нет ответа',
  canceled: 'Клиент отменил вызов',
  server_restart: 'Перезапуск сервера',
  admin: 'Завершён поддержкой',
};

export const REPORT_REASON: Record<string, string> = {
  rude: 'Грубость',
  no_help: 'Не помогли',
  technical: 'Связь / техника',
  fraud: 'Мошенничество',
  inappropriate: 'Неприемлемое поведение',
  billing: 'Неверное списание',
  other: 'Другое',
};

export const EVENT: Record<string, string> = {
  created: 'Звонок создан',
  incoming_sent: 'Вызов отправлен специалисту (WebSocket)',
  push_sent: 'Push-уведомление',
  ice_issued: 'Выданы параметры WebRTC',
  accepted: 'Специалист принял',
  declined: 'Специалист отклонил',
  hangup: 'Нажата кнопка «Завершить»',
  missed: 'Никто не ответил',
  canceled: 'Вызов отменён',
  ended: 'Звонок завершён',
  insufficient_funds: 'Закончились деньги',
  billing_error: 'Ошибка списания',
  server_restart: 'Прерван перезапуском сервера',
  admin_end: 'Завершён администратором',
  refund: 'Возврат',
  report_filed: 'Подана жалоба',
  screen_opened: 'Открыт экран звонка',
  screen_closed: 'Закрыт экран звонка',
  media_joining: 'Подключение WebRTC…',
  media_joined: 'Подключился по WebRTC',
  media_error: 'Ошибка звука/видео',
  permission_denied: 'Нет доступа к микрофону/камере',
  remote_joined: 'Собеседник появился в канале',
  remote_left: 'Собеседник пропал из канала',
  app_background: 'Приложение свернули',
  app_foreground: 'Приложение развернули',
  network_lost: 'Пропала сеть',
  network_restored: 'Сеть восстановлена',
};

export const SOURCE: Record<string, string> = {
  server: 'Сервер',
  client: 'Клиент',
  operator: 'Специалист',
  admin: 'Админ',
};

export const AUDIT: Record<string, string> = {
  'user.block': 'Блокировка',
  'user.unblock': 'Разблокировка',
  'user.balance_adjust': 'Корректировка баланса',
  'operator.force_offline': 'Снят с линии вручную',
  'operator.auto_offline': 'Автоматически «не в сети»',
  'call.force_end': 'Звонок завершён',
  'call.refund': 'Возврат за звонок',
  'report.resolved': 'Жалоба удовлетворена',
  'report.rejected': 'Жалоба отклонена',
  'lesson.create': 'Добавлен урок',
  'lesson.delete': 'Удалён урок',
};

export const AUTO_OFFLINE_REASON: Record<string, string> = {
  disconnected: 'приложение было недоступно',
  missed_calls: 'пропущенные звонки подряд',
};

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';
