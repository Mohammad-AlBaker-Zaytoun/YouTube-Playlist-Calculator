import { describe, expect, it } from 'vitest';
import { placeVideos, playableFrom, videoAt } from '../../src/ui/tape.ts';

const tape = placeVideos([
  { title: 'gone', sec: null, reason: 'deleted' },
  { title: 'a', sec: 10 },
  { title: 'gone', sec: null, reason: 'deleted' },
  { title: 'b', sec: 20 },
  { title: 'gone', sec: null, reason: 'deleted' },
]);

describe('tape', () => {
  it('places videos one after the other', () => {
    expect(tape.starts).toEqual([0, 0, 10, 10, 30, 30]);
    expect(tape.length).toBe(30);
  });
  it('finds the playable video at a place', () => {
    expect([0, 9.9, 10, 29, 30, 99].map((p) => videoAt(tape, p))).toEqual([1, 1, 3, 3, 3, 3]);
  });
  it('steps over videos that are gone', () => {
    expect(playableFrom(tape, 2, 1)).toBe(3);
    expect(playableFrom(tape, 2, -1)).toBe(1);
    expect(playableFrom(tape, 4, 1)).toBeNull();
  });
});
