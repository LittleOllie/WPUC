export class FounderApiError extends Error {
  readonly status: number;
  readonly data: { error?: string; warnings?: string[]; needsConfirm?: boolean };

  constructor(status: number, data: { error?: string; warnings?: string[]; needsConfirm?: boolean }) {
    super(data.error ?? 'Little Ollie could not finish that just now.');
    this.status = status;
    this.data = data;
  }
}

export async function founderApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) as { error?: string; warnings?: string[]; needsConfirm?: boolean } : {};
  if (!response.ok) throw new FounderApiError(response.status, data);
  return data as T;
}

export async function signFounderSession(address: string, chainId: number, sign: (message: string) => Promise<string>) {
  const issued = await founderApi<{ message: string }>('/api/auth/nonce', {
    method: 'POST',
    body: JSON.stringify({ address, chainId }),
  });
  const signature = await sign(issued.message);
  return founderApi<{ walletAddress: string; admin: boolean }>('/api/auth/verify', {
    method: 'POST',
    body: JSON.stringify({ message: issued.message, signature }),
  });
}
