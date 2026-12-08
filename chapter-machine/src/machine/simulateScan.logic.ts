import { COLLECTION_SLUGS, PREVIEW_COLLECTIONS } from './collections.ts';
import type { DevScenarioId, ScanResult } from './types.ts';
import { isValidEthereumAddress, normalizeWalletInput } from './validateWallet.ts';

function pickCollections(count: number) {
  return COLLECTION_SLUGS.slice(0, count).map((slug) => PREVIEW_COLLECTIONS[slug]);
}

export function scenarioFromWalletTail(wallet: string): DevScenarioId {
  const normalized = normalizeWalletInput(wallet).toLowerCase();
  const tail = normalized.slice(-4);
  if (tail === 'eeee') return 'invalid';
  if (tail === 'dead') return 'provider_error';
  if (tail === '0000') return 'none';
  if (tail === '0001') return 'one';
  if (tail === '0002') return 'two';
  if (tail === '0003') return 'three';
  if (tail === '0004') return 'four';
  return 'auto';
}

export function resolvePreviewScenario(wallet: string, forced: DevScenarioId): DevScenarioId {
  if (forced !== 'auto') return forced;
  return scenarioFromWalletTail(wallet);
}

export function previewScanImmediate(wallet: string, scenario: DevScenarioId, fixturesEnabled: boolean): ScanResult {
  const normalized = normalizeWalletInput(wallet);
  if (!fixturesEnabled) {
    return {
      kind: 'error',
      collections: [],
      message: 'Live ownership checks are not enabled yet.',
    };
  }

  const active = resolvePreviewScenario(normalized, scenario);

  if (active === 'invalid') {
    return { kind: 'error', collections: [], message: 'That address does not look like a valid Ethereum wallet.' };
  }

  if (!isValidEthereumAddress(normalized)) {
    return { kind: 'error', collections: [], message: 'Enter a valid Ethereum address (0x…, 42 characters).' };
  }

  if (active === 'provider_error') {
    return {
      kind: 'error',
      collections: [],
      message: 'Simulated ownership provider error — try again.',
    };
  }

  if (active === 'none') return { kind: 'none', collections: [] };
  if (active === 'one') return { kind: 'matches', collections: pickCollections(1) };
  if (active === 'two') return { kind: 'matches', collections: pickCollections(2) };
  if (active === 'three') return { kind: 'matches', collections: pickCollections(3) };
  if (active === 'four') return { kind: 'matches', collections: pickCollections(4) };

  const checksum = normalized.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const count = checksum % 5;
  if (count === 0) return { kind: 'none', collections: [] };
  return { kind: 'matches', collections: pickCollections(count) };
}