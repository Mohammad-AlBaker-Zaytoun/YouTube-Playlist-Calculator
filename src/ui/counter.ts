import { drums } from '../core/index.ts';
import { isCalm, make } from './dom.ts';
import { clamp, easeInOut } from './maths.ts';

const ROLL_MS = 750;

/** The rolling counter: hours, minutes and seconds on drums. */
export class Counter {
  private hourDrums = 0;
  /** Seconds first, because each drum is pushed by the one to its right. */
  private rolls: { element: HTMLElement; cells: number }[] = [];
  private shown = 0;
  private roll: { from: number; to: number; began: number } | null = null;

  constructor(private readonly box: HTMLElement) {
    this.fitTo(0);
  }

  /** Makes room for the longest time this tape can show. */
  fitTo(seconds: number): void {
    const count = Math.max(2, String(Math.floor(seconds / 3600)).length);
    if (count === this.hourDrums) return;
    this.hourDrums = count;
    this.rolls = [];
    this.box.replaceChildren();
    this.box.style.setProperty('--n', String(count + 4));
    this.addGroup('h', Array<number>(count).fill(10));
    this.addGroup('m', [6, 10]);
    this.addGroup('s', [6, 10]);
    this.show(0);
  }

  private addGroup(unit: string, bases: number[]): void {
    const group = make('div', { className: `group ${unit}` });
    for (const base of bases) {
      const drum = make('div', { className: 'drum' });
      const roll = make('div');
      // One cell more than the base, so the last digit rolls on to a zero.
      for (let digit = 0; digit <= base; digit++) roll.append(make('span', { text: String(digit % base) }));
      drum.append(roll);
      group.append(drum);
      this.rolls.unshift({ element: roll, cells: base + 1 });
    }
    this.box.append(group, make('span', { className: 'unit', text: unit }));
  }

  /** Shows a time at once and drops any roll under way. */
  set(seconds: number): void {
    this.roll = null;
    this.show(seconds);
  }

  rollTo(seconds: number): void {
    const to = Math.round(seconds);
    if (isCalm()) this.set(to);
    else this.roll = { from: this.shown, to, began: performance.now() };
  }

  tick(now: number): void {
    if (!this.roll) return;
    const { from, to, began } = this.roll;
    const t = clamp((now - began) / ROLL_MS, 0, 1);
    this.show(t === 1 ? to : from + (to - from) * easeInOut(t));
    if (t === 1) this.roll = null;
  }

  private show(seconds: number): void {
    this.shown = seconds;
    drums(seconds, this.hourDrums).forEach((position, i) => {
      const roll = this.rolls[i];
      if (roll) roll.element.style.transform = `translateY(${(-position / roll.cells) * 100}%)`;
    });
  }
}
