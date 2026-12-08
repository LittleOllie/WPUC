const LABS_ORIGIN = import.meta.env.VITE_LABS_ORIGIN ?? 'http://127.0.0.1:5199';

/** Shared collection artwork under little-ollie-labs `public/`. */
export function collectionArtUrl(artworkRef: string | null): string | null {
  if (!artworkRef) return null;
  if (artworkRef.startsWith('http://') || artworkRef.startsWith('https://')) return artworkRef;
  const path = artworkRef.startsWith('public/') ? artworkRef : `public/${artworkRef}`;
  return `${LABS_ORIGIN.replace(/\/$/, '')}/${path}`;
}