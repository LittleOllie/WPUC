import type { DispensedCapsule } from '../machine/types.ts';

type Props = {
  communities: number;
  allocations: number;
  collections: DispensedCapsule[];
};

/** Shareable-ready layout — export/X integration deferred. */
export function ResultsReceipt({ communities, allocations, collections }: Props) {
  return (
    <aside className="cm-receipt" aria-label="Shareable results preview">
      <h3>LOOK WHAT I FOUND!</h3>
      <p>
        {communities} communit{communities === 1 ? 'y' : 'ies'} · {allocations} potential allocation
        {allocations === 1 ? '' : 's'} (preview)
      </p>
      <div className="cm-results__chips">
        {collections.map((row) => (
          <span
            key={`stamp-${row.id}`}
            className="cm-chip"
            style={{ '--cm-chip-color': row.collection.displayColour } as React.CSSProperties}
          >
            {row.collection.displayName}
          </span>
        ))}
      </div>
      <p className="cm-results__disclaimer">chapters.littleollielabs.com · Little Ollie Chapters</p>
    </aside>
  );
}