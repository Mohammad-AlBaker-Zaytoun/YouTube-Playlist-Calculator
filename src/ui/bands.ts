/**
 * In a long playlist one ring per video would be thinner than a hair. Neighbouring
 * videos then share a ring, always the same round number of them, and the page says how many.
 */
export interface Band {
  /** Index of the first and last video in the band. */
  first: number;
  last: number;
  /** Place on the tape, in seconds of video. */
  start: number;
  end: number;
  /** False when these videos are outside the range the visitor chose. */
  counted: boolean;
  /** Which of the two shades it gets, so that neighbours differ. */
  shade: 0 | 1;
}

const SIZES = [2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000] as const;

/**
 * @param room pixels available for all videos together
 * @param tooThin below this average, single videos are grouped
 * @param readable the average a group should reach
 */
export function bandSize(count: number, room: number, tooThin: number, readable: number): number {
  if (count < 2 || room / count >= tooThin) return 1;
  const fits = SIZES.find((size) => room / Math.ceil(count / size) >= readable);
  return fits ?? SIZES[SIZES.length - 1] ?? 1;
}

/** `starts` has one entry more than there are videos. `from` and `to` count from 1. */
export function makeBands(starts: readonly number[], size: number, from: number, to: number): Band[] {
  const count = starts.length - 1;
  const bands: Band[] = [];
  let first = 0;
  while (first < count) {
    const group = Math.floor(first / size);
    // A band never crosses the edge of the chosen range, so its colour is always true.
    let next = Math.min(count, (group + 1) * size);
    if (first < from - 1) next = Math.min(next, from - 1);
    else if (first < to) next = Math.min(next, to);
    bands.push({
      first,
      last: next - 1,
      start: starts[first] ?? 0,
      end: starts[next] ?? 0,
      counted: first >= from - 1 && first < to,
      shade: group % 2 === 0 ? 0 : 1,
    });
    first = next;
  }
  return bands;
}
