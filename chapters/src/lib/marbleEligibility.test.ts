import { describe, expect, it } from 'vitest';
import { PREVIEW_COLLECTIONS } from '../data/collectionsPreview.ts';
import { resolveCollectionOutcomes } from './marbleEligibility.ts';

describe('resolveCollectionOutcomes', () => {
  it('marks preview scenario slugs as qualifying', () => {
    const outcomes = resolveCollectionOutcomes(PREVIEW_COLLECTIONS, 'two', true);
    expect(outcomes.quirkies).toBe('qualifying');
    expect(outcomes.quirklings).toBe('qualifying');
    expect(outcomes['long-lost']).toBe('non_qualifying');
  });

  it('returns unresolved when preview is off', () => {
    const outcomes = resolveCollectionOutcomes(PREVIEW_COLLECTIONS, 'all', false);
    expect(Object.values(outcomes).every((row) => row === 'unresolved')).toBe(true);
  });

  it('returns unresolved on provider error scenario', () => {
    const outcomes = resolveCollectionOutcomes(PREVIEW_COLLECTIONS, 'error', true);
    expect(Object.values(outcomes).every((row) => row === 'unresolved')).toBe(true);
  });
});