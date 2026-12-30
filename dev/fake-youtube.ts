/**
 * A stand-in for the YouTube Data API, for tests and for `vite --mode fake`. It keeps the real
 * API's limits (50 per page, 50 IDs per call) and error shapes. All content is invented.
 */
interface FakeVideo {
  id: string;
  title: string;
  duration?: string;
  privacy?: string;
  /** Still in the playlist, but YouTube no longer returns the video itself. */
  gone?: boolean;
}

const MINUTES = [8, 21, 27, 18, 46, 34, 19, 31, 38, 29, 25, 12];

const videoId = (list: string, n: number) => `${list.slice(7, 9)}${String(n).padStart(9, '0')}`;

const plain = (list: string, count: number): FakeVideo[] =>
  Array.from({ length: count }, (_, i) => ({
    id: videoId(list, i),
    title: `Invented video ${i + 1}`,
    duration: `PT${MINUTES[i % MINUTES.length] ?? 10}M${(i * 7) % 60}S`,
  }));

const SIZES: Record<string, number> = {
  'PLfake-normal-0001': 12,
  'PLfake-slow-000001': 12,
  'PLfake-single-0001': 1,
  'PLfake-five-hundred': 500,
  'PLfake-five-thousand': 5000,
  'PLfake-too-long-001': 5120,
  'PLfake-empty-00001': 0,
};
const LISTS: Record<string, FakeVideo[]> = {};
for (const [id, size] of Object.entries(SIZES)) LISTS[id] = plain(id, size);

LISTS['PLfake-mixed-00001'] = [
  { id: 'mixed000001', title: 'First, a short one', duration: 'PT4M13S' },
  { id: 'mixed000002', title: 'Private video', privacy: 'private', gone: true },
  { id: 'mixed000003', title: 'Rain on a tin roof, all day', duration: 'P1DT10M33S' },
  { id: 'mixed000004', title: 'Deleted video', privacy: 'privacyStatusUnspecified', gone: true },
  { id: 'mixed000005', title: 'كيف نصنع قارباً من الخشب، الجزء الأول', duration: 'PT1H2M' },
  { id: 'mixed000006', title: 'On air now', duration: 'P0D' },
  { id: 'mixed000007', title: 'Premiere next week' },
  { id: 'mixed000008', title: 'Taken down in your country', gone: true },
  { id: 'mixed000009', title: `A very long title ${'that keeps going '.repeat(5)}`.slice(0, 100), duration: 'PT59S' },
  { id: 'mixed000010', title: '<b>Bold</b> & "quoted"', duration: 'PT10H' },
  { id: 'mixed000001', title: 'First, a short one', duration: 'PT4M13S' },
];
LISTS['PLfake-gone-000001'] = [
  { id: 'gone0000001', title: 'Deleted video', privacy: 'privacyStatusUnspecified', gone: true },
  { id: 'gone0000002', title: 'Private video', privacy: 'private', gone: true },
];

const VIDEOS = new Map(
  Object.values(LISTS)
    .flat()
    .map((v) => [v.id, v]),
);

const failure = (status: number, reason: string, detail?: string) =>
  Response.json(
    {
      error: {
        code: status,
        message: `Fake failure: ${reason}`,
        errors: [{ message: `Fake failure: ${reason}`, domain: 'global', reason }],
        ...(detail
          ? { details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: detail, domain: 'googleapis.com' }] }
          : {}),
      },
    },
    { status },
  );

const SCENARIOS: Record<string, () => Response> = {
  'PLfake-private-0001': () => failure(403, 'playlistItemsNotAccessible'),
  'PLfake-quota-00001': () => failure(403, 'quotaExceeded'),
  'PLfake-busy-000001': () => failure(429, 'rateLimitExceeded', 'RATE_LIMIT_EXCEEDED'),
  'PLfake-badkey-0001': () => failure(400, 'badRequest', 'API_KEY_INVALID'),
  'PLfake-down-000001': () => failure(503, 'backendError'),
};

export interface FakeYouTube {
  fetch: typeof fetch;
  /** Every call that arrived. Each one costs one unit of quota on the real API. */
  calls: { resource: string; url: string; key: string | null }[];
}

export function createFakeYouTube(options: { latencyMs?: number } = {}): FakeYouTube {
  const calls: FakeYouTube['calls'] = [];

  const respond = async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const query = url.searchParams;
    const resource = url.pathname.split('/').at(-1) ?? '';
    const key = request.headers.get('x-goog-api-key');
    calls.push({ resource, url: request.url, key });
    if (options.latencyMs) await new Promise((resolve) => setTimeout(resolve, options.latencyMs));

    if (!key) return failure(403, 'forbidden', 'ACCESS_DENIED');
    if (!query.get('part')) return failure(400, 'missingRequiredParameter');

    if (resource === 'videos') {
      const ids = (query.get('id') ?? '').split(',');
      if (ids.length > 50) return failure(400, 'invalidFilters');
      const items = ids.flatMap((id) => {
        const video = VIDEOS.get(id);
        if (!video || video.gone) return [];
        return [{ id, contentDetails: video.duration ? { duration: video.duration } : {} }];
      });
      return Response.json({ items });
    }

    const id = query.get(resource === 'playlists' ? 'id' : 'playlistId') ?? '';
    if (id === 'PLfake-slow-000001') await new Promise((resolve) => setTimeout(resolve, 4000));
    const videos = LISTS[id];
    if (resource === 'playlists') {
      if (/quota|busy|badkey|down/.test(id)) return SCENARIOS[id]?.() ?? failure(404, 'notFound');
      return Response.json({
        items: videos ? [{ snippet: { title: `Invented playlist (${id.split('-')[1]})`, channelTitle: 'Nobody' } }] : [],
      });
    }
    if (resource !== 'playlistItems') return failure(404, 'notFound');
    const scenario = SCENARIOS[id];
    if (scenario) return scenario();
    if (!videos) return failure(404, 'playlistNotFound');

    const size = Number(query.get('maxResults') ?? 5);
    if (size > 50) return failure(400, 'invalidValue');
    const start = Number(query.get('pageToken')?.replace('page-', '') ?? 0);
    const next = start + size;
    return Response.json({
      ...(next < videos.length ? { nextPageToken: `page-${next}` } : {}),
      items: videos.slice(start, next).map((v) => ({
        snippet: { title: v.title, resourceId: { videoId: v.id } },
        status: { privacyStatus: v.privacy ?? 'public' },
      })),
    });
  };

  return {
    calls,
    fetch: (input, init) => {
      const request = new Request(input, init);
      return new Promise((resolve, reject) => {
        const abort = () => {
          reject(new DOMException('Aborted', 'AbortError'));
        };
        if (request.signal.aborted) {
          abort();
          return;
        }
        request.signal.addEventListener('abort', abort);
        respond(request).then(resolve, reject);
      });
    },
  };
}
