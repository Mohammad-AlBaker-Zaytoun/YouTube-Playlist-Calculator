import { readDate } from '../core/index.ts';
import { need } from './dom.ts';
import type { Session } from './session.ts';

/** The first day and the days of the week on which the visitor watches. */
export class Calendar {
  private readonly start = need('start', HTMLInputElement);
  private readonly days = [...need('week').querySelectorAll('button')];

  constructor(
    private readonly session: Session,
    refuse: (why: string) => void,
  ) {
    this.start.addEventListener('change', () => {
      const date = readDate(this.start.value);
      if (date) session.setCalendar({ start: date });
      else this.show();
    });
    for (const button of this.days) {
      button.addEventListener('click', () => {
        const day = Number(button.dataset.day);
        const weekdays = session.settings.weekdays.map((on, i) => (i === day ? !on : on));
        if (weekdays.includes(true)) session.setCalendar({ weekdays });
        else refuse('Keep at least one day of the week.');
      });
    }
    this.show();
  }

  show(): void {
    const { start, weekdays } = this.session.settings;
    this.start.value = start;
    for (const button of this.days) {
      button.setAttribute('aria-pressed', String(weekdays[Number(button.dataset.day)] ?? false));
    }
  }
}
