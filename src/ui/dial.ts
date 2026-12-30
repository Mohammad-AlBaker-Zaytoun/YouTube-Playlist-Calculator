import { MAX_HOURS, MIN_HOURS } from '../core/index.ts';
import { need, prepare } from './dom.ts';
import { clamp } from './maths.ts';
import { INK, TAPE } from './palette.ts';

const FIRST = -140;
const LAST = 140;
const SPAN = MAX_HOURS - MIN_HOURS;

const toAngle = (hours: number): number => FIRST + ((hours - MIN_HOURS) / SPAN) * (LAST - FIRST);
const toHours = (angle: number): number =>
  MIN_HOURS + ((angle - FIRST) / (LAST - FIRST)) * SPAN;
const radians = (degrees: number): number => ((degrees - 90) * Math.PI) / 180;

/**
 * The knob for watching time per day. Under the drawing sits a real range input, so arrow
 * keys, screen readers and phone gestures all work as on any slider.
 */
export class Dial {
  private readonly knob = need('knob');
  private readonly input = need('hours', HTMLInputElement);
  private readonly face = need('knobFace', HTMLCanvasElement);
  private readonly cap = need('knobCap');
  private hours = 1;
  private grip: { pointer: number; angle: number; at: number } | null = null;

  constructor(private readonly change: (hours: number) => void) {
    this.input.min = String(MIN_HOURS);
    this.input.max = String(MAX_HOURS);
    this.input.step = '0.25';
    this.input.addEventListener('input', () => { change(Number(this.input.value)); });
    this.input.addEventListener('keydown', (event) => {
      const jump = { PageUp: 1, PageDown: -1 }[event.key];
      if (!jump) return;
      event.preventDefault();
      change(this.hours + jump);
    });
    this.knob.addEventListener('pointerdown', (event) => { this.hold(event); });
    this.knob.addEventListener('pointermove', (event) => { this.turn(event); });
    for (const end of ['pointerup', 'pointercancel'] as const) {
      this.knob.addEventListener(end, () => (this.grip = null));
    }
  }

  show(hours: number, spoken: string): void {
    this.hours = hours;
    this.input.value = String(hours);
    this.input.setAttribute('aria-valuetext', spoken);
    this.draw();
  }

  private angleOf(event: PointerEvent): number {
    const box = this.knob.getBoundingClientRect();
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    return (Math.atan2(x, -y) * 180) / Math.PI;
  }

  private hold(event: PointerEvent): void {
    if (this.grip || event.button !== 0) return;
    event.preventDefault();
    this.knob.setPointerCapture(event.pointerId);
    this.input.focus({ preventScroll: true });
    this.grip = { pointer: event.pointerId, angle: this.angleOf(event), at: toAngle(this.hours) };
  }

  private turn(event: PointerEvent): void {
    const { grip } = this;
    if (!grip || grip.pointer !== event.pointerId) return;
    const angle = this.angleOf(event);
    let moved = angle - grip.angle;
    if (moved > 180) moved -= 360;
    if (moved < -180) moved += 360;
    grip.angle = angle;
    // Not clamped to a step here, so slow turns add up.
    grip.at = clamp(grip.at + moved, FIRST, LAST);
    this.change(toHours(grip.at));
  }

  draw(): void {
    const { g, w } = prepare(this.face);
    g.translate(w / 2, w / 2);
    const radius = w / 2 - 3;
    const arc = (to: number, colour: string): void => {
      g.strokeStyle = colour;
      g.beginPath();
      g.arc(0, 0, radius - 14, radians(FIRST), radians(to));
      g.stroke();
    };
    g.lineWidth = 6;
    arc(LAST, '#98a4a6');
    arc(toAngle(this.hours), TAPE[0]);
    g.fillStyle = INK;
    g.font = '500 13px Barlow';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const hour of [1, 3, 6, 9, 12]) {
      const at = radians(toAngle(hour));
      g.fillText(String(hour), Math.cos(at) * (radius - 3), Math.sin(at) * (radius - 3));
    }
    this.cap.style.transform = `rotate(${toAngle(this.hours)}deg)`;
  }
}
