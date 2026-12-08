const ETH_ADDRESS = /^0x[a-fA-F0-9]{40}$/;

export function normalizeWalletInput(input: string): string {
  return input.trim();
}

export function isValidEthereumAddress(input: string): boolean {
  return ETH_ADDRESS.test(normalizeWalletInput(input));
}

export function shortenWallet(address: string): string {
  const trimmed = normalizeWalletInput(address);
  if (trimmed.length < 12) return trimmed;
  return `${trimmed.slice(0, 6)}…${trimmed.slice(-4)}`;
}