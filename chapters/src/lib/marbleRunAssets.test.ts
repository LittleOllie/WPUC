import { describe, expect, it } from 'vitest';
import { PREVIEW_COLLECTIONS } from '../data/collectionsPreview.ts';
import { MARBLE_SHELL_FILES, marbleShellForCollection } from './marbleRunAssets.ts';

describe('marbleRunAssets', () => {
  it('cycles shells by collection order for data-driven expansion', () => {
    expect(marbleShellForCollection(PREVIEW_COLLECTIONS[0], PREVIEW_COLLECTIONS)).toBe(MARBLE_SHELL_FILES[0]);
    expect(marbleShellForCollection(PREVIEW_COLLECTIONS[4], PREVIEW_COLLECTIONS)).toBe(MARBLE_SHELL_FILES[4]);
  });
});