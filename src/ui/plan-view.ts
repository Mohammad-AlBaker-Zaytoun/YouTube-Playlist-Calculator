import { clock, longDate, shortDate, words } from '../core/index.ts';
import type { DayPlan } from '../core/index.ts';
import { bandSize } from './bands.ts';
import { isCalm, make, makeSvg, need } from './dom.ts';
import { plural } from './format.ts';
import { TAPE, WHITE } from './palette.ts';
import type { Session } from './session.ts';

/** Days shown at first, and how many more each press brings. A long plan has thousands. */
const LIMIT = 28;
const MORE = 100;
const HUB = 11;
const RIM = 40;

/** One small reel per day, and the card with the videos of the chosen day. */
export class PlanView {
  private day = 0;
  private limit = LIMIT;
  private shown = 0;
  private readonly box = need('dayReels');
  private readonly card = need('card');
  private readonly more = need('allDays', HTMLButtonElement);
  private readonly line = need('planLine');

  constructor(
    private readonly session: Session,
    private readonly picked: () => void,
  ) {
    this.box.addEventListener('click', (event) => {
      const button = event.target instanceof Element ? event.target.closest<HTMLElement>('.day') : null;
      if (button) this.pick(Number(button.dataset.i));
    });
    this.more.addEventListener('click', () => {
      const { length } = this.session.plan.days;
      this.limit = this.limit >= length ? LIMIT : this.limit + MORE;
      this.draw();
    });
  }

  /** The videos of the chosen day, for the marks under the strip. */
  get chosen(): ReadonlySet<number> {
    return new Set(this.session.plan.days[this.day]?.parts.map((part) => part.i));
  }

  /** Back to the first day, for a new tape or a new range. */
  reset(isNewTape: boolean): void {
    this.day = 0;
    if (isNewTape) {
      this.limit = LIMIT;
      this.shown = 0;
    }
  }

  say(text: string): void {
    this.line.textContent = text;
  }

  draw(): void {
    const { plan, dates, settings } = this.session;
    const count = plan.days.length;
    this.day = Math.min(this.day, Math.max(0, count - 1));
    const visible = Math.min(count, this.limit);
    const last = dates[count - 1];

    if (last) {
      const grouped = plan.days
        .slice(0, visible)
        .some((day) => this.ringSize(day) > 1);
      this.say(
        `${words(settings.hours * 3600)} a day at ${settings.speed}x: ${plural(count, 'reel')}, ` +
          `the last on ${shortDate(last)}. Videos stay whole. Only a video longer than a day’s time is split.` +
          (grouped ? ' On the fullest reels one ring stands for several videos.' : ''),
      );
    } else {
      this.say('Choose a range with at least one playable video.');
    }

    const before = this.shown;
    this.box.replaceChildren(
      ...plan.days.slice(0, visible).map((day, i) => this.drawDay(day, i, i - before)),
    );
    this.shown = visible;
    this.more.hidden = count <= LIMIT;
    const hidden = count - visible;
    if (hidden === 0) this.more.textContent = `Show the first ${LIMIT} days`;
    else if (hidden <= MORE) this.more.textContent = `Show all ${count} days`;
    else this.more.textContent = `Show ${MORE} more of ${count} days`;
    this.drawCard();
  }

  private drawDay(day: DayPlan, index: number, newness: number): HTMLElement {
    const button = make('button', { className: 'day' });
    button.type = 'button';
    button.dataset.i = String(index);
    button.setAttribute('aria-pressed', String(index === this.day));
    if (newness >= 0) {
      button.classList.add('new');
      button.style.setProperty('--wait', `${Math.min(12, newness) * 28}ms`);
    }
    const date = this.session.dates[index];
    button.append(
      this.drawReel(day),
      make('b', { text: date ? shortDate(date) : '' }),
      words(day.content / this.session.settings.speed),
    );
    return button;
  }

  private radius(content: number): number {
    return Math.sqrt(HUB ** 2 + ((RIM ** 2 - HUB ** 2) * content) / this.session.plan.budget);
  }

  private ringSize(day: DayPlan): number {
    return bandSize(day.parts.length, this.radius(day.content) - HUB, 1.4, 2.5);
  }

  private drawReel(day: DayPlan): SVGElement {
    const svg = makeSvg('svg', { viewBox: '-42 -42 84 84', 'aria-hidden': 'true' });
    svg.append(makeSvg('circle', { r: RIM, fill: '#b3bcbe', stroke: '#7f8b8e', 'stroke-width': 1.5 }));
    const size = this.ringSize(day);
    const rings: SVGElement[] = [];
    let content = 0;
    day.parts.forEach((part, i) => {
      content += part.sec;
      if ((i + 1) % size !== 0 && i !== day.parts.length - 1) return;
      const shade = size === 1 ? part.i % 2 : Math.floor(i / size) % 2;
      rings.unshift(
        makeSvg('circle', {
          r: this.radius(content).toFixed(2),
          fill: TAPE[shade === 0 ? 0 : 1],
          stroke: '#e8b9b6',
          'stroke-width': 0.7,
        }),
      );
    });
    svg.append(
      ...rings,
      makeSvg('circle', { r: HUB, fill: WHITE }),
      makeSvg('circle', { r: 5, fill: '#20282a' }),
      makeSvg('path', { d: 'M0 -10V-6M8.7 5L5.2 3M-8.7 5L-5.2 3', stroke: '#7d898c', 'stroke-width': 2 }),
    );
    return svg;
  }

  private pick(index: number): void {
    this.day = index;
    this.box.querySelectorAll<HTMLElement>('.day').forEach((button) => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.i) === index));
      button.classList.remove('new');
    });
    this.drawCard();
    this.picked();
    if (innerWidth <= 900) {
      this.card.scrollIntoView({ block: 'nearest', behavior: isCalm() ? 'auto' : 'smooth' });
    }
  }

  private drawCard(): void {
    const { plan, dates, settings, tape } = this.session;
    const day = plan.days[this.day];
    const date = dates[this.day];
    this.card.hidden = !day;
    if (!day || !date || !tape) {
      this.card.replaceChildren();
      return;
    }
    const list = make('ol');
    for (const part of day.parts) {
      const row = make('li');
      const title = make('span', { text: tape.videos[part.i]?.title ?? '' });
      title.dir = 'auto';
      if (part.of > 1) {
        title.append(
          make('small', { text: `Part ${part.part} of ${part.of}, from ${clock(part.start)} in the video` }),
        );
      }
      row.append(
        make('span', { text: String(part.i + 1) }),
        title,
        make('span', { text: clock(part.sec / settings.speed) }),
      );
      list.append(row);
    }
    if (day.parts.length > 7) {
      // A long list scrolls, so the keyboard must be able to reach it.
      list.tabIndex = 0;
      list.setAttribute('aria-label', 'Videos for this day');
    }
    const atSpeed = settings.speed === 1 ? '' : `, times at ${settings.speed}x`;
    this.card.replaceChildren(
      make('h3', { text: longDate(date) }),
      make('p', {
        text: `Day ${this.day + 1} of ${plan.days.length}, ${words(day.content / settings.speed)} of watching${atSpeed}`,
      }),
      list,
    );
  }
}
