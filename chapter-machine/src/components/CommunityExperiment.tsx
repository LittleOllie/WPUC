import type { CSSProperties } from 'react';
import { PREVIEW_COLLECTIONS } from '../machine/collections.ts';

export function CommunityExperiment() {
  return (
    <section className="cm-section" id="community">
      <h2>The Community Experiment</h2>
      <p>
        Placeholder lab vessels for future registration stats — each approved collection fills its own coloured vessel as
        eligible wallets complete signup. <strong>Preview visuals only</strong> — scans do not update counters.
      </p>
      <div className="cm-lab-vessels" aria-label="Synthetic participation preview">
        {Object.values(PREVIEW_COLLECTIONS).map((row, index) => (
          <div key={row.id} className="cm-vessel">
            <div className="cm-vessel__jar">
              <div
                className="cm-vessel__fill"
                style={{
                  '--cm-vessel-color': row.displayColour,
                  '--cm-fill': `${22 + index * 14}%`,
                } as CSSProperties}
              />
            </div>
            <span>{row.displayName}</span>
          </div>
        ))}
      </div>
    </section>
  );
}