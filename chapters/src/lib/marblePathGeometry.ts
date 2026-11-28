import type { EligibilityOutcome } from './marbleEligibility.ts';
import { MARBLE_SCENE } from './marbleSceneLayout.ts';
import {
  WAYPOINT_STALL,
  WAYPOINT_TO_BASKET,
  WAYPOINT_TO_TRAY,
  WAYPOINT_TRUNK,
  pathThroughWaypoints,
} from './marblePathWaypoints.ts';

export const MARBLE_PATH_QUALIFYING = pathThroughWaypoints([...WAYPOINT_TRUNK, ...WAYPOINT_TO_TRAY]);

export const MARBLE_PATH_DIVERT = pathThroughWaypoints([...WAYPOINT_TRUNK, ...WAYPOINT_TO_BASKET]);

export const MARBLE_PATH_STALL = pathThroughWaypoints([...WAYPOINT_TRUNK.slice(0, 6), ...WAYPOINT_STALL]);

export const MARBLE_PATH_START = WAYPOINT_TRUNK[0];

export function pathForOutcome(outcome: EligibilityOutcome): string {
  switch (outcome) {
    case 'qualifying':
      return MARBLE_PATH_QUALIFYING;
    case 'non_qualifying':
      return MARBLE_PATH_DIVERT;
    default:
      return MARBLE_PATH_STALL;
  }
}

/** Dev overlay: draw track centreline on the same SVG as sprites. */
export const MARBLE_DEBUG_PATHS = [
  { id: 'qualifying', d: MARBLE_PATH_QUALIFYING, stroke: '#2aa84a' },
  { id: 'divert', d: MARBLE_PATH_DIVERT, stroke: '#e04f88' },
  { id: 'stall', d: MARBLE_PATH_STALL, stroke: '#888' },
] as const;

export const MARBLE_RACE_DURATION_MS = 5800;
export const MARBLE_RACE_STAGGER_MS = 460;

export const MARBLE_PATH_VIEWBOX = `0 0 ${MARBLE_SCENE.width} ${MARBLE_SCENE.height}`;