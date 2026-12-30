export type Unit = 'mm' | 'cm' | 'in' | 'px';
const MM: Record<Exclude<Unit, 'px'>, number> = { mm: 1, cm: 10, in: 25.4 };

export const toMm = (value: number, unit: Exclude<Unit, 'px'>) => value * MM[unit];
/** Rounds once, at the end. */
export const toPx = (value: number, unit: Unit, dpi: number) =>
  Math.round(unit === 'px' ? value : (toMm(value, unit) / 25.4) * dpi);

// Maximums use 1000 and minimums use 1024, so a file passes whichever definition a portal uses.
export const maxKb = (kb: number) => Math.floor(kb * 1000);
export const minKb = (kb: number) => Math.ceil(kb * 1024);
/** Minimums count 1024 bytes to a KB, see minKb. */
export const formatMin = (bytes: number) => `${Math.round(bytes / 1024)} KB`;
export const formatBytes = (bytes: number) =>
  bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(bytes % 1_000_000 ? 2 : 0)} MB` : `${Math.ceil(bytes / 1000)} KB`;
