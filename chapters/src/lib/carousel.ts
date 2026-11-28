export const CAROUSEL_OFFSETS = [-2, -1, 0, 1, 2] as const;

export type CarouselOffset = (typeof CAROUSEL_OFFSETS)[number];

export function wrapIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return ((index % count) + count) % count;
}

export function slotRole(offset: CarouselOffset): 'outer' | 'adjacent' | 'center' {
  if (offset === 0) return 'center';
  if (Math.abs(offset) === 1) return 'adjacent';
  return 'outer';
}