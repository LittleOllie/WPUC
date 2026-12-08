/** Per-logo reveal pause (ms). Adjust in one place for pacing. */
export function revealStepMs(count: number): number {
  if (count <= 1) return 780;
  if (count <= 3) return 820;
  if (count <= 6) return 680;
  return 520;
}

export const DROP_CHECK_MS = 1100;
export const DROP_INTRO_MS = 700;
export const DROP_COMPOSE_MS = 550;

export function lineupTilt(slug: string): number {
  let hash = 0;
  for (let i = 0; i < slug.length; i += 1) {
    hash = (hash * 31 + slug.charCodeAt(i)) % 13;
  }
  return (hash - 6) * 1.1;
}