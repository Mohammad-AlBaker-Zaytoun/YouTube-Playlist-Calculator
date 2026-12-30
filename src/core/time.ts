const UNITS = [1, 60, 3600, 86_400];
const NBSP = '\u00a0';

/** Reads "4:05", "1:04:05" or "1:00:10:33" (days first). Null when the text is not a time. */
export function toSeconds(text: string | null | undefined): number | null {
  if (text == null || !/^\d+(:\d{1,2}){1,3}$/.test(text)) return null;
  return text
    .split(':')
    .reverse()
    .reduce((sum, part, i) => sum + Number(part) * (UNITS[i] ?? 0), 0);
}

/** Reads the durations YouTube sends, such as PT4M5S or P1DT10M33S. Null when it is not one. */
export function parseIsoDuration(text: string): number | null {
  const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(text);
  if (!m || !/\d/.test(text)) return null;
  const units = [604_800, 86_400, 3600, 60, 1];
  return units.reduce((sum, unit, i) => sum + Number(m[i + 1] ?? 0) * unit, 0);
}

/** 87033 becomes "24:10:33". Hours are never folded into days. */
export function clock(seconds: number): string {
  const s = Math.round(seconds);
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor(s / 60) % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return hours ? `${hours}:${two(minutes)}:${two(s % 60)}` : `${minutes}:${two(s % 60)}`;
}

/** 5400 becomes "1 h 30 m", rounded to the minute. */
export function words(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s}${NBSP}s`;
  const total = Math.round(s / 60);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!hours) return `${minutes}${NBSP}m`;
  return minutes ? `${hours}${NBSP}h ${minutes}${NBSP}m` : `${hours}${NBSP}h`;
}
