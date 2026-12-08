export interface ChapterRef {
  chapterNumber: number;
  title: string;
}

export interface CollectionRow {
  id: string;
  slug: string;
  displayName: string;
  chainId: number | null;
  contractAddress: string | null;
  tokenStandard: string | null;
  enabled: boolean;
  verified: boolean;
  communityGroup: string | null;
  artworkRef: string | null;
  displayColour: string | null;
  displayOrder: number;
  partnershipPermission: string | null;
  privateNotes: string | null;
  eligibilityReady: boolean;
  collectionPageUrl: string | null;
  chapters: ChapterRef[];
}

export const CHAIN_PRESETS = [
  { id: 1, label: 'Ethereum mainnet' },
  { id: 8453, label: 'Base' },
  { id: 10, label: 'Optimism' },
  { id: 42161, label: 'Arbitrum One' },
] as const;

export const PASTEL_SWATCHES = ['#ffe566', '#dccbf8', '#f7cde1', '#b9dff4', '#c9e8cd', '#ffdccb'] as const;

export const PARTNERSHIP_OPTIONS = [
  ['unverified', 'Not approved'],
  ['pending', 'Permission pending'],
  ['approved', 'Official collaboration approved'],
  ['not_applicable', 'Not a partnership'],
] as const;

export function shortAddress(value: string | null) {
  if (!value) return null;
  if (value.length < 14) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

export function contractStatus(row: Pick<CollectionRow, 'contractAddress' | 'chainId' | 'tokenStandard'>) {
  if (!row.contractAddress) return 'not-configured';
  if (!row.chainId || !row.tokenStandard) return 'incomplete';
  return 'configured';
}

export function partnershipLabel(value: string | null) {
  return PARTNERSHIP_OPTIONS.find(([id]) => id === value)?.[1] ?? value ?? 'Not set';
}

export function collectionInitials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');
}