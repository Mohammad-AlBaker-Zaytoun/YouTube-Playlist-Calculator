import { expect, test } from 'vitest';
import { decodeShare, encodeShare, snapHours, type ShareState } from '../../src/core/index.ts';

const weekdays = Array<boolean>(7).fill(true);
const id = 'PLabcdEFGH1234_-xyzABCDEFGHIJ56789';

test('a link brings every setting back', () => {
  const state: ShareState = {
    source: { kind: 'playlist', id },
    speed: 1.75,
    hours: 2.25,
    weekdays: [false, true, true, true, true, true, false],
    start: '2027-01-04',
    from: 3,
    to: 40,
  };
  expect(encodeShare(state)).toBe(`list=${id}&speed=1.75&from=3&to=40&hours=2.25&days=0111110&start=2027-01-04`);
  expect(decodeShare(`#${encodeShare(state)}`)).toEqual(state);
});

test('usual settings are left out', () => {
  expect(encodeShare({ source: { kind: 'sample', key: 'boat' }, speed: 1, hours: 1, weekdays })).toBe('tape=boat');
});

test('damaged parts are dropped one by one', () => {
  expect(
    decodeShare('#tape=%3Cscript%3E&list=WL&speed=9&hours=99&days=0000000&start=2027-02-30&from=0&to=-4&x=%E0%A4%A'),
  ).toEqual({});
  expect(decodeShare('')).toEqual({});
  expect(decodeShare('#speed=2&hours=abc')).toEqual({ speed: 2 });
});

test('snapHours', () => {
  expect([0, 0.3, 1.13, 50].map(snapHours)).toEqual([0.25, 0.25, 1.25, 12]);
});
