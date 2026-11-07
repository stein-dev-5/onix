// Same formulas as the server (onix-server/internal/model): the app uses them to
// animate spending between server updates; the server stays the source of truth.

/** Cost in kopecks of `seconds` of talk at `pricePerMinute`, rounded up to a kopeck. */
export function costFor(pricePerMinute: number, seconds: number): number {
  return Math.floor((pricePerMinute * seconds + 59) / 60);
}

/** Largest number of seconds (from `from`) the budget pays for. */
export function affordableSeconds(pricePerMinute: number, from: number, budget: number): number {
  if (pricePerMinute <= 0) return from;
  return Math.floor(((budget + costFor(pricePerMinute, from)) * 60) / pricePerMinute);
}

export function operatorShare(total: number, feePercent: number): number {
  return Math.floor((total * (100 - feePercent)) / 100);
}
