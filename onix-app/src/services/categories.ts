import type { Category, CategoryId } from '../types';

export const CATEGORIES: Category[] = [
  { id: 'psychology', title: 'Психолог', icon: 'heart-half-outline' },
  { id: 'coaching', title: 'Коуч', icon: 'compass-outline' },
  { id: 'plumbing', title: 'Сантехник', icon: 'water-outline' },
  { id: 'electrics', title: 'Электрик', icon: 'flash-outline' },
  { id: 'repair', title: 'Мастер', icon: 'hammer-outline' },
  { id: 'law', title: 'Юрист', icon: 'document-text-outline' },
];

export function categoryById(id: CategoryId): Category {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];
}
