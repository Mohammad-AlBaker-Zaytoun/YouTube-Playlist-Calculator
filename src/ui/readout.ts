import { clock, longDate, MAX_HOURS, MIN_HOURS, shortDate, today, words } from '../core/index.ts';
import { need } from './dom.ts';
import { plural } from './format.ts';
import { missingText } from './missing.ts';
import type { Cause, Session } from './session.ts';

function summary({ tape, sum, settings, isWhole }: Session): string {
  if (!tape) return 'No tape in the deck.';
  if (sum.playable === 0) return 'No video in this range can be played. Widen the range.';
  const { from, to } = settings;
  const numbers = from === to ? `number ${from}` : `numbers ${from} to ${to}`;
  const range = isWhole ? '' : `, ${numbers}`;
  const pace =
    settings.speed === 1
      ? ', at normal speed.'
      : ` at ${settings.speed}x. Normal speed takes ${words(sum.content)}, so you save ${words(sum.saved)}.`;
  const missing = missingText(tape.videos.slice(from - 1, to));
  const cut = tape.truncated ? 'The playlist is longer; only this many could be read.' : '';
  return [plural(sum.playable, 'video') + range + pace, missing, cut].filter(Boolean).join(' ');
}

/** The words beside the counter and the knob. */
export class Readout {
  constructor(private readonly session: Session) {}

  /** What a screen reader hears when the knob turns: the hours and their result. */
  get spokenHours(): string {
    const { settings, dates } = this.session;
    const last = dates.at(-1);
    return `${words(settings.hours * 3600)} a day${last ? `, you finish on ${longDate(last)}` : ''}`;
  }

  draw(cause: Cause): void {
    const { session } = this;
    const { settings, dates, sum, tape } = session;
    const text = summary(session);
    need('under').textContent = text;
    // The knob speaks for itself, and the calendar has its own line in the plan.
    if (tape && (cause === 'speed' || cause === 'range' || cause === 'tape')) {
      need('counterText').textContent = `${clock(sum.watch)} in total. ${text}`;
    }

    const last = dates.at(-1);
    const nothing = tape ? 'No videos' : 'No tape yet';
    need('finLead').textContent = last ? 'You finish on' : 'Finish date';
    need('finDate').textContent = last ? longDate(last) : nothing;
    const from = settings.start === today() ? 'today' : shortDate(settings.start);
    need('finInfo').textContent = last ? `${plural(dates.length, 'watching day')}, starting ${from}` : '';

    need('hoursOut').textContent = words(settings.hours * 3600);
    need('less', HTMLButtonElement).disabled = settings.hours <= MIN_HOURS;
    need('more', HTMLButtonElement).disabled = settings.hours >= MAX_HOURS;
  }
}
