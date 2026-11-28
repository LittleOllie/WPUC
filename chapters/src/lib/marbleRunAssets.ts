import type { PreviewCollection } from '../data/collectionsPreview.ts';
import { publicAssetUrl } from './assets.ts';

const MARBLE_RUN_ROOT = 'chapters/marble-run';

export const MARBLE_SHELL_FILES = [
  'marbles/marble-blue.png',
  'marbles/marble-gold.png',
  'marbles/marble-green.png',
  'marbles/marble-pink.png',
  'marbles/marble-purple.png',
] as const;

export type MarbleShellId = (typeof MARBLE_SHELL_FILES)[number];

/** Maps collection index (or future config) → illustrated marble shell. */
export function marbleShellForCollection(
  collection: PreviewCollection,
  collections: PreviewCollection[],
): MarbleShellId {
  const index = collections.findIndex((row) => row.slug === collection.slug);
  const safe = index >= 0 ? index : 0;
  return MARBLE_SHELL_FILES[safe % MARBLE_SHELL_FILES.length];
}

export function marbleRunAssetUrl(relativePath: string): string {
  const path = relativePath.startsWith(`${MARBLE_RUN_ROOT}/`)
    ? `public/${relativePath}`
    : `public/${MARBLE_RUN_ROOT}/${relativePath}`;
  return publicAssetUrl(path);
}

export function spriteUrl(file: string): string {
  return marbleRunAssetUrl(file.startsWith('sprites/') ? file : `sprites/${file}`);
}