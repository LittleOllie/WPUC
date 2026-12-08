export type MachineState =
  | 'idle'
  | 'validating'
  | 'scanning'
  | 'dispensing'
  | 'revealing'
  | 'complete'
  | 'no_matches'
  | 'error';

export type CollectionSlug = 'space-riders' | 'long-lost' | 'quirkies' | 'quirklings' | 'bearish';

export type SimulatedCollection = {
  id: CollectionSlug;
  displayName: string;
  displayColour: string;
  communityGroup: string | null;
};

export type DispensedCapsule = {
  id: string;
  collection: SimulatedCollection;
  opened: boolean;
  dispensedAt: number;
};

export type ScanResult = {
  kind: 'matches' | 'none' | 'error';
  collections: SimulatedCollection[];
  message?: string;
};

export type DevScenarioId =
  | 'auto'
  | 'none'
  | 'one'
  | 'two'
  | 'three'
  | 'four'
  | 'invalid'
  | 'provider_error';