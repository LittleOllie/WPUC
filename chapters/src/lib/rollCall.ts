import type { EligibilityOutcome } from './marbleEligibility.ts';

/** Stable sticker tilt between -8 and 8 degrees. */
export function stickerTilt(slug: string): number {
  let hash = 0;
  for (let i = 0; i < slug.length; i += 1) {
    hash = (hash * 31 + slug.charCodeAt(i)) % 17;
  }
  return hash - 8;
}

/** Per-collection call length. Abbreviate when the catalogue grows. */
export function callStepMs(collectionCount: number): number {
  if (collectionCount <= 6) return 720;
  if (collectionCount <= 12) return 420;
  return 260;
}

export function responseCopy(outcome: EligibilityOutcome): string | null {
  if (outcome === 'qualifying') return 'HERE!';
  if (outcome === 'non_qualifying') return 'Not spotted this time.';
  if (outcome === 'unresolved') return "Couldn't check this one yet.";
  return null;
}