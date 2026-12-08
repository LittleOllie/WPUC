import { describe, expect, it } from 'vitest';
import { callStepMs, responseCopy, stickerTilt } from './rollCall.ts';
import { resolveCollectionOutcomes } from './marbleEligibility.ts';
import { PREVIEW_COLLECTIONS } from '../data/collectionsPreview.ts';

describe('rollCall', () => {
  it('keeps sticker tilt stable for a slug', () => {
    expect(stickerTilt('quirkies')).toBe(stickerTilt('quirkies'));
    expect(Math.abs(stickerTilt('quirkies'))).toBeLessThanOrEqual(8);
  });

  it('shortens calls as the catalogue grows', () => {
    expect(callStepMs(5)).toBeGreaterThan(callStepMs(20));
  });

  it('uses distinct copy for qualifying, missing, and unresolved', () => {
    expect(responseCopy('qualifying')).toBe('HERE!');
    expect(responseCopy('non_qualifying')).toContain('Not spotted');
    expect(responseCopy('unresolved')).toContain("Couldn't check");
  });
});

describe('partial fixture', () => {
  it('leaves the last collection unresolved', () => {
    const outcomes = resolveCollectionOutcomes(PREVIEW_COLLECTIONS, 'partial', true);
    expect(outcomes.quirkies).toBe('qualifying');
    expect(outcomes.bearish).toBe('unresolved');
  });
});