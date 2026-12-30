import { describe, expect, it } from 'vitest';
import { bandSize, makeBands } from '../../src/ui/bands.ts';

const starts = (count: number): number[] => Array.from({ length: count + 1 }, (_, i) => i * 10);

describe('bandSize', () => {
  it('keeps one ring per video while the rings can be seen', () => {
    expect(bandSize(41, 72, 1.5, 3)).toBe(1);
    expect(bandSize(1, 1, 1.5, 3)).toBe(1);
  });
  it('groups in round numbers until a ring is readable', () => {
    expect(bandSize(200, 99, 1.5, 3)).toBe(10);
    expect(bandSize(1000, 99, 1.5, 3)).toBe(50);
  });
  it('still answers for more videos than any size suits', () => {
    expect(bandSize(1_000_000, 10, 1.5, 3)).toBe(1000);
  });
});

describe('makeBands', () => {
  it('covers every video once, in order', () => {
    const bands = makeBands(starts(23), 5, 1, 23);
    expect(bands.map((b) => [b.first, b.last])).toEqual([[0, 4], [5, 9], [10, 14], [15, 19], [20, 22]]);
    expect(bands.at(-1)?.end).toBe(230);
  });
  it('cuts a band at both edges of the range', () => {
    const bands = makeBands(starts(20), 10, 4, 12);
    expect(bands.map((b) => [b.first, b.last, b.counted])).toEqual([
      [0, 2, false], [3, 9, true], [10, 11, true], [12, 19, false],
    ]);
  });
  it('handles a range inside one band', () => {
    expect(makeBands(starts(10), 10, 5, 5).map((b) => b.counted)).toEqual([false, true, false]);
  });
  it('is empty without videos', () => {
    expect(makeBands([0], 5, 1, 0)).toEqual([]);
  });
});
