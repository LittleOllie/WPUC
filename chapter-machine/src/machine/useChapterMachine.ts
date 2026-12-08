import { useCallback, useMemo, useReducer } from 'react';
import { countPotentialAllocations } from './allocation.ts';
import type { DevScenarioId, DispensedCapsule, MachineState } from './types.ts';
import { isValidEthereumAddress, normalizeWalletInput } from './validateWallet.ts';
import { simulateOwnershipScan } from './simulateScan.ts';

type Phase = MachineState;

type MachineData = {
  phase: Phase;
  wallet: string;
  validationMessage: string | null;
  errorMessage: string | null;
  capsules: DispensedCapsule[];
  dispensedCount: number;
  scanLocked: boolean;
  devScenario: DevScenarioId;
  skipAnimations: boolean;
};

type Action =
  | { type: 'set_wallet'; wallet: string }
  | { type: 'set_dev_scenario'; scenario: DevScenarioId }
  | { type: 'toggle_skip_animations' }
  | { type: 'pull_lever' }
  | { type: 'validation_failed'; message: string }
  | { type: 'scan_started' }
  | { type: 'scan_none' }
  | { type: 'scan_error'; message: string }
  | { type: 'start_dispense'; capsules: DispensedCapsule[] }
  | { type: 'dispense_next' }
  | { type: 'dispense_complete' }
  | { type: 'open_capsule'; id: string }
  | { type: 'reveal_all' }
  | { type: 'reset' };

const initial: MachineData = {
  phase: 'idle',
  wallet: '',
  validationMessage: null,
  errorMessage: null,
  capsules: [],
  dispensedCount: 0,
  scanLocked: false,
  devScenario: 'auto',
  skipAnimations: false,
};

function reducer(state: MachineData, action: Action): MachineData {
  switch (action.type) {
    case 'set_wallet':
      return { ...state, wallet: action.wallet, validationMessage: null, errorMessage: null };
    case 'set_dev_scenario':
      return { ...state, devScenario: action.scenario };
    case 'toggle_skip_animations':
      return { ...state, skipAnimations: !state.skipAnimations };
    case 'pull_lever':
      return { ...state, phase: 'validating', validationMessage: null, errorMessage: null };
    case 'validation_failed':
      return { ...state, phase: 'idle', validationMessage: action.message };
    case 'scan_started':
      return { ...state, phase: 'scanning', scanLocked: true, capsules: [], dispensedCount: 0 };
    case 'scan_none':
      return { ...state, phase: 'no_matches', scanLocked: true };
    case 'scan_error':
      return { ...state, phase: 'error', errorMessage: action.message, scanLocked: false };
    case 'start_dispense':
      return { ...state, phase: 'dispensing', capsules: action.capsules, dispensedCount: 0 };
    case 'dispense_next':
      return { ...state, dispensedCount: Math.min(state.dispensedCount + 1, state.capsules.length) };
    case 'dispense_complete':
      return { ...state, phase: 'revealing', dispensedCount: state.capsules.length };
    case 'open_capsule': {
      const capsules = state.capsules.map((row) => (row.id === action.id ? { ...row, opened: true } : row));
      const allOpen = capsules.every((row) => row.opened);
      return {
        ...state,
        capsules,
        phase: allOpen ? 'complete' : state.phase,
      };
    }
    case 'reveal_all': {
      const capsules = state.capsules.map((row) => ({ ...row, opened: true }));
      return { ...state, capsules, phase: 'complete' };
    }
    case 'reset':
      return { ...initial, wallet: state.wallet, devScenario: state.devScenario, skipAnimations: state.skipAnimations };
    default:
      return state;
  }
}

export function useChapterMachine() {
  const [state, dispatch] = useReducer(reducer, initial);

  const potentialAllocations = useMemo(
    () => countPotentialAllocations(state.capsules.map((row) => row.collection)),
    [state.capsules],
  );

  const communitiesFound = useMemo(() => {
    const groups = new Set<string>();
    for (const row of state.capsules) {
      groups.add(row.collection.communityGroup ?? row.collection.id);
    }
    return groups.size;
  }, [state.capsules]);

  const pullLever = useCallback(async () => {
    const wallet = normalizeWalletInput(state.wallet);
    dispatch({ type: 'pull_lever' });

    if (!isValidEthereumAddress(wallet)) {
      dispatch({
        type: 'validation_failed',
        message: 'Please enter a valid Ethereum wallet address (0x followed by 40 hexadecimal characters).',
      });
      return;
    }

    dispatch({ type: 'scan_started' });
    const result = await simulateOwnershipScan(wallet, state.devScenario);

    if (result.kind === 'error') {
      dispatch({ type: 'scan_error', message: result.message ?? 'The machine could not finish checking. Try again.' });
      return;
    }

    if (result.kind === 'none') {
      dispatch({ type: 'scan_none' });
      return;
    }

    const capsules: DispensedCapsule[] = result.collections.map((collection, index) => ({
      id: `${collection.id}-${index}`,
      collection,
      opened: false,
      dispensedAt: index,
    }));

    dispatch({ type: 'start_dispense', capsules });

    if (state.skipAnimations) {
      dispatch({ type: 'dispense_complete' });
      return;
    }

    for (let i = 0; i < capsules.length; i += 1) {
      await pause(550);
      dispatch({ type: 'dispense_next' });
    }
    await pause(400);
    dispatch({ type: 'dispense_complete' });
  }, [state.devScenario, state.skipAnimations, state.wallet]);

  return {
    ...state,
    potentialAllocations,
    communitiesFound,
    setWallet: (wallet: string) => dispatch({ type: 'set_wallet', wallet }),
    setDevScenario: (scenario: DevScenarioId) => dispatch({ type: 'set_dev_scenario', scenario }),
    toggleSkipAnimations: () => dispatch({ type: 'toggle_skip_animations' }),
    pullLever,
    openCapsule: (id: string) => dispatch({ type: 'open_capsule', id }),
    revealAll: () => dispatch({ type: 'reveal_all' }),
    tryAgain: () => dispatch({ type: 'reset' }),
  };
}

function pause(ms: number) {
  return new Promise<void>((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}