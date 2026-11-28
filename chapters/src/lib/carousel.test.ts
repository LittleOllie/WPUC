import { describe, expect, it } from 'vitest';
import { slotRole, wrapIndex } from './carousel.ts';

describe('wrapIndex', () => {
  it('wraps forward and backward', () => {
    expect(wrapIndex(0, 5)).toBe(0);
    expect(wrapIndex(5, 5)).toBe(0);
    expect(wrapIndex(-1, 5)).toBe(4);
    expect(wrapIndex(6, 5)).toBe(1);
  });
});

describe('slotRole', () => {
  it('maps offsets to visual sizes', () => {
    expect(slotRole(0)).toBe('center');
    expect(slotRole(-1)).toBe('adjacent');
    expect(slotRole(2)).toBe('outer');
  });
});