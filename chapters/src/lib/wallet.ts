const ETH_ADDRESS = /^0x[a-fA-F0-9]{40}$/;

export function normalizeWalletInput(input: string): string {
  return input.trim();
}

export function isValidEthereumAddress(input: string): boolean {
  return ETH_ADDRESS.test(normalizeWalletInput(input));
}

export function normalizeWalletKey(input: string): string {
  return normalizeWalletInput(input).toLowerCase();
}

export function validateWalletList(inputs: string[]): { ok: true; wallets: string[] } | { ok: false; message: string } {
  const wallets: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < inputs.length; i += 1) {
    const raw = normalizeWalletInput(inputs[i]);
    if (!raw) continue;
    if (!isValidEthereumAddress(raw)) {
      return { ok: false, message: `Wallet ${i + 1} is not a valid Ethereum address (0x + 40 hex characters).` };
    }
    const key = normalizeWalletKey(raw);
    if (seen.has(key)) {
      return { ok: false, message: 'Each wallet address can only be entered once.' };
    }
    seen.add(key);
    wallets.push(key);
  }
  if (wallets.length === 0) {
    return { ok: false, message: 'Please enter at least one Ethereum wallet address.' };
  }
  return { ok: true, wallets };
}