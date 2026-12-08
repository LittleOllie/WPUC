import type { SimulatedCollection } from './types.ts';

/**
 * Working proposal for preview UI only — not enforced by backend yet.
 * One allocation per qualifying community group; max three per wallet.
 */
export function countPotentialAllocations(collections: SimulatedCollection[]): number {
  const groups = new Set<string>();
  for (const row of collections) {
    groups.add(row.communityGroup ?? row.id);
  }
  return Math.min(3, groups.size);
}

export function allocationSummaryLine(communities: number, allocations: number): string {
  if (communities === 0) return 'No communities discovered in this preview scan.';
  const communityWord = communities === 1 ? 'community' : 'communities';
  const allocationWord = allocations === 1 ? 'allocation' : 'allocations';
  return `${communities} ${communityWord} discovered. ${allocations} potential Little Ollie ${allocationWord}.`;
}