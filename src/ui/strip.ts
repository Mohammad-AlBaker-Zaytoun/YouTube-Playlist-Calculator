import { words } from '../core/index.ts';
import type { Range } from '../core/index.ts';
import { bandSize, makeBands } from './bands.ts';
import { need, prepare } from './dom.ts';
import { clamp } from './maths.ts';
import { INK, INK_SOFT, tapeColour } from './palette.ts';
import type { Session } from './session.ts';
import { StripLayout } from './strip-layout.ts';
import { playableFrom, videoAt } from './tape.ts';

const TOP = 2;
const HEIGHT = 50;
const MARK_STEPS = [
  60, 300, 600, 1800, 3600, 7200, 10800, 21600, 43200, 86400, 172800, 345600, 864000, 1728000,
] as const;

export interface StripEvents {
  range(range: Range): void;
  drag(place: number): void;
  release(): void;
  jump(place: number): void;
}

/** The whole tape laid flat, with a handle at each end of the chosen range and a playhead. */
export class Strip {
  /** Videos per block, 1 while single blocks can be picked. */
  blockSize = 1;

  private readonly area = need('tapeArea');
  private readonly canvas = need('tape', HTMLCanvasElement);
  private readonly handles = { from: need('hFrom'), to: need('hTo'), head: need('hHead') };
  private readonly inputs = {
    from: need('fromSlider', HTMLInputElement),
    to: need('toSlider', HTMLInputElement),
    head: need('headSlider', HTMLInputElement),
  };
  private layout: StripLayout | null = null;
  private place = 0;

  constructor(
    private readonly session: Session,
    private readonly events: StripEvents,
  ) {
    const { settings } = session;
    this.follow(this.handles.from, (x) => {
      const edge = this.snap(x);
      events.range({ from: clamp(edge + 1, 1, settings.to), to: settings.to });
    });
    this.follow(this.handles.to, (x) => {
      events.range({ from: settings.from, to: clamp(this.snap(x), settings.from, this.count) });
    });
    this.follow(this.handles.head, (x) => { this.dragTo(x); });
    this.follow(this.area, (x) => { this.dragTo(x); });

    this.inputs.from.addEventListener('input', () => {
      events.range({ from: Math.min(Number(this.inputs.from.value), settings.to), to: settings.to });
    });
    this.inputs.to.addEventListener('input', () => {
      events.range({ from: settings.from, to: Math.max(Number(this.inputs.to.value), settings.from) });
    });
    this.inputs.head.addEventListener('input', () => { this.step(Number(this.inputs.head.value)); });
  }

  private get count(): number {
    return this.session.tape?.videos.length ?? 1;
  }

  private snap(x: number): number {
    return this.layout?.nearestEdge(x, this.blockSize) ?? 0;
  }

  private dragTo(x: number): void {
    if (this.layout) this.events.drag(this.layout.toPlace(x));
  }

  /** Moves the playhead by whole videos, past any that are gone. */
  private step(number: number): void {
    const { tape } = this.session;
    if (!tape) return;
    const now = videoAt(tape, this.place);
    const index = playableFrom(tape, number - 1, number - 1 < now ? -1 : 1) ?? now;
    this.events.jump((tape.starts[index] ?? 0) + 0.001);
    this.showPlace((tape.starts[index] ?? 0) + 0.001);
  }

  private follow(element: HTMLElement, move: (x: number) => void): void {
    let grip: { pointer: number; offset: number } | null = null;
    const localX = (event: PointerEvent): number =>
      event.clientX - this.area.getBoundingClientRect().left;
    element.addEventListener('pointerdown', (event) => {
      if (grip || event.button !== 0) return;
      event.stopPropagation();
      event.preventDefault();
      const isArea = element === this.area;
      element.querySelector<HTMLInputElement>(isArea ? '#headSlider' : 'input')?.focus({ preventScroll: true });
      grip = {
        pointer: event.pointerId,
        offset: isArea ? 0 : parseFloat(element.style.left) - localX(event),
      };
      element.setPointerCapture(event.pointerId);
      if (isArea) move(localX(event));
    });
    element.addEventListener('pointermove', (event) => {
      if (grip?.pointer === event.pointerId) move(localX(event) + grip.offset);
    });
    for (const end of ['pointerup', 'pointercancel'] as const) {
      element.addEventListener(end, (event) => {
        if (grip?.pointer !== event.pointerId) return;
        grip = null;
        this.events.release();
      });
    }
  }

