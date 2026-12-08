import { describe, expect, it } from 'vitest';
import { isValidEthereumAddress, shortenWallet } from './validateWallet.ts';

describe('validateWallet', () => {
  it('accepts checksummed addresses', () => {
    expect(isValidEthereumAddress('0x0000000000000000000000000000000000000001')).toBe(true);
  });

  it('rejects short strings', () => {
    expect(isValidEthereumAddress('0x1234')).toBe(false);
  });

  it('shortens for display', () => {
    expect(shortenWallet('0x0000000000000000000000000000000000000001')).toBe('0x0000…0001');
  });
});