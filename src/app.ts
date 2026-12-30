import {
  decodeShare,
  encodeShare,
  loadPlaylist,
  parsePlaylistLink,
  planText,
  readRange,
  SPEEDS,
  today,
} from './core/index.ts';
import type { Range, ShareState, Source } from './core/index.ts';
import { isSampleKey } from './samples.ts';
import type { SampleKey } from './samples.ts';
import { Calendar } from './ui/calendar.ts';
import { copyText } from './ui/clipboard.ts';
import { Counter } from './ui/counter.ts';
import { Dial } from './ui/dial.ts';
import { Display, link, noticeFor, writeLabel } from './ui/display.ts';
import type { Notice } from './ui/display.ts';
import { isCalm, need } from './ui/dom.ts';
import { Machine } from './ui/machine.ts';
import type { Delivery, Mode } from './ui/machine.ts';
import { PlanView } from './ui/plan-view.ts';
import { RangeBoxes } from './ui/range-boxes.ts';
import { Readout } from './ui/readout.ts';
import { Session } from './ui/session.ts';
import type { Cause } from './ui/session.ts';
import { Strip } from './ui/strip.ts';
import { playlistTape, sampleTape } from './ui/tape.ts';
import type { Tape } from './ui/tape.ts';
import { VideoTable } from './ui/video-table.ts';

const FIRST_SAMPLE: SampleKey = 'boat';
const ALL_GONE: Notice = {
  title: 'Nothing left to play',
  text: 'Every video in this playlist is deleted, private or not available, so there is no length to count.',
  retry: false,
};

type Ends = Pick<ShareState, 'from' | 'to'>;

/** Reads the ends from a shared link. A range that does not fit this tape is dropped. */
function rangeFor(tape: Tape, ends: Partial<Ends>): Range | undefined {
  const answer = readRange(String(ends.from ?? ''), String(ends.to ?? ''), tape.videos.length);
  return answer.ok ? answer.range : undefined;
}

/** Connects the controls, the session and the machine. */
export class App {
  private readonly session = new Session({
    from: 1,
    to: 1,
    speed: 1,
    hours: 1,
    start: today(),
    weekdays: Array<boolean>(7).fill(true),
  });
  private readonly counter = new Counter(need('counter'));
  private readonly display = new Display(this.session);
  private readonly readout = new Readout(this.session);
  private readonly table = new VideoTable(this.session);
  private readonly dial = new Dial((hours) => { this.setHours(hours); });
  private readonly plan = new PlanView(this.session, () => { this.strip.draw(this.plan.chosen); });
  private readonly boxes = new RangeBoxes(this.session, (range) => { this.setRange(range); });
  private readonly calendar = new Calendar(this.session, (why) => { this.plan.say(why); });
  private readonly machine = new Machine(this.session, this.counter, {
    mode: (mode) => { this.showMode(mode); },
    place: (place) => {
      this.display.showPlace(place);
      this.strip.showPlace(place);
    },
  });
  private readonly strip = new Strip(this.session, {
    range: (range) => { this.setRange(range); },
    drag: (place) => {
      this.machine.drag(place);
      this.showTotalNow();
    },
    release: () => { this.machine.release(); },
    jump: (place) => {
      this.machine.jumpTo(place);
      this.showTotalNow();
    },
  });
  /** What the visitor asked for last, even when it could not be loaded. */
  private source: Source = { kind: 'sample', key: FIRST_SAMPLE };
  private request: AbortController | null = null;

  constructor() {
    this.session.onChange((cause) => { this.redraw(cause); });
    this.connectLinkForm();
    this.connectPanel();
    this.connectPlan();
    addEventListener('hashchange', () => { this.openAddress(); });
    addEventListener('resize', () => { this.resize(); });
    // The label and the numbers on the knob are measured and drawn, so they wait for their fonts.
    void Promise.all([document.fonts.load('20px "Reenie Beanie"'), document.fonts.load('500 14px Barlow')])
      .catch(() => undefined)
      .then(() => {
        this.resize();
      });
  }

  /* ---------- loading ---------- */

  /** Opens what the page address describes, or the first sample. */
  openAddress(): void {
    const state = decodeShare(location.hash);
    Object.assign(this.session.settings, {
      speed: state.speed ?? 1,
      hours: state.hours ?? 1,
      start: state.start ?? today(),
      weekdays: state.weekdays ?? Array<boolean>(7).fill(true),
    });
    this.calendar.show();
    this.showSpeed();
    if (state.source?.kind === 'playlist') {
      need('link', HTMLInputElement).value = state.source.id;
      this.loadPlaylist(state.source.id, state);
      return;
    }
    const key = state.source?.key ?? null;
    this.loadSample(isSampleKey(key) ? key : FIRST_SAMPLE, state);
  }

