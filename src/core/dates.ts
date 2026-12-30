/**
 * Calendar days are kept as "2027-01-04" text and counted in UTC, where every day has 24 hours.
 * Clock changes and time zones can therefore never skip or repeat a day. The visitor's own time
 * zone matters only once: to know what "today" is.
 */
export type IsoDate = string;

/** Seven answers, Sunday first, as in Date.getDay(). */
export type Weekdays = readonly boolean[];

const DAY_MS = 86_400_000;
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

const dayNumber = (date: IsoDate): number => {
  const [year = 1970, month = 1, day = 1] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
};

const fromDayNumber = (n: number): IsoDate => {
  const d = new Date(n * DAY_MS);
  const two = (v: number) => String(v).padStart(2, '0');
  return `${String(d.getUTCFullYear()).padStart(4, '0')}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())}`;
};

const weekday = (n: number) => (((n + 4) % 7) + 7) % 7; // 1 January 1970 was a Thursday

/** Today where the visitor is, or in a named time zone. */
export function today(now: Date = new Date(), timeZone?: string): IsoDate {
  const parts = new Intl.DateTimeFormat('en-US', {
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    ...(timeZone ? { timeZone } : {}),
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Accepts a real date between 2000 and 2100, else null. */
export function readDate(text: string | null | undefined): IsoDate | null {
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const year = Number(text.slice(0, 4));
  if (year < MIN_YEAR || year > MAX_YEAR) return null;
  return fromDayNumber(dayNumber(text)) === text ? text : null;
}

/** The date of the watching day at this index (from 0). Null when no weekday is chosen. */
export function watchingDate(index: number, start: IsoDate, weekdays: Weekdays): IsoDate | null {
  const first = dayNumber(start);
  const offsets = [0, 1, 2, 3, 4, 5, 6].filter((k) => weekdays[weekday(first + k)]);
  const offset = offsets[index % offsets.length];
  if (offset === undefined) return null;
  return fromDayNumber(first + Math.floor(index / offsets.length) * 7 + offset);
}

/** The first `count` watching dates. Empty when no weekday is chosen. */
export function dateDays(count: number, start: IsoDate, weekdays: Weekdays): IsoDate[] {
  const dates: IsoDate[] = [];
  for (let i = 0; i < count; i++) {
    const date = watchingDate(i, start, weekdays);
    if (date === null) break;
    dates.push(date);
  }
  return dates;
}

const SHORT = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
const LONG = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const format = (f: Intl.DateTimeFormat, date: IsoDate) => f.format(dayNumber(date) * DAY_MS).replace(',', '');

/** "Mon 4 Jan" */
export const shortDate = (date: IsoDate): string => format(SHORT, date);
/** "Monday 4 January 2027" */
export const longDate = (date: IsoDate): string => format(LONG, date);
