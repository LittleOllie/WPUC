/**
 * Preview-only catalogue aligned with holder-app eligibleCollections.config.ts.
 * Production public list will come from the Founder API in a later phase.
 */
export type PreviewCollection = {
  slug: string;
  displayName: string;
  artworkRef: string;
};

export const PREVIEW_COLLECTIONS: PreviewCollection[] = [
  { slug: 'quirkies', displayName: 'Quirkies', artworkRef: 'chapters/collections/quirkies.webp' },
  { slug: 'quirklings', displayName: 'Quirklings', artworkRef: 'chapters/collections/quirklings.webp' },
  { slug: 'long-lost', displayName: 'Long Lost', artworkRef: 'chapters/collections/long-lost.webp' },
  { slug: 'space-riders', displayName: 'Space Riders', artworkRef: 'chapters/collections/space-riders.webp' },
  { slug: 'bearish', displayName: 'BEARISH', artworkRef: 'chapters/collections/bearish.webp' },
];