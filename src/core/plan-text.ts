import { longDate, watchingDate, type IsoDate, type Weekdays } from './dates.ts';
import type { Plan } from './plan.ts';
import { clock, words } from './time.ts';
import type { Video } from './types.ts';

export interface PlanTextInput {
  title: string;
  /** Address of the playlist. Leave out for a sample, which is then labelled as one. */
  url?: string;
  videos: readonly Video[];
  plan: Plan;
  speed: number;
  hours: number;
  start: IsoDate;
  weekdays: Weekdays;
}

/** Beyond this the text is too big to paste anywhere useful. */
const MAX_DAYS = 2000;

/** The whole plan as plain text, ready to paste into notes or a message. */
export function planText(input: PlanTextInput): string {
  const { plan, videos, speed, hours, start, weekdays } = input;
  const plain = (text: string) => text.replaceAll('\u00a0', ' ');
  const total = plan.days.reduce((sum, day) => sum + day.content, 0) / speed;

  const head = `${input.title}${input.url ? '' : ' (sample)'}: ${clock(total)} at ${speed}x, ${words(hours * 3600)} a day`;
  const blocks = [input.url ? `${head}\n${input.url}` : head];

  plan.days.slice(0, MAX_DAYS).forEach((day, index) => {
    const date = watchingDate(index, start, weekdays);
    const heading = `${date ? longDate(date) : `Day ${index + 1}`}, ${words(day.content / speed)}`;
    const lines = day.parts.map((p) => {
      const piece = p.of > 1 ? ` (part ${p.part} of ${p.of}, from ${clock(p.start)})` : '';
      return `  ${p.i + 1}. ${videos[p.i]?.title ?? ''}${piece}`;
    });
    blocks.push([heading, ...lines].join('\n'));
  });
  if (plan.days.length > MAX_DAYS) blocks.push(`And ${plan.days.length - MAX_DAYS} more days.`);
  return plain(blocks.join('\n\n'));
}
