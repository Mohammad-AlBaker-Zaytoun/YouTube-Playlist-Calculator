import { isPlaylistId } from '../src/core/link.ts';
import type { FailureCode } from '../src/core/types.ts';
import { fetchPlaylist, PlaylistError, type YouTubeOptions } from './youtube.ts';

export interface HandlerOptions extends Omit<YouTubeOptions, 'apiKey'> {
  apiKey: string | undefined;
}

const STATUS: Record<FailureCode, number> = {
  'bad-request': 400,
  private: 403,
  'not-found': 404,
  empty: 404,
  'rate-limited': 429,
  upstream: 502,
  'no-key': 503,
  'bad-key': 503,
  quota: 503,
};

/**
 * Netlify's shared cache answers repeated requests, so a popular playlist costs quota once.
 * YouTube allows keeping its data for 30 days at most; here it is 30 hours at most.
 */
const CACHE_FOUND = 'public, durable, max-age=21600, stale-while-revalidate=86400';
/** Short, because a visitor may make the playlist public or add videos and try again. */
const CACHE_MISSING = 'public, durable, max-age=120';
const CACHEABLE_FAILURES: ReadonlySet<FailureCode> = new Set(['private', 'not-found', 'empty']);

function answer(status: number, body: unknown, headers: Record<string, string>): Response {
  return Response.json(body, { status, headers: { 'x-content-type-options': 'nosniff', ...headers } });
}

function failure(code: FailureCode): Response {
  const headers: Record<string, string> = { 'cache-control': 'no-store' };
  if (CACHEABLE_FAILURES.has(code)) headers['netlify-cdn-cache-control'] = CACHE_MISSING;
  if (code === 'rate-limited') headers['retry-after'] = '60';
  return answer(STATUS[code], { code }, headers);
}

/** GET /api/playlist/:id */
export async function handlePlaylist(request: Request, id: string, options: HandlerOptions): Promise<Response> {
  // Extra query text, or letters written as %50, would give the same playlist a new cache entry
  // each time, and use up quota. So only the plain address is answered.
  const { pathname, search } = new URL(request.url);
  const isPlain = !search && pathname.endsWith(`/${id}`);
  if (request.method !== 'GET' || !isPlain || !isPlaylistId(id)) return failure('bad-request');
  // Other sites may not spend this site's quota through their visitors' browsers
  if (request.headers.get('sec-fetch-site') === 'cross-site') return failure('bad-request');

  const apiKey = options.apiKey?.trim();
  if (!apiKey) return failure('no-key');
  // A key with a stray character cannot be sent in a header, and the error would quote it
  if (!/^[\w-]+$/.test(apiKey)) return failure('bad-key');

  try {
    const playlist = await fetchPlaylist(id, { ...options, apiKey });
    return answer(200, { playlist }, { 'cache-control': 'public, max-age=600', 'netlify-cdn-cache-control': CACHE_FOUND });
  } catch (error) {
    const code = error instanceof PlaylistError ? error.code : 'upstream';
    if (code === 'bad-key' || code === 'quota' || code === 'upstream') console.error(`playlist: ${code}`);
    return failure(code);
  }
}
