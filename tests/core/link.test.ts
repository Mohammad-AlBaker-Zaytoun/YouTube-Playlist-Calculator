import { describe, expect, test } from 'vitest';
import { isPlaylistId, parsePlaylistLink, playlistUrl, videoUrl } from '../../src/core/index.ts';

const id = 'PLabcdEFGH1234_-xyzABCDEFGHIJ56789';
const encoded = encodeURIComponent(`https://www.youtube.com/playlist?list=${id}&si=1`);

describe('links that lead to the playlist', () => {
  test.each([
    id,
    ` ${id}\n`,
    `"${id}"`,
    `https://www.youtube.com/playlist?list=${id}`,
    `https://youtube.com/playlist?list=${id}&si=AbC_12-x`,
    `youtube.com/playlist?si=zz&list=${id}`,
    `https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=${id}&index=7`,
    `https://www.youtube.com/watch?v=x&list=${id}&index=7&pp=iAQB&t=30s`,
    `https://youtu.be/dQw4w9WgXcQ?list=${id}&si=foo`,
    `https://m.youtube.com/playlist?list=${id}`,
    `https://music.youtube.com/playlist?list=${id}&si=q`,
    `https://music.youtube.com/browse/VL${id}`,
    `https://www.youtube-nocookie.com/embed/videoseries?list=${id}`,
    `https://www.youtube.com/shorts/abc?list=${id}`,
    `www.youtube.com/live/abc?list=${id}`,
    `http://YouTube.com/playlist?list=${id}#x`,
    `HTTPS://WWW.YOUTUBE.COM/playlist?list=${id}`,
    `https://www.youtube.com/playlist?list=${id}&amp;si=1`,
    `<https://youtube.com/playlist?list=${id}>`,
    `Look at this https://youtube.com/playlist?list=${id}&si=1`,
    `شاهد هذه القائمة https://youtube.com/playlist?list=${id}`,
    `https://www.youtube.com/attribution_link?a=x&u=%2Fwatch%3Fv%3Dabc%26list%3D${id}`,
    `https://consent.youtube.com/m?continue=${encoded}&gl=DE`,
  ])('%s', (link) => {
    expect(parsePlaylistLink(link)).toEqual({ ok: true, id });
  });

  test.each(['OLAK5uy_kabcdefghijklmnopqrstuvwxyz012345', 'RDCLAK5uy_kabcdefghijklmnopqrstuvwxyz01', 'UUabcdefghijklmnopqrstuv'])(
    'other fixed lists: %s',
    (list) => {
      expect(parsePlaylistLink(`https://music.youtube.com/playlist?list=${list}`)).toEqual({ ok: true, id: list });
    },
  );
});

test.each([
  ['', /Paste a playlist link first/],
  ['hello', /not a YouTube link/],
  ['two words', /not a link/],
  [`https://vimeo.com/1?list=${id}`, /not a YouTube link/],
  [`https://notyoutube.com/playlist?list=${id}`, /not a YouTube link/],
  [`https://youtube.com.evil.com/playlist?list=${id}`, /not a YouTube link/],
  [`https://evil.com/youtube.com/playlist?list=${id}`, /not a YouTube link/],
  ['https://youtu.be/dQw4w9WgXcQ', /one video/],
  ['https://www.youtube.com/@someone', /channel/],
  ['https://youtube.com/playlist?list=WL', /private list/],
  ['https://youtube.com/watch?v=a&list=RDabcdefghijklm', /mix/],
  ['https://youtube.com/playlist?list=PLabc', /cut short/],
  [`https://youtube.com/playlist?list=PL${'a'.repeat(80)}`, /too long/],
  ['https://youtube.com/playlist?list=PLabcdefghijk%20zzz', /characters YouTube does not use/],
  ['https://youtube.com/', /no playlist/],
  [`https://www.youtube.com/redirect?q=${encodeURIComponent(`https://evil.com/?list=${id}`)}`, /no playlist/],
])('explains what is wrong with "%s"', (link, message) => {
  const result = parsePlaylistLink(link);
  expect(result.ok ? '' : result.error).toMatch(message);
});

test('very long rubbish is refused quickly', () => {
  const started = performance.now();
  expect(parsePlaylistLink('youtube.'.repeat(200_000)).ok).toBe(false);
  expect(performance.now() - started).toBeLessThan(500);
});

test('the ID check refuses anything that could change the request', () => {
  for (const bad of ['', 'PL', '../videos?id=1', `${id}&key=1`, `${id}\n`, 'WL', 'RDabcdefghijklmnop']) {
    expect(isPlaylistId(bad)).toBe(false);
  }
});

test('links back to YouTube', () => {
  expect(playlistUrl(id)).toBe(`https://www.youtube.com/playlist?list=${id}`);
  expect(videoUrl('abc', id)).toBe(`https://www.youtube.com/watch?v=abc&list=${id}`);
});
