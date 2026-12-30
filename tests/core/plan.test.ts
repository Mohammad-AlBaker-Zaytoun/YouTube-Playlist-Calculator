import { describe, expect, test } from 'vitest';
import { planDays, planText, readRange, SPEEDS, totals, type Video } from '../../src/core/index.ts';

const video = (sec: number | null, title = 'x'): Video =>
  sec === null ? { title, sec, reason: 'deleted' } : { title, sec };
const HOUR = 3600;

/** What must hold for every plan, whatever the numbers. */
function checkPlan(videos: Video[], from: number, to: number, speed: number, hours: number) {
  const { days, budget } = planDays(videos, from, to, speed, hours);
  const { content } = totals(videos, from, to, speed);
  expect(budget).toBe(hours * HOUR * speed);
  const watched = new Map<number, number>();
  let lastVideo = -1;
  for (const day of days) {
    if (day.content <= 0 || day.content > budget) throw new Error('a day is empty or too long');
    for (const p of day.parts) {
      const sofar = watched.get(p.i) ?? 0;
      if (p.i < lastVideo || p.start !== sofar) throw new Error('a video is out of order or has a gap');
      if (p.of > 1 && (videos[p.i]?.sec ?? 0) <= budget) throw new Error('a short video was split');
      watched.set(p.i, sofar + p.sec);
      lastVideo = p.i;
    }
  }
  videos.forEach((v, i) => {
    const wanted = i >= from - 1 && i < to ? (v.sec ?? 0) : 0;
    if ((watched.get(i) ?? 0) !== wanted) throw new Error(`video ${i} is not watched exactly once`);
  });
  expect([...watched.values()].reduce((a, b) => a + b, 0)).toBe(content);
  expect(days.length).toBeGreaterThanOrEqual(Math.ceil(content / budget));
}

test('every speed, every setting of the knob, several ranges', () => {
  const videos = [408, 871, null, 1142, 87_033, 120, 2007, 47, 13_278, 556, null, 6760, 1675, 252].map((s) => video(s));
  for (const speed of SPEEDS) {
    for (let hours = 0.25; hours <= 12; hours += 0.25) {
      for (const [from, to] of [[1, videos.length], [3, 9], [5, 5], [3, 3]] as const) {
        checkPlan(videos, from, to, speed, hours);
      }
    }
  }
});

describe('particular playlists', () => {
  test('one video', () => {
    expect(planDays([video(600)], 1, 1, 1, 1).days).toEqual([
      { content: 600, parts: [{ i: 0, start: 0, sec: 600, part: 1, of: 1 }] },
    ]);
  });

  test('a deleted video does not swallow the one after it', () => {
    const days = planDays([video(600), video(null), video(600)], 1, 3, 1, 1).days;
    expect(days[0]?.parts.map((p) => p.i)).toEqual([0, 2]);
  });

  test('nothing to play gives no days', () => {
    expect(planDays([video(null), video(null)], 1, 2, 1, 1).days).toEqual([]);
    expect(totals([video(null)], 1, 1, 2)).toEqual({ content: 0, watch: 0, saved: 0, playable: 0, missing: 1 });
  });

  test('a video of exactly one day’s time is not split', () => {
    expect(planDays([video(HOUR), video(HOUR)], 1, 2, 1, 1).days).toHaveLength(2);
    expect(planDays([video(HOUR), video(HOUR)], 1, 2, 2, 1).days).toHaveLength(1);
  });

  test('a day-long video runs over several days, and the next one joins the last of them', () => {
    const { days } = planDays([video(60), video(2.5 * HOUR), video(60)], 1, 3, 1, 1);
    expect(days.map((d) => d.parts.map((p) => [p.i, p.part, p.of]))).toEqual([
      [[0, 1, 1]],
      [[1, 1, 3]],
      [[1, 2, 3]],
      [[1, 3, 3], [2, 1, 1]],
    ]);
  });

  test('5,000 day-long videos at 15 minutes a day', () => {
    const videos = Array.from({ length: 5000 }, () => video(86_400));
    const started = performance.now();
    expect(planDays(videos, 1, 5000, 1, 0.25).days).toHaveLength(480_000);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

test('readRange', () => {
  const ok = (from: number, to: number) => ({ ok: true, range: { from, to } });
  expect(readRange('', '', 9)).toEqual(ok(1, 9));
  expect(readRange('3', '', 9)).toEqual(ok(3, 9));
  expect(readRange('', ' 4 ', 9)).toEqual(ok(1, 4));
  expect(readRange('٣', '۵', 9)).toEqual(ok(3, 5));
  expect(readRange('1', '1', 1)).toEqual(ok(1, 1));
  expect(readRange('5', '2', 9)).toMatchObject({ ok: false, fields: ['from', 'to'] });
  expect(readRange('', '10', 9)).toMatchObject({ ok: false, fields: ['to'] });
  for (const bad of ['0', '1.5', '-1', 'x', '1e3']) {
    expect(readRange(bad, '', 9)).toMatchObject({ ok: false, fields: ['from'] });
  }
});

test('planText', () => {
  const videos = [video(1800, 'Keel'), video(2 * HOUR, 'Ribs')];
  const text = planText({
    title: 'Boat',
    videos,
    plan: planDays(videos, 1, 2, 1, 1),
    speed: 1,
    hours: 1,
    start: '2027-01-04',
    weekdays: [false, true, false, true, false, false, false],
  });
  expect(text).toBe(
    [
      'Boat (sample): 2:30:00 at 1x, 1 h a day',
      'Monday 4 January 2027, 30 m\n  1. Keel',
      'Wednesday 6 January 2027, 1 h\n  2. Ribs (part 1 of 2, from 0:00)',
      'Monday 11 January 2027, 1 h\n  2. Ribs (part 2 of 2, from 1:00:00)',
    ].join('\n\n'),
  );
});
