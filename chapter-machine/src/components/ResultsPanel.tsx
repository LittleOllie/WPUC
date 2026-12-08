import type { CSSProperties } from 'react';
import { allocationSummaryLine } from '../machine/allocation.ts';
import type { DispensedCapsule, MachineState } from '../machine/types.ts';
import { ResultsReceipt } from './ResultsReceipt.tsx';

type Props = {
  phase: MachineState;
  capsules: DispensedCapsule[];
  communitiesFound: number;
  potentialAllocations: number;
  errorMessage: string | null;
  onRetry: () => void;
};

export function ResultsPanel({
  phase,
  capsules,
  communitiesFound,
  potentialAllocations,
  errorMessage,
  onRetry,
}: Props) {
  if (phase === 'error') {
    return (
      <section className="cm-results" aria-live="polite">
        <h2>The machine hiccupped</h2>
        <p className="cm-results__summary">{errorMessage}</p>
        <p className="cm-results__disclaimer">
          Errors are not proof of non-ownership. When live checks arrive, you will be able to retry safely.
        </p>
        <button type="button" className="cm-lever-btn" onClick={onRetry}>
          Try again
        </button>
      </section>
    );
  }

  if (phase === 'no_matches') {
    return (
      <section className="cm-results" aria-live="polite">
        <h2>No capsules this round</h2>
        <p className="cm-results__summary">
          Ollie could not find approved communities for this wallet in the <strong>simulated</strong> scan.
        </p>
        <p className="cm-results__disclaimer">
          New communities will appear as Little Ollie Chapters grows. This preview used fixture data only.
        </p>
        <button type="button" className="cm-text-btn" onClick={onRetry}>
          Scan another wallet
        </button>
      </section>
    );
  }

  if (phase !== 'complete') return null;

  return (
    <section className="cm-results" aria-live="polite">
      <h2>LOOK WHAT OLLIE FOUND!</h2>
      <p className="cm-results__summary">
        {allocationSummaryLine(communitiesFound, potentialAllocations)}
      </p>
      <p className="cm-results__disclaimer">
        Simulated preview: NFT ownership detected → potential eligibility only. No Founder place or confirmed allocation
        has been assigned.
      </p>
      <div className="cm-results__chips">
        {capsules.map((row) => (
          <span
            key={row.id}
            className="cm-chip"
            style={{ '--cm-chip-color': row.collection.displayColour } as CSSProperties}
          >
            {row.collection.displayName}
          </span>
        ))}
      </div>
      <div className="cm-results__next">
        <span className="cm-disabled-cta" title="Coming in a later phase">
          Verify wallet &amp; claim — coming soon
        </span>
        <button type="button" className="cm-text-btn" onClick={onRetry}>
          Run another scan
        </button>
      </div>
      <ResultsReceipt communities={communitiesFound} allocations={potentialAllocations} collections={capsules} />
    </section>
  );
}