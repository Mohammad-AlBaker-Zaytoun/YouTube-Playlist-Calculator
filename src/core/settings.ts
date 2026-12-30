import { readDate, type IsoDate, type Weekdays } from './dates.ts';
import { parsePlaylistLink } from './link.ts';

export const SPEEDS = [1, 1.25, 1.5, 1.75, 2] as const;
export type Speed = (typeof SPEEDS)[number];

export const MIN_HOURS = 0.25;
export const MAX_HOURS = 12;
/** Rounds to a quarter of an hour and keeps it between 15 minutes and 12 hours. */
export const snapHours = (hours: number): number =>
  Math.min(MAX_HOURS, Math.max(MIN_HOURS, Math.round(hours * 4) / 4));

export type Source = { kind: 'sample'; key: string } | { kind: 'playlist'; id: string };

export interface ShareState {
  source: Source;
  speed: Speed;
  hours: number;
  weekdays: Weekdays;
  /** Leave out to let the link start on the day it is opened. */
  start?: IsoDate;
  /** Leave out when the range starts at the first or ends at the last video. */
  from?: number;
  to?: number;
}

/** The part after "#" in the address. Settings at their usual value are left out. */
export function encodeShare(state: ShareState): string {
  const query = new URLSearchParams();
  if (state.source.kind === 'sample') query.set('tape', state.source.key);
  else query.set('list', state.source.id);
  if (state.speed !== 1) query.set('speed', String(state.speed));
  if (state.from !== undefined) query.set('from', String(state.from));
  if (state.to !== undefined) query.set('to', String(state.to));
  if (state.hours !== 1) query.set('hours', String(state.hours));
  if (state.weekdays.includes(false)) query.set('days', state.weekdays.map(Number).join(''));
  if (state.start) query.set('start', state.start);
  return query.toString();
}

/** Anything damaged or missing is simply absent, so the caller falls back to its own defaults. */
export function decodeShare(hash: string): Partial<ShareState> {
  const query = new URLSearchParams(hash.replace(/^#/, ''));
  const state: Partial<ShareState> = {};

  const list = parsePlaylistLink(query.get('list') ?? '');
  const tape = query.get('tape');
  if (list.ok) state.source = { kind: 'playlist', id: list.id };
  else if (tape && /^[a-z0-9-]{1,40}$/.test(tape)) state.source = { kind: 'sample', key: tape };

  const speed = SPEEDS.find((s) => String(s) === query.get('speed'));
  if (speed) state.speed = speed;

  const hours = Number(query.get('hours'));
  if (hours >= MIN_HOURS && hours <= MAX_HOURS) state.hours = snapHours(hours);

  const days = query.get('days') ?? '';
  if (/^[01]{7}$/.test(days) && days.includes('1')) state.weekdays = Array.from(days, (d) => d === '1');

  const start = readDate(query.get('start'));
  if (start) state.start = start;

  for (const side of ['from', 'to'] as const) {
    const text = query.get(side) ?? '';
    if (/^[1-9]\d{0,4}$/.test(text)) state[side] = Number(text);
  }
  return state;
}
