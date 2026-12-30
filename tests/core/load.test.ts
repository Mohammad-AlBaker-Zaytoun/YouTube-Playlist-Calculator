import { expect, test } from 'vitest';
import { loadMessage, loadPlaylist } from '../../src/core/index.ts';

const playlist = { id: 'PL1', title: 'T', videos: [{ title: 'a', sec: 5 }, { title: 'b', sec: null, reason: 'private' }] };
const load = (reply: () => Response | Promise<Response>, signal?: AbortSignal) =>
  loadPlaylist('PL1', { fetch: () => Promise.resolve().then(reply), ...(signal ? { signal } : {}) });

test('a good answer', async () => {
  expect(await load(() => Response.json({ playlist }))).toEqual({ ok: true, playlist });
});

test.each([
  ['our own code', () => Response.json({ code: 'quota' }, { status: 503 }), 'quota'],
  ['Netlify’s limit page', () => new Response('Too many', { status: 429 }), 'rate-limited'],
  ['a crash page', () => new Response('<html>', { status: 502 }), 'upstream'],
  ['a page instead of data', () => new Response('<html>'), 'bad-answer'],
  ['an unknown code', () => Response.json({ code: 'constructor' }, { status: 404 }), 'bad-answer'],
  ['no videos', () => Response.json({ playlist: { ...playlist, videos: [] } }), 'bad-answer'],
  ['a wrong length', () => Response.json({ playlist: { ...playlist, videos: [{ title: 'a', sec: '5' }] } }), 'bad-answer'],
  ['no connection', () => Promise.reject(new TypeError('failed')), 'offline'],
] as const)('%s', async (_name, reply, code) => {
  expect(await load(reply)).toEqual({ ok: false, code });
  expect(loadMessage(code)).not.toBe('');
});

test('cancelled by the visitor', async () => {
  const stop = new AbortController();
  stop.abort();
  expect(await load(() => Promise.reject(new DOMException('x', 'AbortError')), stop.signal)).toEqual({
    ok: false,
    code: 'cancelled',
  });
});
