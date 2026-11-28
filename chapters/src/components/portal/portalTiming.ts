export type PortalStage = 'idle' | 'activate' | 'open' | 'orbit' | 'absorb' | 'reveal' | 'results';

export const PORTAL_TIMING_MS = {
  activate: 400,
  open: 600,
  orbit: 1000,
  absorb: 1000,
  reveal: 800,
} as const;

export function portalStageDelayMs(stage: Exclude<PortalStage, 'idle' | 'results'>): number {
  const order: Exclude<PortalStage, 'idle' | 'results'>[] = [
    'activate',
    'open',
    'orbit',
    'absorb',
    'reveal',
  ];
  let total = 0;
  for (const step of order) {
    if (step === stage) break;
    total += PORTAL_TIMING_MS[step];
  }
  return total;
}

export const PORTAL_TOTAL_MS =
  PORTAL_TIMING_MS.activate +
  PORTAL_TIMING_MS.open +
  PORTAL_TIMING_MS.orbit +
  PORTAL_TIMING_MS.absorb +
  PORTAL_TIMING_MS.reveal;