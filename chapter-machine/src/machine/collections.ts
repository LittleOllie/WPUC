import type { CollectionSlug, SimulatedCollection } from './types.ts';

/** Mirrors eligibleCollections.config.ts draft catalogue (preview only). */
export const PREVIEW_COLLECTIONS: Record<CollectionSlug, SimulatedCollection> = {
  'space-riders': {
    id: 'space-riders',
    displayName: 'Space Riders',
    displayColour: '#C4A8F0',
    communityGroup: null,
  },
  'long-lost': {
    id: 'long-lost',
    displayName: 'Long Lost',
    displayColour: '#8FD36C',
    communityGroup: null,
  },
  quirkies: {
    id: 'quirkies',
    displayName: 'Quirkies',
    displayColour: '#F4A8C8',
    communityGroup: null,
  },
  quirklings: {
    id: 'quirklings',
    displayName: 'Quirklings',
    displayColour: '#6FD3F2',
    communityGroup: null,
  },
  bearish: {
    id: 'bearish',
    displayName: 'BEARISH',
    displayColour: '#F5BD70',
    communityGroup: null,
  },
};

export const COLLECTION_SLUGS: CollectionSlug[] = [
  'space-riders',
  'long-lost',
  'quirkies',
  'quirklings',
  'bearish',
];