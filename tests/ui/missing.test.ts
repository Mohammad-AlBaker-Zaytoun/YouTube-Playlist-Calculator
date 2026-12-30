import { describe, expect, it } from 'vitest';
import { missingText } from '../../src/ui/missing.ts';

describe('missingText', () => {
  it('says nothing when every video counts', () => {
    expect(missingText([{ title: 'a', sec: 5 }])).toBe('');
  });
  it('counts each reason', () => {
    expect(
      missingText([
        { title: 'a', sec: null, reason: 'private' },
        { title: 'b', sec: null, reason: 'deleted' },
        { title: 'c', sec: 9 },
        { title: 'd', sec: null, reason: 'private' },
        { title: 'e', sec: null, reason: 'live' },
      ]),
    ).toBe('4 not counted: 1 deleted, 2 private, 1 live or not started.');
  });
});
