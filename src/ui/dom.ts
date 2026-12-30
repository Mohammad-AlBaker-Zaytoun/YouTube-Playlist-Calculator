type Constructor<T> = new () => T;

/** Finds an element the page cannot work without, and checks that it is the right kind. */
export function need<T extends Element = HTMLElement>(
  id: string,
  kind: Constructor<T> = HTMLElement as unknown as Constructor<T>,
): T {
  const found = document.getElementById(id);
  if (!(found instanceof kind)) throw new Error(`The page has no usable #${id}`);
  return found;
}

export function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: { className?: string; text?: string } = {},
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (options.className) element.className = options.className;
  if (options.text !== undefined) element.textContent = options.text;
  return element;
}

export function makeSvg(tag: string, attributes: Record<string, string | number>): SVGElement {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
export const isCalm = (): boolean => calmQuery.matches;

export interface Surface {
  g: CanvasRenderingContext2D;
  w: number;
  h: number;
}

/** Clears a canvas and matches its pixels to its size on screen. */
export function prepare(canvas: HTMLCanvasElement): Surface {
  const g = canvas.getContext('2d');
  if (!g) throw new Error('This browser cannot draw on a canvas');
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const width = Math.round(w * ratio);
  const height = Math.round(h * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h };
}
