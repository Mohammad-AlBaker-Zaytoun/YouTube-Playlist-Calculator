export const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

export const easeInOut = (t: number): number =>
  t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;

export const easeOut = (t: number): number => 1 - (1 - t) ** 3;
