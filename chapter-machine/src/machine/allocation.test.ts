import { describe, expect, it } from 'vitest';
import { countPotentialAllocations } from './allocation.ts';
import { PREVIEW_COLLECTIONS } from './collections.ts';

describe('allocation preview rules', () => {
  it('caps at three communities', () => {
    const all = Object.values(PREVIEW_COLLECTIONS);
    expect(countPotentialAllocations(all)).toBe(3);
  });

  it('counts separate communities until grouping rules are approved', () => {
    const count = countPotentialAllocations([PREVIEW_COLLECTIONS.quirkies, PREVIEW_COLLECTIONS.quirklings]);
    expect(count).toBe(2);
  });
});