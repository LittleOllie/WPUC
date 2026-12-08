import type { DevScenarioId } from '../machine/types.ts';
import { previewFixturesEnabled } from '../machine/simulateScan.ts';

type Props = {
  scenario: DevScenarioId;
  onScenario: (scenario: DevScenarioId) => void;
  skipAnimations: boolean;
  onToggleSkip: () => void;
};

const OPTIONS: Array<{ id: DevScenarioId; label: string }> = [
  { id: 'auto', label: 'Auto (wallet checksum)' },
  { id: 'none', label: '0 collections' },
  { id: 'one', label: '1 collection' },
  { id: 'two', label: '2 collections' },
  { id: 'three', label: '3 collections' },
  { id: 'four', label: '4 collections' },
  { id: 'invalid', label: 'Invalid address' },
  { id: 'provider_error', label: 'Provider error' },
];

export function DevScenarioPanel({ scenario, onScenario, skipAnimations, onToggleSkip }: Props) {
  if (!import.meta.env.DEV || !previewFixturesEnabled()) return null;

  return (
    <div className="cm-dev-panel">
      <strong>Developer fixtures</strong> — simulated only.
      <label>
        Scenario
        <select value={scenario} onChange={(event) => onScenario(event.target.value as DevScenarioId)}>
          {OPTIONS.map((row) => (
            <option key={row.id} value={row.id}>
              {row.label}
            </option>
          ))}
        </select>
      </label>
      <p className="cm-wallet-hint">
        Wallet tail shortcuts: …0000 none · …0001–0004 counts · …dead error · …eeee invalid
      </p>
      <button type="button" className="cm-text-btn" onClick={onToggleSkip}>
        {skipAnimations ? 'Animations on' : 'Skip animations'}
      </button>
    </div>
  );
}