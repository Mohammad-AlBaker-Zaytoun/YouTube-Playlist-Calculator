import { dateDays, planDays, snapHours, totals } from '../core/index.ts';
import type { IsoDate, Plan, Range, Speed, Totals, Weekdays } from '../core/index.ts';
import type { Tape } from './tape.ts';

export interface Settings extends Range {
  speed: Speed;
  /** Watching time per day, in hours. */
  hours: number;
  start: IsoDate;
  weekdays: Weekdays;
}

export type Cause = 'tape' | 'speed' | 'range' | 'hours' | 'calendar';

const NOTHING: Totals = { content: 0, playable: 0, missing: 0, watch: 0, saved: 0 };

/** The tape in the deck, the visitor's settings, and everything worked out from the two. */
export class Session {
  tape: Tape | null = null;
  settings: Settings;
  sum: Totals = NOTHING;
  plan: Plan = { budget: 1, days: [] };
  dates: IsoDate[] = [];
  private readonly listeners: ((cause: Cause) => void)[] = [];

  constructor(settings: Settings) {
    this.settings = settings;
  }

  onChange(listener: (cause: Cause) => void): void {
    this.listeners.push(listener);
  }

  insert(tape: Tape, range: Range = { from: 1, to: tape.videos.length }): void {
    this.tape = tape;
    Object.assign(this.settings, range);
    this.work('tape');
  }

  eject(): void {
    this.tape = null;
    Object.assign(this.settings, { from: 1, to: 1 });
    this.work('tape');
  }

  setSpeed(speed: Speed): void {
    this.settings.speed = speed;
    this.work('speed');
  }

  setHours(hours: number): boolean {
    const next = snapHours(hours);
    if (next === this.settings.hours) return false;
    this.settings.hours = next;
    this.work('hours');
    return true;
  }

  setRange(range: Range): void {
    Object.assign(this.settings, range);
    this.work('range');
  }

  setCalendar(change: Partial<Pick<Settings, 'start' | 'weekdays'>>): void {
    Object.assign(this.settings, change);
    this.work('calendar');
  }

  get isWhole(): boolean {
    return !this.tape || (this.settings.from === 1 && this.settings.to === this.tape.videos.length);
  }

  /** Where the chosen range starts and ends on the tape, in seconds of video. */
  get startPlace(): number {
    return this.tape?.starts[this.settings.from - 1] ?? 0;
  }

  get endPlace(): number {
    return this.tape?.starts[this.settings.to] ?? 0;
  }

  private work(cause: Cause): void {
    const { from, to, speed, hours, start, weekdays } = this.settings;
    if (this.tape) {
      this.sum = totals(this.tape.videos, from, to, speed);
      this.plan = planDays(this.tape.videos, from, to, speed, hours);
    } else {
      this.sum = NOTHING;
      this.plan = { budget: 1, days: [] };
    }
    this.dates = dateDays(this.plan.days.length, start, weekdays);
    for (const listener of this.listeners) listener(cause);
  }
}
