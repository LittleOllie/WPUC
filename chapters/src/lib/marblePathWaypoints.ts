/** Shared graph nodes in MARBLE_SCENE space — artwork + paths both use these numbers. */
export type ScenePoint = { x: number; y: number };

/** Ramp centreline from launch funnel → diverter fork (all marbles). */
export const WAYPOINT_TRUNK: readonly ScenePoint[] = [
  { x: 88, y: 148 },
  { x: 118, y: 172 },
  { x: 168, y: 208 },
  { x: 228, y: 242 },
  { x: 298, y: 272 },
  { x: 368, y: 298 },
  { x: 332, y: 348 },
  { x: 278, y: 398 },
  { x: 302, y: 462 },
  { x: 328, y: 518 },
];

export const WAYPOINT_TO_TRAY: readonly ScenePoint[] = [
  { x: 348, y: 588 },
  { x: 362, y: 668 },
  { x: 362, y: 748 },
];

export const WAYPOINT_TO_BASKET: readonly ScenePoint[] = [
  { x: 418, y: 528 },
  { x: 478, y: 582 },
  { x: 538, y: 632 },
  { x: 572, y: 662 },
];

export const WAYPOINT_STALL: readonly ScenePoint[] = [
  { x: 252, y: 372 },
  { x: 218, y: 408 },
  { x: 198, y: 432 },
];

/** Convert polyline waypoints → smooth-enough SVG path for rolling. */
export function pathThroughWaypoints(points: readonly ScenePoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const cx = (prev.x + curr.x) / 2;
    const cy = (prev.y + curr.y) / 2;
    d += ` Q ${prev.x} ${prev.y} ${cx} ${cy}`;
    if (i === points.length - 1) {
      d += ` T ${curr.x} ${curr.y}`;
    }
  }
  return d;
}
