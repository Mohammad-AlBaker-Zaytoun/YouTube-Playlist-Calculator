import { execFileSync } from 'node:child_process';
import { expect, test } from 'vitest';
import { dateDays, longDate, readDate, shortDate, today, watchingDate } from '../../src/core/index.ts';

const every = Array<boolean>(7).fill(true);
const workdays = [false, true, true, true, true, true, false];

test('the year, leap days and weekends', () => {
  expect(dateDays(3, '2026-12-30', every)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  expect(dateDays(4, '2026-12-30', workdays)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-04']);
  expect(dateDays(2, '2028-02-28', every)).toEqual(['2028-02-28', '2028-02-29']);
  expect(dateDays(2, '2027-01-02', workdays)).toEqual(['2027-01-04', '2027-01-05']);
  expect(dateDays(3, '2027-01-01', every.map(() => false))).toEqual([]);
});

test('today depends on where the visitor is', () => {
  const now = new Date('2026-12-31T22:30:00Z');
  expect(today(now, 'Asia/Beirut')).toBe('2027-01-01');
  expect(today(now, 'America/Los_Angeles')).toBe('2026-12-31');
  expect(today(now, 'Pacific/Kiritimati')).toBe('2027-01-01');
});

test('readDate takes only real dates in range', () => {
  expect(readDate('2028-02-29')).toBe('2028-02-29');
  for (const bad of ['2027-02-29', '2027-13-01', '1999-12-31', '2101-01-01', '2027-1-1', '', null, 'x']) {
    expect(readDate(bad)).toBeNull();
  }
});

test('formats, also far in the future', () => {
  expect(shortDate('2027-01-04')).toBe('Mon 4 Jan');
  expect(longDate('2027-01-04')).toBe('Monday 4 January 2027');
  const far = watchingDate(479_999, '2026-12-30', [true, false, false, false, false, false, false]);
  expect(longDate(far ?? '')).toMatch(/^Sunday .* 11226$/);
});

// Runs in fresh processes, because a process reads its time zone once, when it starts.
// Beirut changes its clocks at midnight; Samoa left out 30 December 2011 altogether.
test.each(['Asia/Beirut', 'America/New_York', 'Pacific/Apia', 'Australia/Lord_Howe', 'UTC'])(
  'clock changes in %s never skip or repeat a day',
  (zone) => {
    const script = `
      import { dateDays, longDate } from './src/core/dates.ts';
      const days = dateDays(9000, '2011-01-01', Array(7).fill(true));
      console.log(JSON.stringify([new Set(days).size, days.at(-1), longDate(days[363]), Intl.DateTimeFormat().resolvedOptions().timeZone]));`;
    const output = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      env: { ...process.env, TZ: zone },
      encoding: 'utf8',
    });
    expect(JSON.parse(output)).toEqual([9000, '2035-08-22', 'Friday 30 December 2011', zone]);
  },
);
