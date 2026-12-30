import { clock, loadMessage } from '../core/index.ts';
import type { LoadFailure } from '../core/index.ts';
import { make, need } from './dom.ts';
import type { Mode } from './machine.ts';
import type { Session } from './session.ts';
import { videoAt } from './tape.ts';

export interface Notice {
  title: string;
  text: string;
  /** Whether asking again can help. */
  retry: boolean;
}

const TITLES: Record<LoadFailure, string> = {
  'no-key': 'Links do not work yet',
  'bad-key': 'YouTube turned this site away',
  quota: 'No more playlists today',
  'rate-limited': 'Please wait a minute',
  private: 'This tape cannot be opened',
  'not-found': 'Playlist not found',
  empty: 'Nothing on this tape',
  upstream: 'No answer from YouTube',
  'bad-request': 'Playlist not found',
  offline: 'The site cannot be reached',
  'bad-answer': 'Something went wrong',
  cancelled: 'Stopped',
};
const WORTH_RETRYING: readonly LoadFailure[] = [
  'rate-limited',
  'upstream',
  'offline',
  'bad-answer',
  'cancelled',
];

export const noticeFor = (code: LoadFailure): Notice => ({
  title: TITLES[code],
  text: code === 'cancelled' ? 'You stopped the loading. Nothing was put in the deck.' : loadMessage(code),
  retry: WORTH_RETRYING.includes(code),
});

/** The dark parts of the deck that carry words: the line under the cassette, and the empty well. */
export class Display {
  private readonly title = need('nowTitle');
  private readonly info = need('nowInfo');
  private readonly run = need('run', HTMLButtonElement);
  private readonly runText = need('runText');
  private readonly rings = need('ringNote');
  private readonly well = need('well');
  private readonly screen = need('screen');
  private notice: Notice | null = null;
  private shown = '';
  private timer = 0;

  constructor(private readonly session: Session) {}

  /** Keeps a message for when the deck is empty. The old cassette may still be on its way out. */
  prepare(notice: Notice | null): void {
    this.notice = notice;
  }

  showMode(mode: Mode): void {
    const moving = mode === 'run' || mode === 'seek';
    const label = mode === 'wait' ? 'Cancel' : moving ? 'Stop' : 'Run';
    this.runText.textContent = label;
    this.run.classList.toggle('on', moving || mode === 'wait');
    this.run.disabled = mode === 'empty';

    clearInterval(this.timer);
    const speaks = mode === 'empty' && this.notice !== null;
    this.screen.hidden = !speaks;
    this.well.classList.toggle('speaks', speaks);
    if (mode === 'wait') this.showWaiting();
    if (mode === 'empty') this.showEmpty();
  }

  private showWaiting(): void {
    this.shown = '';
    this.title.textContent = 'Reading the playlist from YouTube';
    const began = performance.now();
    const count = (): void => {
      const seconds = Math.floor((performance.now() - began) / 1000);
      this.info.textContent =
        seconds < 3 ? 'One moment' : `${seconds} s so far. A very long playlist can take half a minute.`;
    };
    count();
    this.timer = window.setInterval(count, 1000);
  }

  private showEmpty(): void {
    this.shown = '';
    this.title.textContent = 'No tape in the deck';
    this.info.textContent = 'Paste a link, or pick a sample';
    if (!this.notice) return;
    need('screenTitle').textContent = this.notice.title;
    need('screenText').textContent = this.notice.text;
    need('retry').hidden = !this.notice.retry;
  }

  showPlace(place: number): void {
    const { tape, settings, startPlace } = this.session;
    if (!tape) return;
    const i = videoAt(tape, place);
    const key = `${i}|${settings.speed}|${settings.from}|${settings.to}`;
    if (key === this.shown) return;
    this.shown = key;
    const video = tape.videos[i];
    const length = clock((video?.sec ?? 0) / settings.speed);
    const counted = i >= settings.from - 1 && i < settings.to;
    const begins = ((tape.starts[i] ?? 0) - startPlace) / settings.speed;
    this.title.textContent = `${i + 1}. ${video?.title ?? ''}`;
    this.info.textContent = counted
      ? `${length} long, starts ${clock(begins)} in`
      : `${length} long, outside your range`;
  }

  /** Same video number, new tape: the words must be written again. */
  forget(): void {
    this.shown = '';
  }

  showRingSize(size: number): void {
    this.rings.hidden = size === 1;
    this.rings.textContent = `One ring is ${size} videos`;
  }

  /** YouTube's logo stands beside YouTube's data, never beside a sample. */
  showOrigin(url: string | null): void {
    const logo = need('youtube', HTMLAnchorElement);
    logo.hidden = url === null;
    if (url) logo.href = url;
  }
}

/** The handwritten label. Long titles are written smaller, then cut with dots. */
export function writeLabel(name: string, isSample: boolean): void {
  const written = need('written');
  written.textContent = name;
  written.title = name;
  need('printed').textContent = isSample ? 'Sample tape' : 'From YouTube';
  written.style.fontSize = '';
  const width = (): number => parseFloat(getComputedStyle(written).width);
  written.style.flexShrink = '0';
  const wanted = width();
  written.style.flexShrink = '';
  const share = width() / wanted;
  if (share < 0.999) {
    const full = parseFloat(getComputedStyle(written).fontSize);
    written.style.fontSize = `${(full * Math.max(0.6, share * 0.98)).toFixed(1)}px`;
  }
}

export function link(text: string, href: string): HTMLAnchorElement {
  const anchor = make('a', { text });
  anchor.href = href;
  return anchor;
}
