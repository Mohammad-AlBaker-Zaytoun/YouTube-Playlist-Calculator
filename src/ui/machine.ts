import type { Range } from '../core/index.ts';
import type { Band } from './bands.ts';
import { bandSize, makeBands } from './bands.ts';
import type { Counter } from './counter.ts';
import { isCalm, need } from './dom.ts';
import { clamp, easeInOut, easeOut } from './maths.ts';
import { areaPerSecond, HUB, placeAtPoint, radiusFor, SHELL_WIDTH } from './reel-geometry.ts';
import { drawReels, drawSpindles } from './reels.ts';
import type { Turns } from './reels.ts';
import type { Session } from './session.ts';
import { videoAt } from './tape.ts';
import type { Tape } from './tape.ts';

/** What the machine is doing. Only one of these at a time. */
export type Mode =
  | 'empty' //   no cassette
  | 'eject' //   the old cassette is leaving
  | 'wait' //    empty, waiting for YouTube
  | 'insert' //  the new cassette is coming in
  | 'measure' // the whole tape is wound past the head and counted
  | 'seek' //    winding to a place
  | 'run'
  | 'drag'
  | 'stop';

export interface Delivery {
  tape: Tape;
  range?: Range | undefined;
}

/** Seconds the whole tape takes to run past at normal speed. */
const LAP = 100;
const OUT = -108;

export class Machine {
  mode: Mode = 'empty';
  /** The place under the head, in seconds of video. */
  place = 0;
  /** Videos per ring, 1 while single rings can be seen. */
  ringSize = 1;

  private readonly cassette = need('cassette');
  private readonly head = need('headBlock');
  private readonly reels = need('reels', HTMLCanvasElement);
  private readonly spindles = need('spindles', HTMLCanvasElement);
  private readonly turns: Turns = [0, 0];
  private bands: Band[] = [];
  /** Every new sequence takes a new number. An older one sees that and stops. */
  private job = 0;
  /** A cassette that is ready but not in the deck yet. */
  private ready: Delivery | null = null;
  private lastFrame = 0;
  private lastPlace = 0;
  private drawn = '';
  private visible = true;

  constructor(
    private readonly session: Session,
    private readonly counter: Counter,
    private readonly events: {
      mode(mode: Mode): void;
      place(place: number): void;
    },
  ) {
    session.onChange((cause) => {
      if (cause === 'tape' || cause === 'range') this.layRings();
      this.drawn = '';
    });
    this.cassette.addEventListener('pointerdown', (event) => { this.pickRing(event); });
    this.cassette.addEventListener('pointermove', (event) => { this.nameRing(event); });
    new IntersectionObserver((entries) => {
      this.visible = entries.at(-1)?.isIntersecting ?? true;
    }).observe(need('well'));
    requestAnimationFrame((now) => {
      this.lastFrame = now;
      this.frame(now);
    });
  }

  get isRunning(): boolean {
    return this.mode === 'run' || this.mode === 'seek';
  }

  get isBusy(): boolean {
    return ['eject', 'wait', 'insert', 'measure'].includes(this.mode);
  }

  resized(): void {
    this.layRings();
    this.drawn = '';
  }

  /* ---------- cassettes in and out ---------- */

  /**
   * Takes the old cassette out and puts a new one in. The new one may still be on its way
   * from the server. When it turns out not to exist (null), the deck stays empty.
   */
  async load(delivery: Delivery | Promise<Delivery | null>): Promise<void> {
    const id = ++this.job;
    this.ready = delivery instanceof Promise ? null : delivery;
    this.setMode('eject');
    this.head.classList.remove('up');
    if (!this.cassette.classList.contains('out')) {
      if (!(await this.tween(380, (t) => { this.slide(OUT * t * t); }, id))) return;
      this.cassette.classList.add('out');
    }
    if (delivery instanceof Promise) {
      this.empty('wait');
      const arrived = await delivery;
      if (id !== this.job) return;
      if (!arrived) {
        this.setMode('empty');
        return;
      }
      this.ready = arrived;
    }
    this.takeReady();
    if (isCalm()) {
      this.setMode('insert');
      this.finishLoading(false);
      return;
    }
    await this.insertAndMeasure(id);
  }

  /** Stops waiting for a playlist and leaves the deck empty. */
  cancelWaiting(): void {
    this.job++;
    this.cassette.classList.add('out');
    this.empty('empty');
  }

