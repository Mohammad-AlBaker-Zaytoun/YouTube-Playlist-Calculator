import type { FailureCode, MissingReason, Playlist, Video } from './types.ts';

export type LoadFailure = FailureCode | 'offline' | 'bad-answer' | 'cancelled';
export type LoadResult = { ok: true; playlist: Playlist } | { ok: false; code: LoadFailure };

export interface LoadOptions {
  signal?: AbortSignal;
  /** For tests. */
  fetch?: typeof fetch;
}

/** Longer than the server's own limit, so the server's answer normally arrives first. */
const TIMEOUT_MS = 60_000;

const CODES: readonly string[] = [
  'no-key',
  'bad-key',
  'quota',
  'rate-limited',
  'private',
  'not-found',
  'empty',
  'upstream',
  'bad-request',
] satisfies FailureCode[];
const REASONS: readonly string[] = ['private', 'deleted', 'live', 'unavailable'] satisfies MissingReason[];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function isVideo(v: unknown): v is Video {
  if (!isRecord(v) || typeof v.title !== 'string') return false;
  if (v.id !== undefined && typeof v.id !== 'string') return false;
  if (v.sec === null) return typeof v.reason === 'string' && REASONS.includes(v.reason);
  return typeof v.sec === 'number' && Number.isFinite(v.sec) && v.sec > 0;
}

function isPlaylist(v: unknown): v is Playlist {
  return (
    isRecord(v) &&
    typeof v.id === 'string' &&
    typeof v.title === 'string' &&
    (v.channel === undefined || typeof v.channel === 'string') &&
    Array.isArray(v.videos) &&
    v.videos.length > 0 &&
    v.videos.every(isVideo)
  );
}

/** Asks our own server for a playlist. Never throws. */
export async function loadPlaylist(id: string, options: LoadOptions = {}): Promise<LoadResult> {
  const request = options.fetch ?? fetch;
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const failed = (code: LoadFailure): LoadResult => ({ ok: false, code: options.signal?.aborted ? 'cancelled' : code });

  let response: Response;
  try {
    response = await request(`/api/playlist/${encodeURIComponent(id)}`, { signal });
  } catch {
    return failed(timeout.aborted ? 'upstream' : 'offline');
  }
  // Netlify answers this one itself, before our code runs, so the body is not ours
  if (response.status === 429) return failed('rate-limited');

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    if (timeout.aborted) return failed('upstream');
    return failed(response.status >= 500 ? 'upstream' : 'bad-answer');
  }
  if (response.ok && isRecord(body) && isPlaylist(body.playlist)) return { ok: true, playlist: body.playlist };
  if (!response.ok && isRecord(body) && typeof body.code === 'string' && CODES.includes(body.code)) {
    return failed(body.code as FailureCode);
  }
  return failed(response.status >= 500 ? 'upstream' : 'bad-answer');
}

const MESSAGES: Record<LoadFailure, string> = {
  'no-key': 'This site is not connected to YouTube yet, so links cannot be loaded. The sample tapes still work.',
  'bad-key': 'YouTube did not accept this site’s connection. Its owner has to fix that. The sample tapes still work.',
  quota:
    'This site has used all the questions YouTube allows it in a day. It works again after midnight Pacific time. The sample tapes still work.',
  'rate-limited': 'Too many playlists in a short time. Wait a minute and try again.',
  private: 'That playlist is private. Only its owner can open it. Use a public or unlisted playlist.',
  'not-found': 'YouTube has no public playlist with that ID. It may be private or deleted, or the link may be cut short.',
  empty: 'That playlist has no videos in it.',
  upstream: 'YouTube is not answering right now. Try again in a minute.',
  'bad-request': 'That playlist ID is not valid. Copy the link again.',
  offline: 'No connection. Check your internet and try again.',
  'bad-answer': 'The answer could not be read. Try again in a minute.',
  cancelled: '',
};

/** Plain words for the visitor. */
export const loadMessage = (code: LoadFailure): string => MESSAGES[code];
