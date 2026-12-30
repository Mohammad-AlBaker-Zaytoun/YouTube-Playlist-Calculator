import type { Band } from './bands.ts';
import { clamp } from './maths.ts';

/** All in the units of the cassette drawing, which is 1000 wide. */
export const SHELL_WIDTH = 1000;
export const LEFT = { x: 288, y: 305 };
export const RIGHT = { x: 712, y: 305 };
export const HUB = 92;
const FULL = 238;
const FULL_LENGTH = 30 * 3600;

export interface Point {
  x: number;
  y: number;
}

/**
 * Tape area per second. A longer playlist makes a thicker reel, and 30 hours fills the shell.
 * Area grows evenly with time, as on a real reel.
 */
export function areaPerSecond(length: number): number {
  if (length <= 0) return 0;
  return ((FULL * FULL - HUB * HUB) * clamp(length / FULL_LENGTH, 0.3, 1)) / length;
}

export const radiusFor = (seconds: number, area: number): number =>
  Math.sqrt(HUB * HUB + area * Math.max(0, seconds));

export const secondsAtRadius = (radius: number, area: number): number =>
  area > 0 ? (radius * radius - HUB * HUB) / area : 0;

/** Where a straight piece of tape leaves a reel on its way to a roller. */
export function tangent(centre: Point, radius: number, roller: Point, side: 1 | -1): Point {
  const dx = roller.x - centre.x;
  const dy = roller.y - centre.y;
  const angle = Math.atan2(dy, dx) + side * Math.acos(Math.min(1, radius / Math.hypot(dx, dy)));
  return { x: centre.x + radius * Math.cos(angle), y: centre.y + radius * Math.sin(angle) };
}

/** The place on the tape under a point of the drawing, or null when it is not on wound tape. */
export function placeAtPoint(point: Point, place: number, length: number): number | null {
  const area = areaPerSecond(length);
  // The left reel holds what is still to come, with the next second on the outside.
  // The right reel holds what has passed, with the latest second on the outside.
  for (const [centre, wound, read] of [
    [LEFT, length - place, (s: number) => length - s],
    [RIGHT, place, (s: number) => s],
  ] as const) {
    const radius = Math.hypot(point.x - centre.x, point.y - centre.y);
    if (radius < HUB) continue;
    const seconds = secondsAtRadius(radius, area);
    if (seconds <= wound) return read(seconds);
  }
  return null;
}

/** The bands on each reel, from the outside in, with the seconds of each that are wound there. */
export function splitAt(
  bands: readonly Band[],
  place: number,
): { left: [Band, number][]; right: [Band, number][] } {
  const left: [Band, number][] = [];
  const right: [Band, number][] = [];
  for (const band of bands) {
    if (band.start === band.end) continue;
    if (band.end > place) left.push([band, band.end - Math.max(band.start, place)]);
    if (band.start < place) right.unshift([band, Math.min(band.end, place) - band.start]);
  }
  return { left, right };
}