  private empty(mode: 'wait' | 'empty'): void {
    this.ready = null;
    this.place = 0;
    this.session.eject();
    this.counter.rollTo(0);
    this.setMode(mode);
  }

  private takeReady(): void {
    if (!this.ready) return;
    const { tape, range } = this.ready;
    this.ready = null;
    this.counter.fitTo(tape.length);
    this.counter.set(0);
    this.place = 0;
    this.session.insert(tape, range);
  }

  private async insertAndMeasure(id: number): Promise<void> {
    const { session, counter } = this;
    this.setMode('insert');
    if (!(await this.tween(160, () => undefined, id))) return;
    this.cassette.classList.remove('out');
    // In, onto the spindles, with a small dead stop.
    const land = (t: number): void => { this.slide(t < 0.82 ? OUT * (1 - easeOut(t / 0.82)) : -0.9 * Math.sin(((t - 0.82) / 0.18) * Math.PI)); };
    if (!(await this.tween(620, land, id))) return;
    this.slide(0);
    this.head.classList.add('up');
    this.setMode('measure');
    if (!(await this.tween(180, () => undefined, id))) return;
    const count = (t: number): void => {
      this.place = session.endPlace * easeInOut(t);
      const passed = Math.max(0, this.place - session.startPlace) / session.settings.speed;
      counter.set(t === 1 ? Math.round(session.sum.watch) : passed);
    };
    if (!(await this.tween(2300, count, id))) return;
    if (!(await this.tween(450, () => undefined, id))) return;
    if (!(await this.wind(session.startPlace, 1000, id))) return;
    this.setMode('run');
  }

  /**
   * The visitor changed something while a cassette was still going in: skip the show and
   * give the true result now. A playlist that has not arrived yet cannot be skipped to.
   */
  finishLoading(run = !isCalm()): void {
    const arrived = this.ready !== null || this.mode === 'insert' || this.mode === 'measure';
    if (!arrived) return;
    this.job++;
    this.takeReady();
    this.cassette.classList.remove('out');
    this.slide(0);
    this.head.classList.add('up');
    this.place = this.session.startPlace;
    this.counter.set(Math.round(this.session.sum.watch));
    this.setMode(run ? 'run' : 'stop');
  }

  /* ---------- playing and winding ---------- */

  toggle(): void {
    if (this.mode === 'insert' || this.mode === 'measure' || this.ready) {
      this.finishLoading(false);
    } else if (this.mode === 'eject') {
      return;
    } else if (this.isRunning) {
      this.stop();
    } else if (this.session.sum.content > 0) {
      const { startPlace, endPlace } = this.session;
      if (this.place >= endPlace - 0.01 || this.place < startPlace) this.place = startPlace;
      this.setMode('run');
    }
  }

  stop(): void {
    this.job++;
    this.setMode('stop');
  }

  /** Follows a finger on the tape. */
  drag(place: number): void {
    this.finishLoading(false);
    if (this.mode === 'eject') return; // the old tape is leaving, and a new one is being fetched
    if (this.mode !== 'drag') {
      this.job++;
      this.setMode('drag');
    }
    this.place = place;
  }

  release(): void {
    if (this.mode === 'drag') this.setMode('stop');
  }

  jumpTo(place: number): void {
    this.finishLoading(false);
    if (this.mode === 'eject') return;
    this.stop();
    this.place = place;
  }

  keepInRange(): void {
    this.place = clamp(this.place, this.session.startPlace, this.session.endPlace);
  }

  private async windTo(place: number, then: 'run' | 'stop'): Promise<void> {
    const id = ++this.job;
    this.setMode('seek');
    if (await this.wind(place, isCalm() ? 0 : 900, id)) this.setMode(then);
  }

  private wind(to: number, ms: number, id: number): Promise<boolean> {
    const from = Math.min(this.place, this.session.tape?.length ?? 0);
    return this.tween(ms, (t) => (this.place = from + (to - from) * easeInOut(t)), id);
  }

  /* ---------- rings ---------- */

  private layRings(): void {
    const { tape, settings } = this.session;
    if (!tape) {
      this.bands = [];
      this.ringSize = 1;
      return;
    }
    const full = radiusFor(tape.length, areaPerSecond(tape.length));
    const room = ((full - HUB) * this.reels.clientWidth) / SHELL_WIDTH;
    this.ringSize = bandSize(tape.videos.length, room, 1.5, 3);
    this.bands = makeBands(tape.starts, this.ringSize, settings.from, settings.to);
  }

