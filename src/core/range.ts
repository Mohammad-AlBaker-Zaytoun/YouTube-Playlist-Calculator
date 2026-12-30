import type { Video } from './types.ts';

/** First and last video, counted from 1, both included. */
export interface Range {
  from: number;
  to: number;
}
export type RangeField = 'from' | 'to';
export type RangeResult = { ok: true; range: Range } | { ok: false; error: string; fields: RangeField[] };

const LABEL: Record<RangeField, string> = { from: 'From', to: 'To' };

/** Phones with an Arabic or Persian keyboard type these digits. */
const latinDigits = (text: string) =>
  text.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) & 0xf));

/** Reads the two boxes. An empty box means the start or the end of the playlist. */
export function readRange(fromText: string, toText: string, count: number): RangeResult {
  const read = (raw: string, blank: number, field: RangeField): number | RangeResult => {
    const text = latinDigits(raw.trim());
    if (!text) return blank;
    if (!/^\d+$/.test(text) || Number(text) < 1) {
      return { ok: false, fields: [field], error: `“${LABEL[field]}” must be a whole number, 1 or more.` };
    }
    if (Number(text) > count) {
      const videos = count === 1 ? '1 video' : `${count} videos`;
      return {
        ok: false,
        fields: [field],
        error: `This tape has ${videos}, so “${LABEL[field]}” can be at most ${count}.`,
      };
    }
    return Number(text);
  };

  const from = read(fromText, 1, 'from');
  if (typeof from !== 'number') return from;
  const to = read(toText, count, 'to');
  if (typeof to !== 'number') return to;
  if (from > to) {
    return { ok: false, fields: ['from', 'to'], error: `“From” (${from}) is after “To” (${to}). Swap them.` };
  }
  return { ok: true, range: { from, to } };
}

export interface Totals {
  /** Length at normal speed, in seconds. */
  content: number;
  /** Time it takes at the chosen speed. */
  watch: number;
  saved: number;
  playable: number;
  missing: number;
}

export function totals(videos: readonly Video[], from: number, to: number, speed: number): Totals {
  let content = 0;
  let playable = 0;
  let missing = 0;
  for (const { sec } of videos.slice(from - 1, to)) {
    if (sec === null) missing++;
    else {
      playable++;
      content += sec;
    }
  }
  const watch = content / speed;
  return { content, watch, saved: content - watch, playable, missing };
}
