// Live data from the ONIX server (public, no login) and shared helpers.

export interface Operator {
  id: string;
  name: string;
  avatarUri?: string;
  category: string;
  about?: string;
  experienceYears?: number;
  online: boolean;
  busy?: boolean;
  pricePerMinute: number; // kopecks
  rating: number;
  reviewsCount: number;
}

export interface Stats {
  operators: number;
  operatorsOnline: number;
  reviews: number;
  avgRating: number;
  consultations: number;
  categories: Record<string, { total: number; online: number }>;
}

export const CATEGORIES: { id: string; title: string; icon: string; text: string }[] = [
  { id: 'psychology', title: 'Психолог', icon: '💜', text: 'Тревога, выгорание, отношения, кризисы. Можно говорить сколько нужно: счёт идёт по секундам, а не за «сессию на час».' },
  { id: 'coaching', title: 'Коуч', icon: '🧭', text: 'Цели, мотивация, смена работы. За один короткий разговор можно отделить, что мешает, от того, что делать дальше.' },
  { id: 'law', title: 'Юрист', icon: '⚖️', text: 'Семья, жильё, права потребителя. Сначала суть и риск, без оплаты за папку документов, которую вы ещё не решили заказывать.' },
  { id: 'plumbing', title: 'Сантехник', icon: '🚰', text: 'Покажите протечку по видео. Подскажут, что перекрыть прямо сейчас и нужен ли выезд, или хватит того, что есть дома.' },
  { id: 'electrics', title: 'Электрик', icon: '⚡', text: 'Автомат, розетка, свет. Сначала безопасность: что не трогать, и только потом — как чинить.' },
  { id: 'repair', title: 'Мастер', icon: '🛠️', text: 'Дверь, мебель, бытовая техника. Консультация до вызова мастера на дом: иногда достаточно подсказки, иногда сразу понятен объём работы.' },
];

export const categoryTitle = (id: string) => CATEGORIES.find((c) => c.id === id)?.title ?? id;

const rub = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const rub2 = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (kopecks: number) => `${rub.format(kopecks / 100)} ₽`;
export const moneyExact = (kopecks: number) => `${rub2.format(kopecks / 100)} ₽`;

/** Same formula as the server: price per minute → cost of N seconds, rounded up to a kopeck. */
export const costFor = (pricePerMinute: number, seconds: number) => Math.floor((pricePerMinute * seconds + 59) / 60);

export async function getJSON<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  return r.json() as Promise<T>;
}

export const DOWNLOAD_URL = '/download/android';