  /** Draws everything except the playhead. `chosen` holds the videos of the day being read. */
  draw(chosen: ReadonlySet<number>): void {
    const { tape, settings } = this.session;
    if (!tape || this.canvas.clientWidth === 0) {
      this.layout = null;
      return;
    }
    const layout = new StripLayout(tape, this.canvas.clientWidth);
    this.layout = layout;
    this.blockSize = bandSize(tape.videos.length, layout.width, 4, 9);
    const { g, w } = prepare(this.canvas);

    for (const band of makeBands(tape.starts, this.blockSize, settings.from, settings.to)) {
      const x = layout.edge(band.first);
      const width = layout.edge(band.last + 1) - x;
      g.fillStyle = tapeColour(band.counted, band.shade);
      g.fillRect(x, TOP, width - (width > 5 ? 1.2 : 0.5), HEIGHT);
    }
    tape.videos.forEach((video, i) => {
      const x = layout.edge(i);
      const width = Math.max(1.5, layout.edge(i + 1) - x);
      if (!video.sec) this.drawMissing(g, x, width - (width > 5 ? 1.2 : 0));
      if (chosen.has(i)) {
        g.fillStyle = INK;
        g.fillRect(x, TOP + HEIGHT + 3, width - (width > 5 ? 1.2 : 0), 3);
      }
    });

    const sheen = g.createLinearGradient(0, TOP, 0, TOP + HEIGHT);
    sheen.addColorStop(0, '#ffffff40');
    sheen.addColorStop(0.25, '#ffffff08');
    sheen.addColorStop(1, '#00000030');
    g.fillStyle = sheen;
    g.fillRect(0, TOP, w, HEIGHT);
    this.drawTimes(g, layout);
    this.placeHandles(layout);
    this.showPlace(this.place);
  }

  /** A deleted or private video: a pale gap with stripes. */
  private drawMissing(g: CanvasRenderingContext2D, x: number, width: number): void {
    g.fillStyle = '#e8ecec';
    g.fillRect(x, TOP, width, HEIGHT);
    g.fillStyle = INK_SOFT;
    for (let y = 2; y < HEIGHT; y += 6) g.fillRect(x, TOP + y, width, 2);
  }

  /** Marks in watching time, so they move apart as the speed goes up. */
  private drawTimes(g: CanvasRenderingContext2D, layout: StripLayout): void {
    const { sum, settings, startPlace, endPlace } = this.session;
    if (sum.content <= 0) return;
    const room = Math.max(2, (layout.toX(endPlace) - layout.edge(settings.from - 1)) / 80);
    const step = MARK_STEPS.find((s) => s >= sum.watch / room) ?? 1728000;
    g.fillStyle = INK_SOFT;
    g.font = '500 14px Barlow';
    let previous = -99;
    for (let time = 0; time <= sum.watch; time += step) {
      const x = layout.toX(startPlace + time * settings.speed);
      if (x - previous < 54 || x > layout.width - 20) continue;
      g.textAlign = x < 12 ? 'left' : 'center';
      g.fillText(time === 0 ? '0' : words(time), x, 75);
      previous = x;
    }
  }

  private placeHandles(layout: StripLayout): void {
    const { tape, settings } = this.session;
    if (!tape) return;
    this.handles.from.style.left = `${layout.edge(settings.from - 1)}px`;
    this.handles.to.style.left = `${layout.edge(settings.to) - 1}px`;
    for (const [input, value] of [
      [this.inputs.from, settings.from],
      [this.inputs.to, settings.to],
    ] as const) {
      input.max = String(tape.videos.length);
      input.value = String(value);
      input.setAttribute('aria-valuetext', `${value}, ${tape.videos[value - 1]?.title ?? ''}`);
    }
  }

  showPlace(place: number): void {
    this.place = place;
    const { tape } = this.session;
    if (!tape || !this.layout) return;
    this.handles.head.style.left = `${this.layout.toX(place)}px`;
    const number = videoAt(tape, place) + 1;
    const input = this.inputs.head;
    const spoken = `${number}, ${tape.videos[number - 1]?.title ?? ''}`;
    if (input.getAttribute('aria-valuetext') === spoken) return;
    input.max = String(tape.videos.length);
    input.value = String(number);
    input.setAttribute('aria-valuetext', spoken);
  }
}