  private ringUnder(event: PointerEvent): Band | null {
    const { tape } = this.session;
    if (!tape || this.isBusy) return null;
    const box = this.reels.getBoundingClientRect();
    const unit = SHELL_WIDTH / box.width;
    const point = { x: (event.clientX - box.left) * unit, y: (event.clientY - box.top) * unit };
    const place = placeAtPoint(point, this.place, tape.length);
    if (place === null) return null;
    return this.bands.find((band) => place >= band.start && place < band.end) ?? null;
  }

  private pickRing(event: PointerEvent): void {
    const ring = event.button === 0 ? this.ringUnder(event) : null;
    // A hair past the start, so rounding cannot land on the video before.
    if (ring) void this.windTo(ring.start + 0.001, 'stop');
  }

  private nameRing(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;
    const ring = this.ringUnder(event);
    const { tape } = this.session;
    this.cassette.style.cursor = ring ? 'pointer' : '';
    if (!ring || !tape) this.cassette.title = '';
    else if (ring.first === ring.last || this.ringSize === 1) {
      const index = videoAt(tape, ring.start);
      this.cassette.title = `${index + 1}. ${tape.videos[index]?.title ?? ''}`;
    } else this.cassette.title = `Videos ${ring.first + 1} to ${ring.last + 1}`;
  }

  /* ---------- drawing ---------- */

  private setMode(mode: Mode): void {
    this.mode = mode;
    this.drawn = '';
    this.events.mode(mode);
  }

  private slide(percent: number): void {
    this.cassette.style.transform = percent === 0 ? '' : `translateY(${percent}%)`;
  }

  private tween(ms: number, step: (t: number) => void, id: number): Promise<boolean> {
    const length = isCalm() ? 0 : ms;
    return new Promise((done) => {
      const began = performance.now();
      const next = (now: number): void => {
        if (id !== this.job) {
          done(false);
          return;
        }
        const t = length === 0 ? 1 : clamp((now - began) / length, 0, 1);
        step(t);
        if (t < 1) requestAnimationFrame(next);
        else done(true);
      };
      next(began);
    });
  }

  private frame(now: number): void {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.play(dt);
    this.counter.tick(now);
    this.turn(dt);
    this.lastPlace = this.place;
    const picture = `${this.place.toFixed(2)}|${this.turns[0].toFixed(3)}|${this.mode}`;
    if (picture !== this.drawn && this.visible) {
      this.drawn = picture;
      this.draw();
    }
    requestAnimationFrame((next) => { this.frame(next); });
  }

  private play(dt: number): void {
    const { tape, sum, settings, startPlace, endPlace } = this.session;
    if (this.mode !== 'run' || !tape || sum.content <= 0) return;
    this.place += (tape.length / LAP) * settings.speed * dt;
    if (this.place >= endPlace || this.place < startPlace) void this.windTo(startPlace, 'run');
  }

  /** Reels turn by tape speed over radius, so the thin one always turns faster. */
  private turn(dt: number): void {
    if (isCalm() || dt <= 0) return;
    const { tape, settings } = this.session;
    if (this.mode === 'wait') {
      this.turns[0] -= 2.6 * dt;
      this.turns[1] -= 2.6 * dt;
      return;
    }
    if (!tape) return;
    const pulled = (this.place - this.lastPlace) / tape.length / Math.max(dt, 0.008);
    let speed = 0;
    if (this.mode === 'run') speed = 190 * settings.speed;
    if (this.mode === 'measure' || this.mode === 'seek') speed = clamp(pulled * 3600, -2600, 2600);
    if (this.mode === 'drag') speed = clamp(pulled * 900, -1400, 1400);
    const area = areaPerSecond(tape.length);
    this.turns[0] -= (speed / radiusFor(tape.length - this.place, area)) * dt;
    this.turns[1] -= (speed / radiusFor(this.place, area)) * dt;
  }

  private draw(): void {
    const { tape } = this.session;
    const seated = !['empty', 'wait', 'insert', 'eject'].includes(this.mode);
    if (tape) {
      const { bands, place, turns } = this;
      drawReels(this.reels, { bands, length: tape.length, place, turns, seated });
      this.events.place(place);
    }
    if (!seated) drawSpindles(this.spindles, this.turns);
  }
}
