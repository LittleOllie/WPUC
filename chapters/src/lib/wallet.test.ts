import { describe, expect, it } from 'vitest';
import { validateWalletList } from './wallet.ts';

describe('validateWalletList', () => {
  it('accepts one valid wallet', () => {
    const result = validateWalletList(['0x0000000000000000000000000000000000000001']);
    expect(result.ok).toBe(true);
  });

  it('rejects duplicates regardless of checksum', () => {
    const result = validateWalletList([
      '0xAbCd00000000000000000000000000000000000001',
      '0xabcd000000000000000000000000000000000001',
    ]);
    expect(result.ok).toBe(false);
  });

  it('rejects invalid format', () => {
    expect(validateWalletList(['0x123']).ok).toBe(false);
  });
});