  private loadSample(key: SampleKey, ends: Partial<Ends> = {}): void {
    this.request?.abort();
    this.source = { kind: 'sample', key };
    const tape = sampleTape(key);
    this.say(`Sample tape: ${tape.name}. Its videos are invented. Paste a link to load your own.`);
    this.display.prepare(null);
    void this.machine.load({ tape, range: rangeFor(tape, ends) });
  }

  private loadPlaylist(id: string, ends: Partial<Ends> = {}): void {
    this.request?.abort();
    const request = new AbortController();
    this.request = request;
    this.source = { kind: 'playlist', id };
    this.saveAddress(ends);
    this.say('Reading the playlist from YouTube.');
    this.display.prepare(null);
    void this.machine.load(this.fetchTape(id, ends, request.signal));
  }

  private async fetchTape(
    id: string,
    ends: Partial<Ends>,
    signal: AbortSignal,
  ): Promise<Delivery | null> {
    const answer = await loadPlaylist(id, { signal });
    // A newer request, or the Cancel key, has already taken over the deck.
    if (signal.aborted) return null;
    if (!answer.ok) return this.refuse(noticeFor(answer.code));
    const tape = playlistTape(answer.playlist);
    if (tape.length === 0) return this.refuse(ALL_GONE);
    this.say(
      'Playlist data from YouTube: ',
      link(tape.name, tape.url ?? ''),
      tape.channel ? `, by ${tape.channel}.` : '.',
    );
    return { tape, range: rangeFor(tape, ends) };
  }

  private refuse(notice: Notice): null {
    this.display.prepare(notice);
    this.say('Your playlist was not loaded. The deck says why.');
    return null;
  }

  private cancel(): void {
    this.request?.abort();
    this.display.prepare(noticeFor('cancelled'));
    this.say('Loading stopped.');
    this.machine.cancelWaiting();
  }

  /* ---------- controls ---------- */

  private connectLinkForm(): void {
    const box = need('link', HTMLInputElement);
    const submit = (): void => {
      const answer = parsePlaylistLink(box.value);
      box.setAttribute('aria-invalid', String(!answer.ok));
      if (!answer.ok) {
        this.say(answer.error);
        need('note').classList.add('bad');
        box.focus();
        return;
      }
      if (matchMedia('(pointer: coarse)').matches) box.blur(); // puts the phone's keyboard away
      this.loadPlaylist(answer.id);
    };
    need('link-form').addEventListener('submit', (event) => {
      event.preventDefault();
      submit();
    });
    // The pasted text is only in the box after this event.
    box.addEventListener('paste', () => setTimeout(submit));

    for (const spine of document.querySelectorAll<HTMLElement>('.spine')) {
      const key = spine.dataset.tape ?? null;
      if (isSampleKey(key)) spine.addEventListener('click', () => { this.loadSample(key); });
    }
    need('playSample').addEventListener('click', () => {
      this.loadSample(FIRST_SAMPLE);
      need('run').focus({ preventScroll: true });
    });
    need('retry').addEventListener('click', () => {
      if (this.source.kind === 'playlist') this.loadPlaylist(this.source.id);
      need('run').focus({ preventScroll: true });
    });
  }

  private connectPanel(): void {
    need('keys').addEventListener('change', (event) => {
      const speed = SPEEDS.find((s) => String(s) === (event.target as HTMLInputElement).value);
      if (speed) this.change(() => { this.session.setSpeed(speed); });
    });
    need('less').addEventListener('click', () => { this.setHours(this.session.settings.hours - 0.25); });
    need('more').addEventListener('click', () => { this.setHours(this.session.settings.hours + 0.25); });
    need('run').addEventListener('click', () => {
      if (this.machine.mode === 'wait') this.cancel();
      else this.machine.toggle();
    });
  }

  private connectPlan(): void {
    const say = (text: string): void => {
      need('copied').textContent = text;
    };
    need('copyPlan').addEventListener('click', () => {
      void copyText(this.planAsText()).then((done) => { say(done ? 'Plan copied.' : 'Your browser blocked copying.'); },
      );
    });
    need('copyLink').addEventListener('click', () => {
      // The start date goes along, so a friend sees the same finish date.
      const address = new URL(`#${encodeShare({ ...this.shareState(), start: this.session.settings.start })}`, location.href);
      void copyText(address.href).then((done) => { say(
          done
            ? 'Link copied. It opens this tape with the same settings.'
            : 'Your browser blocked copying. The address bar already holds this link.',
        ); },
      );
    });
    // Jump to the plan without losing the settings kept in the address.
    for (const anchor of document.querySelectorAll('a[href="#plan"]')) {
      anchor.addEventListener('click', (event) => {
        event.preventDefault();
        const plan = need('plan');
        plan.scrollIntoView({ behavior: isCalm() ? 'auto' : 'smooth' });
        plan.focus({ preventScroll: true });
      });
    }
  }

