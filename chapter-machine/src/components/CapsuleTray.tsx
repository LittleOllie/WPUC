import type { CSSProperties } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { DispensedCapsule, MachineState } from '../machine/types.ts';

type Props = {
  phase: MachineState;
  capsules: DispensedCapsule[];
  dispensedCount: number;
  onOpen: (id: string) => void;
  onRevealAll: () => void;
};

export function CapsuleTray({ phase, capsules, dispensedCount, onOpen, onRevealAll }: Props) {
  const reduceMotion = useReducedMotion();
  const visible = capsules.length > 0 && phase !== 'scanning' && phase !== 'validating';
  if (!visible) return null;

  const showRevealAll = phase === 'revealing' && capsules.some((row) => !row.opened);

  return (
    <section className="cm-capsule-tray" aria-label="Dispensed capsules">
      <h2>Your capsules</h2>
      <div className="cm-capsule-grid">
        {capsules.map((row, index) => {
          const dispensed = index < dispensedCount;
          if (!dispensed) return null;
          return (
            <CapsuleCard
              key={row.id}
              capsule={row}
              onOpen={() => onOpen(row.id)}
              reduceMotion={Boolean(reduceMotion)}
            />
          );
        })}
      </div>
      {showRevealAll ? (
        <div className="cm-secondary-actions">
          <button type="button" className="cm-text-btn" onClick={onRevealAll}>
            Reveal all capsules
          </button>
        </div>
      ) : null}
    </section>
  );
}

function CapsuleCard({
  capsule,
  onOpen,
  reduceMotion,
}: {
  capsule: DispensedCapsule;
  onOpen: () => void;
  reduceMotion: boolean;
}) {
  const open = capsule.opened;
  return (
    <motion.button
      type="button"
      className={`cm-capsule-card${open ? ' cm-capsule-card--open' : ''}`}
      style={{ '--cm-capsule-color': capsule.collection.displayColour } as CSSProperties}
      disabled={open}
      onClick={onOpen}
      initial={reduceMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={open ? undefined : { scale: 0.98 }}
      aria-label={open ? `${capsule.collection.displayName} revealed` : `Open ${capsule.collection.displayName} capsule`}
    >
      <div className="cm-capsule-card__shell" aria-hidden />
      <div className="cm-capsule-card__label">{open ? capsule.collection.displayName : 'Mystery capsule'}</div>
      <div className="cm-capsule-card__status">
        {open ? 'NFT ownership detected (simulated)' : 'Tap to open'}
      </div>
      {open ? (
        <div className="cm-ticket" role="presentation">
          <strong>{capsule.collection.displayName}</strong>
          <span>Community ticket — potential eligibility only</span>
        </div>
      ) : null}
    </motion.button>
  );
}