import { playlistUrl } from '../core/index.ts';
import type { Playlist, Source, Video } from '../core/index.ts';
import { SAMPLES } from '../samples.ts';
import type { SampleKey } from '../samples.ts';
import { clamp } from './maths.ts';

/** Videos one after the other, each with a place in seconds from the start of the tape. */
export interface Placed {
  readonly videos: readonly Video[];
  /** Start of each video, plus the end of the last one. */
  readonly starts: readonly number[];
  readonly length: number;
}

/** A playlist as the deck sees it. */
export interface Tape extends Placed {
  readonly source: Source;
  readonly name: string;
  readonly channel: string;
  /** Address on YouTube. Samples have none. */
  readonly url: string | null;
  /** True when YouTube has more videos than this tape holds. */
  readonly truncated: boolean;
}

export function placeVideos(videos: readonly Video[]): Placed {
  const starts = [0];
  let length = 0;
  for (const video of videos) {
    length += video.sec ?? 0;
    starts.push(length);
  }
  return { videos, starts, length };
}

export const sampleTape = (key: SampleKey): Tape => ({
  source: { kind: 'sample', key },
  name: SAMPLES[key].name,
  channel: '',
  url: null,
  truncated: false,
  ...placeVideos(SAMPLES[key].videos),
});

export const playlistTape = (playlist: Playlist): Tape => ({
  source: { kind: 'playlist', id: playlist.id },
  name: playlist.title,
  channel: playlist.channel ?? '',
  url: playlistUrl(playlist.id),
  truncated: playlist.truncated ?? false,
  ...placeVideos(playlist.videos),
});

/** Index of the playable video at a place on the tape. */
export function videoAt(tape: Placed, place: number): number {
  const last = tape.videos.length - 1;
  let low = 0;
  let high = last;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if ((tape.starts[middle] ?? 0) <= place) low = middle;
    else high = middle - 1;
  }
  while (low > 0 && !tape.videos[low]?.sec) low--;
  while (low < last && !tape.videos[low]?.sec) low++;
  return low;
}

/** The next playable video from `index` in one direction, or null when there is none. */
export function playableFrom(tape: Placed, index: number, step: 1 | -1): number | null {
  for (let i = clamp(index, 0, tape.videos.length - 1); tape.videos[i]; i += step) {
    if (tape.videos[i]?.sec) return i;
  }
  return null;
}
