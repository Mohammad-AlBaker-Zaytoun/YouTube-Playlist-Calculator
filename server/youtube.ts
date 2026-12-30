import { parseIsoDuration } from '../src/core/time.ts';
import { MAX_VIDEOS, type FailureCode, type MissingReason, type Playlist, type Video } from '../src/core/types.ts';

const API = 'https://www.googleapis.com/youtube/v3';
const PAGE_SIZE = 50; // the most YouTube returns, and the most IDs it takes, per call
const RETRY_AFTER_MS = 300;

export interface YouTubeOptions {
  apiKey: string;
  /** For tests. */
  fetch?: typeof fetch;
  baseUrl?: string;
  /** Netlify stops a function after 60 seconds, so we give up earlier and can still answer. */
  totalTimeoutMs?: number;
  callTimeoutMs?: number;
}

/** A failure we can explain. It never carries text from YouTube or from the request. */
export class PlaylistError extends Error {
  readonly code: FailureCode;
  constructor(code: FailureCode) {
    super(code);
    this.name = 'PlaylistError';
    this.code = code;
  }
}

type Resource = 'playlists' | 'playlistItems' | 'videos';

interface ListAnswer<T> {
  items?: T[];
  nextPageToken?: string;
}
interface PlaylistRow {
  snippet?: { title?: string; channelTitle?: string };
}
interface ItemRow {
  snippet?: { title?: string; resourceId?: { videoId?: string } };
  status?: { privacyStatus?: string };
}
interface VideoRow {
  id?: string;
  contentDetails?: { duration?: string };
}
interface ErrorAnswer {
  error?: { errors?: { reason?: string }[]; details?: { reason?: string }[] };
}

const BAD_KEY =
  /^(API_KEY_\w+|SERVICE_DISABLED|ACCESS_DENIED|CONSUMER_\w+|keyInvalid|keyExpired|accessNotConfigured|ipRefererBlocked)$/;

async function explain(response: Response, resource: Resource): Promise<PlaylistError> {
  const body = (await response.json().catch(() => null)) as ErrorAnswer | null;
  const reasons = [...(body?.error?.errors ?? []), ...(body?.error?.details ?? [])].map((e) => e.reason ?? '');
  const has = (pattern: RegExp) => reasons.some((reason) => pattern.test(reason));

  if (has(BAD_KEY)) return new PlaylistError('bad-key');
  if (has(/^(quotaExceeded|dailyLimitExceeded)$/)) return new PlaylistError('quota');
  if (response.status === 429 || has(/^(rateLimitExceeded|userRateLimitExceeded|RATE_LIMIT_EXCEEDED)$/)) {
    return new PlaylistError('rate-limited');
  }
  if (resource === 'playlistItems') {
    if (response.status === 404) return new PlaylistError('not-found');
    if (response.status === 403) return new PlaylistError('private');
  }
  return new PlaylistError('upstream');
}

function createClient(options: YouTubeOptions, signal: AbortSignal) {
  const request = options.fetch ?? fetch;
  const callTimeout = options.callTimeoutMs ?? 10_000;

  async function once(url: string): Promise<Response | null> {
    try {
      return await request(url, {
        // In a header, not in the address, so the key cannot end up in a log or an error
        headers: { 'x-goog-api-key': options.apiKey, accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(callTimeout)]),
      });
    } catch {
      return null;
    }
  }

  return async function list<T>(resource: Resource, params: Record<string, string>): Promise<ListAnswer<T>> {
    const url = `${options.baseUrl ?? API}/${resource}?${new URLSearchParams(params).toString()}`;
    let response = await once(url);
    if ((!response || response.status >= 500) && !signal.aborted) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
      response = await once(url);
    }
    if (!response) throw new PlaylistError('upstream');
    if (!response.ok) throw await explain(response, resource);
    try {
      return (await response.json()) as ListAnswer<T>;
    } catch {
      throw new PlaylistError('upstream');
    }
  };
}

type List = ReturnType<typeof createClient>;

async function fetchDurations(list: List, ids: string[]): Promise<Map<string, string | undefined>> {
  if (!ids.length) return new Map();
  const answer = await list<VideoRow>('videos', {
    part: 'contentDetails',
    id: [...new Set(ids)].join(','),
    fields: 'items(id,contentDetails/duration)',
  });
  return new Map((answer.items ?? []).map((v) => [v.id ?? '', v.contentDetails?.duration]));
}

const tidy = (text: string | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

/** YouTube keeps a gone video in the list, under a placeholder title and without a length. */
function whyGone(row: ItemRow): MissingReason {
  const title = row.snippet?.title;
  const privacy = row.status?.privacyStatus;
  if (privacy === 'private' || title === 'Private video') return 'private';
  if (privacy === 'privacyStatusUnspecified' || title === 'Deleted video') return 'deleted';
  return 'unavailable';
}

function toVideo(row: ItemRow, durations: Map<string, string | undefined>): Video {
  const id = row.snippet?.resourceId?.videoId ?? '';
  const title = tidy(row.snippet?.title) || 'Untitled video';
  if (!durations.has(id)) return { id, title, sec: null, reason: whyGone(row) };
  // A stream that is running or has not started has no length, or the length P0D
  const sec = parseIsoDuration(durations.get(id) ?? '');
  return sec ? { id, title, sec } : { id, title, sec: null, reason: 'live' };
}

async function fetchVideos(list: List, playlistId: string): Promise<{ videos: Video[]; truncated: boolean }> {
  const pages: Promise<Video[]>[] = [];
  let pageToken: string | undefined;
  do {
    const page = await list<ItemRow>('playlistItems', {
      part: 'snippet,status',
      playlistId,
      maxResults: String(PAGE_SIZE),
      fields: 'nextPageToken,items(snippet(title,resourceId/videoId),status/privacyStatus)',
      ...(pageToken ? { pageToken } : {}),
    });
    const rows = page.items ?? [];
    const ids = rows.flatMap((row) => row.snippet?.resourceId?.videoId ?? []);
    // Lengths are asked for while the next page is on its way
    const videos = fetchDurations(list, ids).then((durations) => rows.map((row) => toVideo(row, durations)));
    videos.catch(() => undefined); // reported by Promise.all below, or replaced by an earlier failure
    pages.push(videos);
    pageToken = page.nextPageToken;
  } while (pageToken && pages.length < MAX_VIDEOS / PAGE_SIZE);

  return { videos: (await Promise.all(pages)).flat(), truncated: pageToken !== undefined };
}

/** Reads a whole public playlist. Fails only with a PlaylistError. */
export async function fetchPlaylist(id: string, options: YouTubeOptions): Promise<Playlist> {
  const stop = new AbortController();
  const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(options.totalTimeoutMs ?? 45_000)]);
  const list = createClient(options, signal);
  try {
    const about = list<PlaylistRow>('playlists', {
      part: 'snippet',
      id,
      fields: 'items/snippet(title,channelTitle)',
    });
    about.catch(() => undefined); // the video list explains a failure better, so it is awaited first
    const { videos, truncated } = await fetchVideos(list, id);
    const snippet = (await about).items?.[0]?.snippet;
    if (!videos.length) throw new PlaylistError(snippet ? 'empty' : 'not-found');

    const channel = tidy(snippet?.channelTitle);
    return {
      id,
      title: tidy(snippet?.title) || 'Untitled playlist',
      ...(channel ? { channel } : {}),
      videos,
      ...(truncated ? { truncated } : {}),
    };
  } catch (error) {
    throw error instanceof PlaylistError ? error : new PlaylistError('upstream');
  } finally {
    stop.abort(); // ends calls that are still running after a failure
  }
}
