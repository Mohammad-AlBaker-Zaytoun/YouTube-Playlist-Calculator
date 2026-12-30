import type { MissingReason, Video } from '../core/index.ts';

const REASONS: readonly [MissingReason, string][] = [
  ['deleted', 'deleted'],
  ['private', 'private'],
  ['live', 'live or not started'],
  ['unavailable', 'not available'],
];

/** "2 not counted: 1 deleted, 1 private." */
export function missingText(videos: readonly Video[]): string {
  const gone = videos.filter((video) => video.sec === null);
  if (gone.length === 0) return '';
  const parts = REASONS.map(([reason, word]) => ({
    word,
    count: gone.filter((video) => (video.reason ?? 'unavailable') === reason).length,
  }));
  const list = parts.filter((part) => part.count > 0).map((part) => `${part.count} ${part.word}`);
  return `${gone.length} not counted: ${list.join(', ')}.`;
}
