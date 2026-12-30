/**
 * Positions of the counter's drums, seconds first. As in a real tape counter, a drum only
 * moves while the one to its right goes from its last digit back to 0.
 */
export function drums(seconds: number, hourDrums: number): number[] {
  const bases = [10, 6, 10, 6, ...Array<number>(hourDrums).fill(10)];
  let unit = 1;
  let push = 0;
  return bases.map((base, k) => {
    const digit = Math.floor(seconds / unit + 1e-9) % base;
    const position = k === 0 ? seconds % base : digit + push;
    push = Math.max(0, position - (base - 1));
    unit *= base;
    return position;
  });
}
