import { describe, expect, it } from 'vitest';
import { easeFlight, flightPoint, lerp, rectCenter } from './stickerFlight.ts';

describe('stickerFlight', () => {
  it('lerps between values', () => {
    expect(lerp(0, 10, 0.5)).toBe(5);
  });

  it('eases smoothly through mid curve', () => {
    expect(easeFlight(0)).toBe(0);
    expect(easeFlight(1)).toBe(1);
    expect(easeFlight(0.5)).toBeGreaterThan(0.4);
    expect(easeFlight(0.5)).toBeLessThan(0.6);
  });

  it('arcs above the straight line between centres', () => {
    const from = rectCenter({ left: 0, top: 200, width: 80, height: 80 });
    const to = rectCenter({ left: 400, top: 200, width: 80, height: 80 });
    const mid = flightPoint(from, to, 0.5);
    expect(mid.y).toBeLessThan(from.y);
    expect(mid.x).toBeGreaterThan(from.x);
    expect(mid.x).toBeLessThan(to.x);
  });
});