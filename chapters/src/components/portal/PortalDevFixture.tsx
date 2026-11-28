import type { DiscoveryScenarioId } from '../../lib/marbleEligibility.ts';
import { DISCOVERY_SCENARIO_OPTIONS } from '../../lib/marbleEligibility.ts';

type Props = {
  scenario: DiscoveryScenarioId;
  onChange: (id: DiscoveryScenarioId) => void;
};

export function PortalDevFixture({ scenario, onChange }: Props) {
  return (
    <label className="ch-portal-fixture" htmlFor="ch-portal-fixture-select">
      <span>Dev fixture</span>
      <select
        id="ch-portal-fixture-select"
        value={scenario}
        onChange={(event) => onChange(event.target.value as DiscoveryScenarioId)}
      >
        {DISCOVERY_SCENARIO_OPTIONS.map((row) => (
          <option key={row.id} value={row.id}>
            {row.label}
          </option>
        ))}
      </select>
    </label>
  );
}