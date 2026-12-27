export function costFor(pricePerMinute: number, seconds: number): number {
  return Math.floor((pricePerMinute * seconds + 59) / 60);
}
export function affordableSeconds(pricePerMinute: number, from: number, budget: number): number {
  if (pricePerMinute <= 0) return from;
  return Math.floor(((budget + costFor(pricePerMinute, from)) * 60) / pricePerMinute);
}
export function operatorShare(total: number, feePercent: number): number {
  return Math.floor((total * (100 - feePercent)) / 100);
}
