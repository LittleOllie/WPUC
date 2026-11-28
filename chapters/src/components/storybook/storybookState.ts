export type StorybookState =
  | 'IDLE'
  | 'ACTIVATING'
  | 'BOOK_APPEARING'
  | 'COMMUNITY_ORBIT'
  | 'COMMUNITY_ABSORPTION'
  | 'BOOK_READY'
  | 'BOOK_OPENING'
  | 'COMMUNITY_REVEAL'
  | 'STORYBOOK_RESULTS'
  | 'ERROR';

export const STORYBOOK_TIMING_MS = {
  activating: 400,
  bookAppearing: 550,
  communityOrbit: 1000,
  communityAbsorption: 1000,
  bookOpening: 1000,
  revealStagger: 320,
  revealSettle: 700,
} as const;

export function stateToCssSuffix(state: StorybookState): string {
  return state.toLowerCase().replace(/_/g, '-');
}

/** Maps storybook states → flying-ball animation phase (reuses portal motion patterns). */
export function ballMotionPhase(state: StorybookState): 'idle' | 'gather' | 'orbit' | 'absorb' | 'reveal' | null {
  switch (state) {
    case 'ACTIVATING':
    case 'BOOK_APPEARING':
      return 'gather';
    case 'COMMUNITY_ORBIT':
      return 'orbit';
    case 'COMMUNITY_ABSORPTION':
      return 'absorb';
    case 'COMMUNITY_REVEAL':
      return 'reveal';
    default:
      return null;
  }
}

export function showEnergySwirl(state: StorybookState): boolean {
  return (
    state === 'COMMUNITY_ORBIT' ||
    state === 'COMMUNITY_ABSORPTION' ||
    state === 'BOOK_READY' ||
    state === 'BOOK_OPENING'
  );
}

export function showClosedBook(state: StorybookState, openBookVisible: boolean): boolean {
  if (openBookVisible) return false;
  return (
    state === 'BOOK_APPEARING' ||
    state === 'COMMUNITY_ORBIT' ||
    state === 'COMMUNITY_ABSORPTION' ||
    state === 'BOOK_READY' ||
    state === 'BOOK_OPENING'
  );
}

export function showOpenBook(state: StorybookState): boolean {
  return state === 'COMMUNITY_REVEAL' || state === 'STORYBOOK_RESULTS';
}