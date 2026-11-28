import type { PreviewCollection } from '../data/collectionsPreview.ts';

export type BallFlight = {
  collection: PreviewCollection;
  startX: number;
  startY: number;
  size: number;
};

export function captureBallFlights(
  elements: HTMLElement[],
  collections: PreviewCollection[],
): BallFlight[] {
  const captured = elements.slice(0, collections.length).map((el, index) => {
    const rect = el.getBoundingClientRect();
    const slug = el.getAttribute('data-collection-slug');
    const collection =
      collections.find((row) => row.slug === slug) ?? collections[index % collections.length];
    return {
      collection,
      startX: rect.left + rect.width / 2,
      startY: rect.top + rect.height / 2,
      size: rect.width || 64,
    };
  });

  if (captured.length > 0) return captured;

  return collections.map((collection, index) => ({
    collection,
    startX: window.innerWidth * 0.5 + (index - 2) * 56,
    startY: window.innerHeight * 0.34,
    size: index === 2 ? 88 : 56,
  }));
}