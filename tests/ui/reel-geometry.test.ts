import { describe, expect, it } from 'vitest';
import { makeBands } from '../../src/ui/bands.ts';
import { areaPerSecond, HUB, LEFT, placeAtPoint, radiusFor, RIGHT, splitAt } from '../../src/ui/reel-geometry.ts';

const LENGTH = 36_000;

describe('reel geometry', () => {
  it('finds the same place it was drawn at, on both reels', () => {
    const area = areaPerSecond(LENGTH);
    const left = { x: LEFT.x + radiusFor(LENGTH - 20_000, area), y: LEFT.y };
    expect(placeAtPoint(left, 9_000, LENGTH)).toBeCloseTo(20_000, 3);
    const right = { x: RIGHT.x, y: RIGHT.y + radiusFor(4_000, area) };
    expect(placeAtPoint(right, 9_000, LENGTH)).toBeCloseTo(4_000, 3);
  });
  it('ignores the hub and the empty shell', () => {
    expect(placeAtPoint({ x: LEFT.x + HUB / 2, y: LEFT.y }, 0, LENGTH)).toBeNull();
    expect(placeAtPoint({ x: RIGHT.x + HUB + 20, y: RIGHT.y }, 0, LENGTH)).toBeNull();
  });
  it('keeps every second when the tape is part way through', () => {
    const bands = makeBands([0, 100, 100, 250, 400], 1, 1, 4);
    const { left, right } = splitAt(bands, 180);
    const add = (list: [unknown, number][]): number => list.reduce((sum, [, s]) => sum + s, 0);
    expect(add(left)).toBe(220);
    expect(add(right)).toBe(180);
  });
  it('has no area without a length', () => {
    expect(areaPerSecond(0)).toBe(0);
  });
});
