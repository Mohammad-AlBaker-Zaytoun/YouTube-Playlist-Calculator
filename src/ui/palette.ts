/** Metal is grey. Only tape has colour. The same values as in base.css. */
export const INK = '#151b1d';
export const INK_SOFT = '#394447';
export const WHITE = '#f5f7f6';
export const TAPE = ['#8c1c28', '#741420'] as const;
export const TAPE_UNUSED = ['#8f9b9d', '#828e91'] as const;

export const tapeColour = (counted: boolean, shade: 0 | 1): string =>
  (counted ? TAPE : TAPE_UNUSED)[shade];
