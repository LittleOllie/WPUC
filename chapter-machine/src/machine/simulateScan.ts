import type { DevScenarioId, ScanResult } from './types.ts';
import { normalizeWalletInput } from './validateWallet.ts';
import { previewScanImmediate } from './simulateScan.logic.ts';

export function previewFixturesEnabled(): boolean {
  return import.meta.env.DEV || import.meta.env.VITE_CHAPTER_MACHINE_PREVIEW === 'true';
}

export async function simulateOwnershipScan(
  wallet: string,
  scenario: DevScenarioId = 'auto',
): Promise<ScanResult> {
  const scanMs = import.meta.env.VITE_CHAPTER_MACHINE_PREVIEW === 'true' ? 200 : 1100;
  await delay(scanMs);
  return previewScanImmediate(normalizeWalletInput(wallet), scenario, previewFixturesEnabled());
}

function delay(ms: number) {
  return new Promise<void>((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}