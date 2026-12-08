import { describe, expect, it } from 'vitest';
import { DROP_CHECK_MS, revealStepMs } from './chapterDrop.ts';

describe('chapterDrop timings', () => {
  it('uses sensible reveal pacing', () => {
    expect(revealStepMs(1)).toBeGreaterThan(400);
    expect(revealStepMs(5)).toBeLessThan(revealStepMs(2));
  });

  it('exposes stable check duration', () => {
    expect(DROP_CHECK_MS).toBeGreaterThan(500);
  });
});