export const MAX_WALLETS = 5;

export const LABS_ORIGIN = import.meta.env.VITE_LABS_ORIGIN ?? 'http://127.0.0.1:5199';

/** Dev/preview transition screen; production shows honest coming-soon unless explicitly enabled. */
export function discoveryPreviewEnabled(): boolean {
  return import.meta.env.DEV || import.meta.env.VITE_CHAPTERS_PREVIEW === 'true';
}

export function publicCollectionLogosEnabled(): boolean {
  return import.meta.env.DEV || import.meta.env.VITE_CHAPTERS_PREVIEW === 'true';
}

/** Dev-only: `?marbleDebug` overlays track paths on the machine for layout tuning. */
export function marbleDebugEnabled(): boolean {
  if (!import.meta.env.DEV || typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).has('marbleDebug');
}