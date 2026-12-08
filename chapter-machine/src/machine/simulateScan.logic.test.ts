import { describe, expect, it } from 'vitest';
import { previewScanImmediate } from './simulateScan.logic.ts';

const wallet = '0x0000000000000000000000000000000000000001';

describe('previewScanImmediate', () => {
  it('refuses fixtures when disabled', () => {
    const result = previewScanImmediate(wallet, 'one', false);
    expect(result.kind).toBe('error');
  });

  it('returns configured scenario counts', () => {
    expect(previewScanImmediate(`${wallet.slice(0, -4)}0003`, 'auto', true).collections.length).toBe(3);
    expect(previewScanImmediate(`${wallet.slice(0, -4)}0000`, 'auto', true).kind).toBe('none');
    expect(previewScanImmediate(`${wallet.slice(0, -4)}dead`, 'auto', true).kind).toBe('error');
  });
});