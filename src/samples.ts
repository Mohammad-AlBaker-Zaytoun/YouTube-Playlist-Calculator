import { toSeconds } from './core/index.ts';
import type { MissingReason, Video } from './core/index.ts';

/** Invented playlists: no real channel, video or picture. A video that is gone has the reason in place of its length. */
type Row = readonly [title: string, length: string];

export interface Sample {
  readonly name: string;
  readonly videos: readonly Video[];
}

const read = (rows: readonly Row[]): Video[] =>
  rows.map(([title, length]) => {
    const sec = toSeconds(length);
    return sec === null ? { title, sec, reason: length as MissingReason } : { title, sec };
  });

export const SAMPLES = {
  boat: {
    name: 'Wooden boat, keel to launch',
    videos: read([
      ['What we are building, and why this one', '8:42'],
      ['Tools you need and tools you can borrow', '21:15'],
      ['Reading the plans without fear', '27:33'],
      ['Choosing timber at the yard', '18:09'],
      ['Lofting the lines on the floor', '46:20'],
      ['Making the moulds', '34:51'],
      ['Setting up a dead straight strongback', '19:44'],
      ['Cutting the keel', '31:07'],
      ['The stem: a curve from straight wood', '38:26'],
      ['Scarf joints that hold', '29:12'],
      ['The transom', '25:40'],
      ['Everything square, checked twice', '12:18'],
      ['Steam box from a kettle and a pipe', '16:35'],
      ['Bending the first rib', '22:58'],
      ['Thirty more ribs', '41:03'],
      ['Fairing: finding the bumps by hand', '33:47'],
      ['How a plank gets its shape', '28:30'],
      ['Garboard, the hardest plank', '52:16'],
      ['Planks two and three', '37:22'],
      ['Planing a rolling bevel', '24:05'],
      ['Copper rivets, one long afternoon', '30:49'],
      ['Planks four to six', '43:38'],
      ['The sheer line, by eye', '20:27'],
      ['When a plank splits', '14:52'],
      ['Turning the hull over', '11:36'],
      ['Cleaning up inside', '17:41'],
      ['Floors and frames', '32:14'],
      ['Gunwales', '35:55'],
      ['Thwarts and knees', '40:08'],
      ['Bunging three hundred holes', '9:59'],
      ['Caulking a seam', '26:31'],
      ['Sanding, honestly', '13:20'],
      ['Primer and first coat', '18:46'],
      ['Varnish without dust', '23:17'],
      ['Making oars, part one', '36:42'],
      ['Making oars, part two', '39:28'],
      ['Rudder and tiller', '28:03'],
      ['Fittings and rope', '21:50'],
      ['Leaks are normal', '15:24'],
      ['Launch day', '48:11'],
      ['One year later', '12:07'],
    ]),
  },
  odds: {
    name: 'Odds and ends, winter shelf',
    videos: read([
      ['Sharpening a kitchen knife on a brick', '6:48'],
      ['A clock with one hand', '14:31'],
      ['Deleted video', 'deleted'],
      ['Bread for people who forget bread', '19:02'],
      ['Rain on a tin roof, all day', '1:00:10:33'],
      ['Fixing a zip in two minutes', '2:00'],
      ['Why old bridges hum', '33:27'],
      ['Folding a map back the right way', '0:47'],
      ['Walking the coast road, no talking', '3:41:18'],
      ['Three knots, slowly', '9:16'],
      ['Private video', 'private'],
      ['The night train, window seat', '1:52:40'],
      ['Repairing a chair that is not worth it', '27:55'],
      ['Snow, then no snow', '4:12'],
    ]),
  },
} as const satisfies Record<string, Sample>;

export type SampleKey = keyof typeof SAMPLES;

export const isSampleKey = (key: string | null): key is SampleKey =>
  key !== null && Object.hasOwn(SAMPLES, key);
