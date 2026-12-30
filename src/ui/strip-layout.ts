import { clamp } from './maths.ts';
import type { Placed } from './tape.ts';
import { videoAt } from './tape.ts';

/** Where each video sits on the flat strip. Very short videos keep a minimum width. */
export class StripLayout {
  /** Left edge of each video in pixels, plus the right edge of the last one. */
  readonly edges: readonly number[];

  constructor(
    private readonly tape: Placed,
    readonly width: number,
  ) {
    const count = tape.videos.length;
    const least = Math.min(5, (width / count) * 0.5);
    const rest = width - least * count;
    let x = 0;
    this.edges = [
      0,
      ...tape.videos.map((video) => (x += least + ((video.sec ?? 0) / tape.length) * rest)),
    ];
  }

  edge(index: number): number {
    return this.edges[clamp(index, 0, this.edges.length - 1)] ?? 0;
  }

  toX(place: number): number {
    const i = videoAt(this.tape, place);
    const start = this.tape.starts[i] ?? 0;
    const share = clamp((place - start) / (this.tape.videos[i]?.sec ?? 1), 0, 1);
    return this.edge(i) + share * (this.edge(i + 1) - this.edge(i));
  }

  toPlace(x: number): number {
    const inside = clamp(x, 0, this.width);
    let i = 0;
    while (i < this.tape.videos.length - 1 && this.edge(i + 1) <= inside) i++;
    const share = clamp((inside - this.edge(i)) / (this.edge(i + 1) - this.edge(i)), 0, 1);
    return (this.tape.starts[i] ?? 0) + share * (this.tape.videos[i]?.sec ?? 0);
  }

  /** The nearest edge between two blocks: how many videos lie to the left of it. */
  nearestEdge(x: number, blockSize: number): number {
    const count = this.tape.videos.length;
    let best = 0;
    const consider = (i: number): void => {
      if (Math.abs(this.edge(i) - x) < Math.abs(this.edge(best) - x)) best = i;
    };
    for (let i = blockSize; i < count; i += blockSize) consider(i);
    consider(count);
    return best;
  }
}
