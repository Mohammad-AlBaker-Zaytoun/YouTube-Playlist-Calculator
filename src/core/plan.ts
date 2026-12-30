import type { Video } from './types.ts';

/** A video, or a piece of one, watched on one day. Times are seconds of video at normal speed. */
export interface Part {
  /** Place in the playlist, counted from 0. */
  i: number;
  start: number;
  sec: number;
  part: number;
  of: number;
}
export interface DayPlan {
  parts: Part[];
  content: number;
}
export interface Plan {
  /** Seconds of video that fit in one day at the chosen speed. */
  budget: number;
  days: DayPlan[];
}

/**
 * Splits the range over days. Videos stay whole; only a video longer than a day's time is
 * split, and it starts on a fresh day. No day goes over its time.
 */
export function planDays(videos: readonly Video[], from: number, to: number, speed: number, hours: number): Plan {
  // Counting in video seconds instead of watching time avoids dividing, so nothing is rounded.
  const budget = Math.max(1, Math.round(hours * 3600 * speed));
  const days: DayPlan[] = [];
  let day: DayPlan | null = null;

  const dayWithRoomFor = (sec: number): DayPlan => {
    if (!day || day.content + sec > budget) {
      day = { parts: [], content: 0 };
      days.push(day);
    }
    return day;
  };
  const add = (part: Part, needs: number) => {
    const target = dayWithRoomFor(needs);
    target.parts.push(part);
    target.content += part.sec;
  };

  for (let i = from - 1; i < to; i++) {
    const sec = videos[i]?.sec;
    if (!sec) continue;
    if (sec <= budget) {
      add({ i, start: 0, sec, part: 1, of: 1 }, sec);
      continue;
    }
    const of = Math.ceil(sec / budget);
    for (let k = 0; k < of; k++) {
      const start = k * budget;
      add({ i, start, sec: Math.min(budget, sec - start), part: k + 1, of }, budget);
    }
  }
  return { budget, days };
}
