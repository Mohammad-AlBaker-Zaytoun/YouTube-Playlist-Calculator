export type LinkResult = { ok: true; id: string } | { ok: false; error: string };

const YOUTUBE_HOST = /^(?:[a-z0-9-]+\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)$/i;
const LINK_IN_TEXT =
  /(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:youtube\.com|youtube-nocookie\.com|youtu\.be)(?![.\w-]*\w)(?:[/?#][^\s"'<>]*)?/i;
const ID_SHAPE = /^(?:PL|UU|FL|OL|EC|SP|TL|RD|LL|WL|LM)[A-Za-z0-9_-]*$/;
const MIN_ID = 13;
const MAX_ID = 64;
/** YouTube wraps links in these when it redirects, shares by mail or asks for consent. */
const WRAPPERS = ['u', 'continue', 'next', 'q', 'url'];

const fail = (error: string): LinkResult => ({ ok: false, error });

/** Official music playlists start like a mix but are fixed lists. */
const isMix = (id: string) => id.startsWith('RD') && !id.startsWith('RDCLAK');

/** True for an ID that is worth asking YouTube about. The server uses the same check. */
export const isPlaylistId = (id: string): boolean => checkId(id).ok;

function checkId(id: string): LinkResult {
  if (/^(WL|LL|LM)$/.test(id)) {
    return fail(
      'That is a private list (Watch later or Liked). Only its owner can open it. Use a public or unlisted playlist.',
    );
  }
  if (!ID_SHAPE.test(id)) {
    return fail('The playlist ID in that link has characters YouTube does not use. Copy the link again.');
  }
  if (isMix(id)) {
    return fail('That is a YouTube mix. It is made up as you watch and has no fixed length. Use a normal playlist.');
  }
  if (id.length < MIN_ID) return fail('That playlist ID looks cut short. Copy the whole link again.');
  if (id.length > MAX_ID) return fail('That playlist ID is too long. Copy the link again.');
  return { ok: true, id };
}

function toUrl(text: string): URL | null {
  return URL.parse(/^https?:\/\//i.test(text) ? text : `https://${text}`);
}

function findId(url: URL, depth = 0): string | null {
  const list = url.searchParams.get('list')?.trim();
  if (list) return list;
  const browse = /^\/browse\/VL([\w-]+)/.exec(url.pathname);
  if (browse?.[1]) return browse[1];
  if (depth > 1) return null;
  for (const name of WRAPPERS) {
    const inner = url.searchParams.get(name);
    const target = inner ? URL.parse(inner, 'https://www.youtube.com') : null;
    if (target && YOUTUBE_HOST.test(target.hostname)) {
      const id = findId(target, depth + 1);
      if (id) return id;
    }
  }
  return null;
}

/** Finds the playlist ID in a link, a bare ID, or a shared message that contains a link. */
export function parsePlaylistLink(raw: string): LinkResult {
  const text = raw
    .slice(0, 4000)
    .trim()
    .replace(/^[<"'\s]+|[>"'\s]+$/g, '')
    .replace(/&amp;/gi, '&');
  if (!text) return fail('Paste a playlist link first.');
  if (ID_SHAPE.test(text)) return checkId(text);

  const found = LINK_IN_TEXT.exec(text);
  const url = toUrl(found ? found[0] : text);
  if (!url) return fail('That is not a link. Paste a YouTube playlist link or its ID.');

  // "notyoutube.com" and "evil.com/youtube.com" contain a match but are not YouTube
  const glued = found !== null && /[\w.\-/@]/.test(text[found.index - 1] ?? ' ');
  if (glued || !YOUTUBE_HOST.test(url.hostname)) {
    return fail('That is not a YouTube link. It should start with youtube.com or youtu.be.');
  }

  const id = findId(url);
  if (id) return checkId(id);
  if (/^\/(channel|c|user|@)/.test(url.pathname)) {
    return fail('That is a channel, not a playlist. Open one of its playlists and copy that link.');
  }
  if (/^\/(watch|shorts|live|embed)/.test(url.pathname) || /youtu\.be$/i.test(url.hostname)) {
    return fail('That link is for one video. Open the playlist it belongs to and copy that link.');
  }
  return fail('There is no playlist in that link. A playlist link has “list=” in it.');
}

export const playlistUrl = (id: string): string => `https://www.youtube.com/playlist?list=${encodeURIComponent(id)}`;

/** The video on YouTube, opened inside its playlist when that is known. */
export function videoUrl(videoId: string, playlistId?: string): string {
  const query = new URLSearchParams({ v: videoId });
  if (playlistId) query.set('list', playlistId);
  return `https://www.youtube.com/watch?${query.toString()}`;
}
