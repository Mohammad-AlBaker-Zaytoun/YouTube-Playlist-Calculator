import type { Band } from './bands.ts';
import { prepare } from './dom.ts';
import { TAPE_UNUSED, tapeColour, WHITE } from './palette.ts';
import {
  areaPerSecond,
  HUB,
  LEFT,
  radiusFor,
  RIGHT,
  SHELL_WIDTH,
  splitAt,
  tangent,
} from './reel-geometry.ts';
import type { Point } from './reel-geometry.ts';

const TURN = Math.PI * 2;
const STEEL = '#8f9c9f';
const ROLLER_LEFT = { x: 78, y: 566 };
const ROLLER_RIGHT = { x: 922, y: 566 };

type Pen = CanvasRenderingContext2D;
/** How far each reel has turned, in radians. */
export type Turns = [left: number, right: number];

function disc(g: Pen, x: number, y: number, radius: number, fill: string | CanvasGradient): void {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, radius, 0, TURN);
  g.fill();
}

function repeatAround(g: Pen, count: number, offset: number, draw: () => void): void {
  for (let i = 0; i < count; i++) {
    g.save();
    g.rotate((i * TURN) / count + offset);
    draw();
    g.restore();
  }
}

function drawPack(g: Pen, centre: Point, wound: readonly [Band, number][], area: number): void {
  let seconds = wound.reduce((sum, [, amount]) => sum + amount, 0);
  if (seconds <= 0) return;
  const outer = radiusFor(seconds, area);
  disc(g, centre.x + 4, centre.y + 7, outer, '#0004');

  const edges: number[] = [];
  for (const [band, amount] of wound) {
    const radius = radiusFor(seconds, area);
    disc(g, centre.x, centre.y, radius, tapeColour(band.counted, band.shade));
    edges.push(radius);
    seconds -= amount;
  }
  g.lineWidth = 1.2;
  g.strokeStyle = 'rgba(255,222,216,.34)';
  for (const radius of edges) {
    g.beginPath();
    g.arc(centre.x, centre.y, radius - 0.75, 0, TURN);
    g.stroke();
  }

  // Light on the wound edge of the tape. It stays still while the reel turns.
  const shine = g.createConicGradient(-0.9, centre.x, centre.y);
  for (const [stop, alpha] of [[0, 0.3], [0.09, 0.02], [0.4, 0], [0.5, 0.2], [0.6, 0], [0.92, 0.02], [1, 0.3]] as const) {
    shine.addColorStop(stop, `rgba(255,240,236,${alpha})`);
  }
  disc(g, centre.x, centre.y, outer, shine);
}

function drawHub(g: Pen, centre: Point, turn: number): void {
  g.save();
  g.translate(centre.x, centre.y);
  disc(g, 0, 0, HUB, WHITE);
  disc(g, 0, 0, 53, '#171d1f');
  g.strokeStyle = '#96a2a4';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(0, 0, HUB - 1, 0, TURN);
  g.stroke();
  g.rotate(turn);
  repeatAround(g, 3, 0, () => { disc(g, 0, -72, 9.5, '#aab4b6'); });
  // The clip that holds the end of the tape.
  g.fillStyle = '#c9d0d1';
  g.beginPath();
  g.moveTo(-12, HUB - 2);
  g.lineTo(-8, HUB - 21);
  g.lineTo(8, HUB - 21);
  g.lineTo(12, HUB - 2);
  g.fill();
  g.fillStyle = WHITE;
  repeatAround(g, 6, 0, () => {
    g.beginPath();
    g.moveTo(-8, -54);
    g.lineTo(-5.5, -38);
    g.lineTo(5.5, -38);
    g.lineTo(8, -54);
    g.fill();
  });
  g.restore();
}

function drawSpindle(g: Pen, centre: Point, turn: number): void {
  g.save();
  g.translate(centre.x, centre.y);
  g.rotate(turn);
  g.fillStyle = '#7d898c';
  repeatAround(g, 3, 0.52, () => { g.fillRect(-5, -36, 10, 36); });
  disc(g, 0, 0, 21, '#c3cbcc');
  disc(g, 0, 0, 8, '#5f6b6e');
  g.restore();
}

function drawRoller(g: Pen, x: number, y: number): void {
  disc(g, x, y, 18, WHITE);
  g.strokeStyle = STEEL;
  g.lineWidth = 2;
  g.stroke();
  disc(g, x, y, 5, STEEL);
}

export interface ReelScene {
  bands: readonly Band[];
  length: number;
  place: number;
  turns: Turns;
  /** The deck's spindles only sit in the hubs once the cassette is home. */
  seated: boolean;
}

export function drawReels(canvas: HTMLCanvasElement, scene: ReelScene): void {
  const { g, w } = prepare(canvas);
  g.scale(w / SHELL_WIDTH, w / SHELL_WIDTH);
  const area = areaPerSecond(scene.length);
  const { left, right } = splitAt(scene.bands, scene.place);

  const leftEdge = tangent(LEFT, radiusFor(scene.length - scene.place, area), ROLLER_LEFT, 1);
  const rightEdge = tangent(RIGHT, radiusFor(scene.place, area), ROLLER_RIGHT, -1);
  const atHead = left[0]?.[0] ?? right[0]?.[0];
  g.strokeStyle = atHead ? tapeColour(atHead.counted, atHead.shade) : TAPE_UNUSED[0];
  g.lineWidth = 4.5;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(leftEdge.x, leftEdge.y);
  g.lineTo(ROLLER_LEFT.x - 12, ROLLER_LEFT.y);
  g.lineTo(ROLLER_LEFT.x, 597);
  g.lineTo(ROLLER_RIGHT.x, 597);
  g.lineTo(ROLLER_RIGHT.x + 12, ROLLER_RIGHT.y);
  g.lineTo(rightEdge.x, rightEdge.y);
  g.stroke();

  drawPack(g, LEFT, left, area);
  drawPack(g, RIGHT, right, area);
  drawHub(g, LEFT, scene.turns[0]);
  drawHub(g, RIGHT, scene.turns[1]);
  drawRoller(g, ROLLER_LEFT.x + 5, ROLLER_LEFT.y + 8);
  drawRoller(g, ROLLER_RIGHT.x - 5, ROLLER_RIGHT.y + 8);
  if (scene.seated) {
    drawSpindle(g, LEFT, scene.turns[0]);
    drawSpindle(g, RIGHT, scene.turns[1]);
  }
}

/** The two spindles of the empty deck. */
export function drawSpindles(canvas: HTMLCanvasElement, turns: Turns): void {
  const { g, w } = prepare(canvas);
  g.scale(w / SHELL_WIDTH, w / SHELL_WIDTH);
  disc(g, LEFT.x, LEFT.y, 62, '#12171a');
  disc(g, RIGHT.x, RIGHT.y, 62, '#12171a');
  drawSpindle(g, LEFT, turns[0]);
  drawSpindle(g, RIGHT, turns[1]);
}
