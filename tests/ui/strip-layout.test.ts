import { describe, expect, it } from 'vitest';
import { StripLayout } from '../../src/ui/strip-layout.ts';
import { placeVideos } from '../../src/ui/tape.ts';

const tape = placeVideos(
  Array.from({ length: 23 }, (_, i) => ({ title: `v${i}`, sec: i === 3 ? null : 60 + i })),
);
const layout = new StripLayout(tape, 460);

describe('StripLayout', () => {
  it('fills the whole width', () => {
    expect(layout.edges).toHaveLength(24);
    expect(layout.edge(23)).toBeCloseTo(460);
  });
  it('goes from place to pixel and back', () => {
    for (const place of [0, 100, 700, tape.length - 1]) {
      expect(layout.toPlace(layout.toX(place))).toBeCloseTo(place, 5);
    }
  });
  it('snaps to block edges and always reaches both ends', () => {
    expect(layout.nearestEdge(-50, 10)).toBe(0);
    expect(layout.nearestEdge(layout.edge(9), 10)).toBe(10);
    expect(layout.nearestEdge(999, 10)).toBe(23);
    expect(layout.nearestEdge(layout.edge(9), 1)).toBe(9);
  });
});
