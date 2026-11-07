const rub = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2, minimumFractionDigits: 0 });

/** Formats kopecks as rubles: 12350 -> "123,5 ₽". */
export function formatRub(kopecks: number, opts: { sign?: boolean } = {}): string {
  const value = kopecks / 100;
  const sign = opts.sign && value > 0 ? '+' : '';
  return `${sign}${rub.format(value)} ₽`;
}

export function rubToKopecks(rubles: number): number {
  return Math.round(rubles * 100);
}

export function formatDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDate(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `Сегодня, ${time}`;
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `Вчера, ${time}`;
  return `${d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}, ${time}`;
}

export function pluralYears(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} год`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return `${n} года`;
  return `${n} лет`;
}

const rubExact = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Always two decimals — for live-changing amounts that must not jump in width. */
export function formatRubExact(kopecks: number, opts: { sign?: boolean } = {}): string {
  const sign = opts.sign && kopecks > 0 ? '+' : kopecks < 0 ? '−' : '';
  return `${sign}${rubExact.format(Math.abs(kopecks) / 100)} ₽`;
}

/** Per-second rate of a per-minute price: 3000 → "0,50 ₽/сек". */
export function formatPerSecond(pricePerMinute: number): string {
  return `${rubExact.format(pricePerMinute / 60 / 100)} ₽/сек`;
}
