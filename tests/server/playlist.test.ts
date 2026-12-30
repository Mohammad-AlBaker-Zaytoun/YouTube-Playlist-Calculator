import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createFakeYouTube } from '../../dev/fake-youtube.ts';
import netlifyFunction, { config } from '../../netlify/functions/playlist.mts';
import { handlePlaylist, type HandlerOptions } from '../../server/handler.ts';
import type { FailureCode, Playlist } from '../../src/core/index.ts';

const KEY = 'secret-key-0123456789';
const logged = vi.spyOn(console, 'error');

beforeEach(() => {
  logged.mockReset().mockImplementation(() => undefined);
});
afterEach(() => {
  expect(JSON.stringify(logged.mock.calls)).not.toContain('secret-key');
});

async function ask(id: string, options: Partial<HandlerOptions> = {}, init?: RequestInit, query = '') {
  const youtube = createFakeYouTube();
  const request = new Request(`https://site.test/api/playlist/${encodeURIComponent(id)}${query}`, init);
  const response = await handlePlaylist(request, id, { apiKey: KEY, fetch: youtube.fetch, ...options });
  const text = await response.text();
  expect(text + JSON.stringify([...response.headers])).not.toContain('secret-key');
  const body = JSON.parse(text) as { playlist?: Playlist; code?: FailureCode };
  return { status: response.status, headers: response.headers, body, bytes: Buffer.byteLength(text), calls: youtube.calls };
}

test('a playlist, for three units of quota, with the key only in a header', async () => {
  const { status, body, calls, headers } = await ask('PLfake-normal-0001');
  expect(status).toBe(200);
  expect(body.playlist).toMatchObject({ title: 'Invented playlist (normal)', channel: 'Nobody' });
  expect(body.playlist?.videos).toHaveLength(12);
  expect(calls).toHaveLength(3);
  expect(calls.every((c) => c.key === KEY && !c.url.includes(KEY))).toBe(true);
  expect(headers.get('netlify-cdn-cache-control')).toContain('durable');
});

test('private, deleted, live, blocked, day-long and repeated videos', async () => {
  const { body } = await ask('PLfake-mixed-00001');
  expect(body.playlist?.videos.map((v) => v.reason ?? v.sec)).toEqual([
    253, 'private', 87_033, 'deleted', 3720, 'live', 'live', 'unavailable', 59, 36_000, 253,
  ]);
});

test('one video, and only gone videos', async () => {
  expect((await ask('PLfake-single-0001')).body.playlist?.videos).toHaveLength(1);
  expect((await ask('PLfake-gone-000001')).body.playlist?.videos.map((v) => v.sec)).toEqual([null, null]);
});

test('500 videos cost 21 units', async () => {
  const { calls, body } = await ask('PLfake-five-hundred');
  expect(calls).toHaveLength(21);
  expect(new Set(body.playlist?.videos.map((v) => v.id)).size).toBe(500);
});

test('5,000 videos arrive in order and fit in a Netlify answer', async () => {
  const { calls, body, bytes } = await ask('PLfake-five-thousand');
  expect(calls).toHaveLength(201);
  expect(body.playlist?.videos.map((v) => v.title)).toEqual(
    Array.from({ length: 5000 }, (_, i) => `Invented video ${i + 1}`),
  );
  expect(body.playlist?.truncated).toBeUndefined();
  expect(bytes).toBeLessThan(6_000_000);
});

test('a longer list stops at 5,000 and says so', async () => {
  const { body, calls } = await ask('PLfake-too-long-001');
  expect(body.playlist?.videos).toHaveLength(5000);
  expect(body.playlist?.truncated).toBe(true);
  expect(calls).toHaveLength(201);
});

