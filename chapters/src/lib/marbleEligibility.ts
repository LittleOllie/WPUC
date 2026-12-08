import type { PreviewCollection } from '../data/collectionsPreview.ts';

export type EligibilityOutcome = 'qualifying' | 'non_qualifying' | 'unresolved';

export type MarbleScenarioId =
  | 'none'
  | 'one'
  | 'two'
  | 'three'
  | 'four'
  | 'all'
  | 'partial'
  | 'error';

/** Community portal discovery fixtures (dev/preview only). */
export type DiscoveryScenarioId = MarbleScenarioId;

export const MARBLE_SCENARIO_OPTIONS: { id: MarbleScenarioId; label: string }[] = [
  { id: 'none', label: 'Zero qualifying' },
  { id: 'one', label: 'One qualifying' },
  { id: 'two', label: 'Two qualifying' },
  { id: 'three', label: 'Three qualifying' },
  { id: 'four', label: 'Four qualifying' },
  { id: 'all', label: 'Five qualifying' },
  { id: 'partial', label: 'Partial ownership-check failure' },
  { id: 'error', label: 'Complete ownership-check failure' },
];

export const DISCOVERY_SCENARIO_OPTIONS = MARBLE_SCENARIO_OPTIONS;

const SCENARIO_SLUGS: Record<MarbleScenarioId, string[] | 'error'> = {
  none: [],
  one: ['quirkies'],
  two: ['quirkies', 'quirklings'],
  three: ['quirkies', 'quirklings', 'long-lost'],
  four: ['quirkies', 'quirklings', 'long-lost', 'space-riders'],
  all: ['quirkies', 'quirklings', 'long-lost', 'space-riders', 'bearish'],
  partial: ['quirkies', 'long-lost'],
  error: 'error',
};

export function parseMarbleScenario(raw: string | null): MarbleScenarioId | null {
  if (!raw) return null;
  const match = MARBLE_SCENARIO_OPTIONS.find((row) => row.id === raw);
  return match?.id ?? null;
}

export function parseDiscoveryScenario(raw: string | null): DiscoveryScenarioId | null {
  return parseMarbleScenario(raw);
}

export function resolveCollectionOutcomes(
  collections: PreviewCollection[],
  scenario: MarbleScenarioId,
  previewActive: boolean,
): Record<string, EligibilityOutcome> {
  const out: Record<string, EligibilityOutcome> = {};
  if (!previewActive) {
    for (const collection of collections) {
      out[collection.slug] = 'unresolved';
    }
    return out;
  }

  const spec = SCENARIO_SLUGS[scenario];
  if (spec === 'error') {
    for (const collection of collections) {
      out[collection.slug] = 'unresolved';
    }
    return out;
  }

  if (scenario === 'partial') {
    const qualifying = new Set(spec);
    collections.forEach((collection, index) => {
      if (index === collections.length - 1) out[collection.slug] = 'unresolved';
      else out[collection.slug] = qualifying.has(collection.slug) ? 'qualifying' : 'non_qualifying';
    });
    return out;
  }

  const qualifying = new Set(spec);
  for (const collection of collections) {
    out[collection.slug] = qualifying.has(collection.slug) ? 'qualifying' : 'non_qualifying';
  }
  return out;
}