  /** A change by the visitor cuts any loading show short, so the answer comes at once. */
  private change(apply: () => void): void {
    this.machine.finishLoading();
    apply();
    this.counter.rollTo(this.session.sum.watch);
  }

  private setHours(hours: number): void {
    this.machine.finishLoading();
    this.session.setHours(hours);
  }

  private setRange(range: Range): void {
    const { from, to } = this.session.settings;
    if (range.from === from && range.to === to) {
      this.boxes.show(this.strip.blockSize);
      return;
    }
    this.change(() => {
      this.session.setRange(range);
      this.machine.keepInRange();
    });
  }

  /* ---------- showing ---------- */

  private redraw(cause: Cause): void {
    const { tape } = this.session;
    if (cause === 'tape') {
      this.display.forget();
      this.display.showOrigin(tape?.url ?? null);
      this.table.reset();
      if (tape) writeLabel(tape.name, tape.source.kind === 'sample');
      for (const spine of document.querySelectorAll<HTMLElement>('.spine')) {
        const isIn = tape?.source.kind === 'sample' && tape.source.key === spine.dataset.tape;
        spine.setAttribute('aria-pressed', String(isIn));
      }
      need('copied').textContent = '';
    }
    if (cause === 'tape' || cause === 'range') this.plan.reset(cause === 'tape');
    if (cause === 'calendar') this.calendar.show();
    this.readout.draw(cause);
    this.dial.show(this.session.settings.hours, this.readout.spokenHours);
    this.plan.draw();
    this.drawStrip();
    if (tape) this.saveAddress();
  }

  private drawStrip(): void {
    this.strip.draw(this.plan.chosen);
    this.boxes.show(this.strip.blockSize);
    this.display.showRingSize(this.machine.ringSize);
  }

  private showMode(mode: Mode): void {
    const deck = mode === 'wait' || mode === 'empty' ? mode : 'loaded';
    const main = need('main');
    const changed = main.dataset.deck !== deck;
    main.dataset.deck = deck;
    this.display.showMode(mode);
    // The strip has no width while it is hidden, so it is drawn when it comes back.
    if (changed && deck === 'loaded' && this.session.tape) this.drawStrip();
  }

  private showSpeed(): void {
    const { speed } = this.session.settings;
    for (const key of need('keys').querySelectorAll('input')) key.checked = key.value === String(speed);
  }

  private showTotalNow(): void {
    this.counter.set(Math.round(this.session.sum.watch));
  }

  private resize(): void {
    const { tape } = this.session;
    if (tape) writeLabel(tape.name, tape.source.kind === 'sample');
    this.machine.resized();
    this.dial.draw();
    this.drawStrip();
  }

  private say(...content: (string | Node)[]): void {
    const note = need('note');
    note.classList.remove('bad');
    note.replaceChildren(...content);
  }

  /* ---------- sharing ---------- */

  private shareState(): ShareState {
    const { speed, hours, weekdays, from, to } = this.session.settings;
    const { tape } = this.session;
    return {
      source: tape?.source ?? this.source,
      speed,
      hours,
      weekdays,
      ...(tape && from !== 1 ? { from } : {}),
      ...(tape && to !== tape.videos.length ? { to } : {}),
    };
  }

  private saveAddress(ends?: Partial<Ends>): void {
    const { start } = this.session.settings;
    const state: ShareState = { ...this.shareState(), ...(start === today() ? {} : { start }) };
    if (ends) {
      // The new tape is not here yet, so its own ends are kept, not those of the old one.
      state.source = this.source;
      delete state.from;
      delete state.to;
      if (ends.from !== undefined) state.from = ends.from;
      if (ends.to !== undefined) state.to = ends.to;
    }
    try {
      history.replaceState(null, '', `#${encodeShare(state)}`);
    } catch {
      // Some browsers limit how often this may happen. The page works without it.
    }
  }

  private planAsText(): string {
    const { tape, plan, settings } = this.session;
    if (!tape) return '';
    const { speed, hours, start, weekdays } = settings;
    return planText({
      title: tape.name,
      ...(tape.url ? { url: tape.url } : {}),
      videos: tape.videos,
      plan,
      speed,
      hours,
      start,
      weekdays,
    });
  }
}
