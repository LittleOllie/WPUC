export type Point = { x: number; y: number };
export type Rect = { left: number; top: number; width: number; height: number };

export const STICKER_FLIGHT_MS = 680;
export const STICKER_FLIGHT_STAGGER_MS = 200;

export function rectCenter(rect: Rect): Point {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/** Quadratic arc between badge centre and slot centre. */
export function flightPoint(from: Point, to: Point, t: number): Point {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - Math.min(120, Math.abs(to.x - from.x) * 0.35 + 60) };
  const u = 1 - t;
  return {
    x: u * u * from.x + 2 * u * t * mid.x + t * t * to.x,
    y: u * u * from.y + 2 * u * t * mid.y + t * t * to.y,
  };
}

export function easeFlight(t: number): number {
  return t * t * (3 - 2 * t);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}