import { expect, test } from 'vitest';
import { clock, drums, parseIsoDuration, toSeconds, words } from '../../src/core/index.ts';

test.each([
  ['4:05', 245],
  ['1:04:05', 3845],
  ['1:00:10:33', 87_033],
  ['', null],
  ['abc', null],
  [null, null],
])('toSeconds(%s)', (text, sec) => {
  expect(toSeconds(text)).toBe(sec);
});

test.each([
  ['PT15M51S', 951],
  ['PT59S', 59],
  ['PT10H', 36_000],
  ['P1DT10M33S', 87_033],
  ['P2D', 172_800],
  ['P1W', 604_800],
  ['P0D', 0],
  ['P', null],
  ['PT', null],
  ['nonsense', null],
])('parseIsoDuration(%s)', (text, sec) => {
  expect(parseIsoDuration(text)).toBe(sec);
});

test('clock and words', () => {
  expect(clock(87_033)).toBe('24:10:33');
  expect(clock(65)).toBe('1:05');
  expect(clock(59.6)).toBe('1:00');
  expect(words(3599)).toBe('1\u00a0h');
  expect(words(5400)).toBe('1\u00a0h 30\u00a0m');
  expect(words(12)).toBe('12\u00a0s');
});

test('the counter drums spell the time', () => {
  for (const s of [0, 59, 60, 3599, 3600, 86_399, 360_000, 123_456]) {
    const [s1 = 0, s10 = 0, m1 = 0, m10 = 0, h1 = 0, h10 = 0, h100 = 0] = drums(s, 3).map(Math.round);
    expect((h100 * 100 + h10 * 10 + h1) * 3600 + (m10 * 10 + m1) * 60 + s10 * 10 + s1).toBe(s);
  }
});