test.each([
  ['PLfake-empty-00001', 404, 'empty'],
  ['PLfake-nothing-here', 404, 'not-found'],
  ['PLfake-private-0001', 403, 'private'],
  ['PLfake-quota-00001', 503, 'quota'],
  ['PLfake-busy-000001', 429, 'rate-limited'],
  ['PLfake-badkey-0001', 503, 'bad-key'],
  ['PLfake-down-000001', 502, 'upstream'],
])('%s answers %i %s', async (id, status, code) => {
  const answer = await ask(id);
  expect([answer.status, answer.body]).toEqual([status, { code }]);
  expect(answer.headers.get('cache-control')).toBe('no-store');
  // Only facts about the playlist may be shared with other visitors, not passing trouble
  expect(answer.headers.has('netlify-cdn-cache-control')).toBe(['empty', 'not-found', 'private'].includes(code));
});

test('no key, or a key with a stray character, asks YouTube nothing', async () => {
  for (const apiKey of [undefined, '', '  ']) {
    const { body, calls } = await ask('PLfake-normal-0001', { apiKey });
    expect([body.code, calls.length]).toEqual(['no-key', 0]);
  }
  const { body, calls } = await ask('PLfake-normal-0001', { apiKey: 'secret-key\n"x"' });
  expect([body.code, calls.length]).toEqual(['bad-key', 0]);
});

test('bad requests ask YouTube nothing', async () => {
  const answers = await Promise.all([
    ask('../videos'),
    ask('WL'),
    ask('PLfake-normal-0001', {}, undefined, '?x=1'),
    ask('PLfake-normal-0001', {}, { method: 'POST' }),
    ask('PLfake-normal-0001', {}, { headers: { 'sec-fetch-site': 'cross-site' } }),
  ]);
  expect(answers.map((a) => [a.status, a.calls.length])).toEqual(answers.map(() => [400, 0]));
});

test('the same ID in other letters is refused, as it would miss the shared cache', async () => {
  const youtube = createFakeYouTube();
  const request = new Request('https://site.test/api/playlist/%50Lfake-normal-0001');
  const response = await handlePlaylist(request, 'PLfake-normal-0001', { apiKey: KEY, fetch: youtube.fetch });
  expect([response.status, youtube.calls.length]).toEqual([400, 0]);
});

test('one hiccup is tried again', async () => {
  const youtube = createFakeYouTube();
  let first = true;
  const flaky: typeof fetch = (input, init) => {
    if (!first) return youtube.fetch(input, init);
    first = false;
    return Promise.reject(new TypeError(`failed ${KEY}`));
  };
  expect((await ask('PLfake-normal-0001', { fetch: flaky })).status).toBe(200);
});

test('a silent or broken YouTube gets a clear answer in time', async () => {
  const slow = await ask('PLfake-slow-000001', { totalTimeoutMs: 100 });
  expect(slow.body.code).toBe('upstream');
  const html = await ask('PLfake-normal-0001', { fetch: () => Promise.resolve(new Response('<html>')) });
  expect(html.body.code).toBe('upstream');
});

test('over a real connection', async () => {
  const youtube = createFakeYouTube();
  const server = createServer((req, res) => {
    void youtube
      .fetch(new Request(new URL(req.url ?? '/', 'http://fake'), { headers: { 'x-goog-api-key': String(req.headers['x-goog-api-key']) } }))
      .then(async (r) => res.writeHead(r.status, { 'content-type': 'application/json' }).end(await r.text()));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    const { body } = await ask('PLfake-five-hundred', { fetch, baseUrl: `http://127.0.0.1:${port}/youtube/v3` });
    expect(body.playlist?.videos).toHaveLength(500);
  } finally {
    server.close();
  }
});

test('the Netlify function reads the key from the environment', async () => {
  vi.stubEnv('YOUTUBE_API_KEY', '');
  const context = { params: { id: 'PLfake-normal-0001' } } as unknown as Parameters<typeof netlifyFunction>[1];
  const response = await netlifyFunction(new Request('https://site.test/api/playlist/PLfake-normal-0001'), context);
  expect(await response.json()).toEqual({ code: 'no-key' });
  expect(config.rateLimit).toMatchObject({ windowLimit: 10, windowSize: 60 });
  vi.unstubAllEnvs();
});
