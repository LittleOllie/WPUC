/** Logical scene size — paths and sprite coords share this space (workshop-machine proportions). */
export const MARBLE_SCENE = { width: 720, height: 900 } as const;

export type SpriteLayer = 'back' | 'mid' | 'marbles' | 'front' | 'fx';

export type SpritePlacement = {
  id: string;
  file: string;
  x: number;
  y: number;
  /** Display width in scene units; height follows asset aspect ratio. */
  w: number;
  z: number;
  layer: SpriteLayer;
  rotate?: number;
  flipX?: boolean;
  /** Stagger index for assemble-in animation */
  assemble?: number;
  mechanical?: 'spinner' | 'seesaw' | 'diverter' | 'gate' | 'roller';
};

/** First marble centre — matches WAYPOINT_TRUNK[0] in marblePathWaypoints.ts */
export const MARBLE_GATE_QUEUE = {
  x: 88,
  y: 148,
  gap: 34,
  size: 38,
} as const;

/** Native aspect from asset-manifest where relevant (w/h). */
const ASPECT: Record<string, number> = {
  'sprites/banner.png': 348 / 127,
  'sprites/funnel.png': 379 / 340,
  'sprites/launch-gate.png': 312 / 234,
  'sprites/ramp-up.png': 455 / 179,
  'sprites/ramp-s-bend.png': 354 / 162,
  'sprites/ramp-supported.png': 370 / 196,
  'sprites/spinner-wheel.png': 316 / 299,
  'sprites/pipe-u.png': 246 / 277,
  'sprites/ramp-turn.png': 235 / 204,
  'sprites/seesaw.png': 362 / 200,
  'sprites/star-roller.png': 363 / 155,
  'sprites/tunnel.png': 331 / 184,
  'sprites/diverter.png': 312 / 165,
  'sprites/ramp-down.png': 390 / 163,
  'sprites/spring-bumper.png': 186 / 206,
  'sprites/trapdoor.png': 307 / 188,
  'sprites/golden-tray.png': 458 / 229,
  'sprites/side-basket.png': 322 / 176,
  'sprites/barrier-gate.png': 329 / 228,
  'sprites/wood-sign.png': 172 / 97,
  'sprites/sign-plate.png': 211 / 110,
};

export function spriteHeight(file: string, width: number): number {
  const aspect = ASPECT[file] ?? 1;
  return width / aspect;
}

export const MACHINE_SPRITES: SpritePlacement[] = [
  { id: 'banner', file: 'sprites/banner.png', x: 186, y: 4, w: 348, z: 2, layer: 'back', assemble: 0 },
  { id: 'wood-sign', file: 'sprites/wood-sign.png', x: 8, y: 620, w: 120, z: 2, layer: 'back', assemble: 1 },
  { id: 'sign-plate', file: 'sprites/sign-plate.png', x: 568, y: 72, w: 130, z: 2, layer: 'back', assemble: 1 },
  { id: 'funnel', file: 'sprites/funnel.png', x: 12, y: 78, w: 210, z: 3, layer: 'back', assemble: 2 },
  { id: 'ramp-up', file: 'sprites/ramp-up.png', x: 36, y: 198, w: 252, z: 3, layer: 'back', assemble: 3 },
  { id: 'ramp-s-bend', file: 'sprites/ramp-s-bend.png', x: 198, y: 252, w: 228, z: 3, layer: 'back', assemble: 4 },
  { id: 'ramp-supported', file: 'sprites/ramp-supported.png', x: 372, y: 228, w: 198, z: 3, layer: 'back', assemble: 5 },
  { id: 'ramp-turn', file: 'sprites/ramp-turn.png', x: 318, y: 338, w: 148, z: 3, layer: 'back', assemble: 6 },
  { id: 'pipe-u', file: 'sprites/pipe-u.png', x: 498, y: 312, w: 124, z: 3, layer: 'back', assemble: 6 },
  { id: 'ramp-down', file: 'sprites/ramp-down.png', x: 188, y: 532, w: 236, z: 3, layer: 'back', assemble: 8 },
  { id: 'golden-tray', file: 'sprites/golden-tray.png', x: 131, y: 668, w: 458, z: 4, layer: 'back', assemble: 9 },
  {
    id: 'launch-gate',
    file: 'sprites/launch-gate.png',
    x: 34,
    y: 112,
    w: 168,
    z: 8,
    layer: 'mid',
    assemble: 7,
    mechanical: 'gate',
  },
  {
    id: 'spinner-wheel',
    file: 'sprites/spinner-wheel.png',
    x: 528,
    y: 198,
    w: 132,
    z: 8,
    layer: 'mid',
    assemble: 7,
    mechanical: 'spinner',
  },
  {
    id: 'seesaw',
    file: 'sprites/seesaw.png',
    x: 168,
    y: 392,
    w: 204,
    z: 8,
    layer: 'mid',
    assemble: 7,
    mechanical: 'seesaw',
  },
  {
    id: 'star-roller',
    file: 'sprites/star-roller.png',
    x: 392,
    y: 412,
    w: 176,
    z: 8,
    layer: 'mid',
    assemble: 7,
    mechanical: 'roller',
  },
  {
    id: 'diverter',
    file: 'sprites/diverter.png',
    x: 432,
    y: 492,
    w: 148,
    z: 9,
    layer: 'mid',
    assemble: 8,
    mechanical: 'diverter',
  },
  {
    id: 'side-basket',
    file: 'sprites/side-basket.png',
    x: 508,
    y: 608,
    w: 188,
    z: 9,
    layer: 'mid',
    assemble: 9,
  },
  {
    id: 'spring-bumper',
    file: 'sprites/spring-bumper.png',
    x: 108,
    y: 508,
    w: 86,
    z: 9,
    layer: 'mid',
    assemble: 8,
  },
  { id: 'trapdoor', file: 'sprites/trapdoor.png', x: 488, y: 548, w: 118, z: 9, layer: 'mid', assemble: 8 },
  {
    id: 'tunnel',
    file: 'sprites/tunnel.png',
    x: 228,
    y: 468,
    w: 204,
    z: 22,
    layer: 'front',
    assemble: 10,
  },
  {
    id: 'barrier-gate',
    file: 'sprites/barrier-gate.png',
    x: 448,
    y: 468,
    w: 128,
    z: 24,
    layer: 'front',
    assemble: 10,
  },
];

export function spritesByLayer(layer: SpriteLayer): SpritePlacement[] {
  return MACHINE_SPRITES.filter((row) => row.layer === layer).sort((a, b) => a.z - b.z);
}