import type { CSSProperties } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { MachineState } from '../machine/types.ts';
import { PREVIEW_COLLECTIONS } from '../machine/collections.ts';

type Props = {
  phase: MachineState;
  bubbleColors?: string[];
};

const idleCapsules = Object.values(PREVIEW_COLLECTIONS).map((row) => row.displayColour);

export function ChapterMachineVisual({ phase, bubbleColors = idleCapsules }: Props) {
  const reduceMotion = useReducedMotion();
  const active = phase === 'scanning' || phase === 'dispensing';
  const leverActive = phase === 'scanning' || phase === 'dispensing' || phase === 'revealing';

  return (
    <div className="cm-machine-wrap" aria-hidden="true">
      <motion.div
        className="cm-machine"
        animate={active && !reduceMotion ? { rotate: [0, -1.2, 1.2, -0.8, 0] } : { rotate: 0 }}
        transition={active && !reduceMotion ? { repeat: Infinity, duration: 0.55 } : { duration: 0.2 }}
      >
        <div className="cm-machine__layer cm-machine__shell" />
        <div className="cm-machine__layer cm-machine__window">
          <div className="cm-machine__capsule-field">
            {(bubbleColors.length ? bubbleColors : idleCapsules).map((color, index) => (
              <motion.span
                key={`${color}-${index}`}
                className="cm-capsule-dot"
                style={{ '--cm-capsule-color': color } as CSSProperties}
                animate={
                  active && !reduceMotion
                    ? { y: [0, -6, 0, 5, 0], x: [0, index % 2 ? 3 : -3, 0] }
                    : { y: [0, -2, 0] }
                }
                transition={
                  active && !reduceMotion
                    ? { repeat: Infinity, duration: 0.8 + index * 0.05, delay: index * 0.03 }
                    : { repeat: Infinity, duration: 2.4, delay: index * 0.12 }
                }
              />
            ))}
          </div>
        </div>
        <div className="cm-machine__layer cm-machine__lights">
          {['var(--cm-mint)', 'var(--cm-yellow)', 'var(--cm-pink)', 'var(--cm-sky)', 'var(--cm-lavender)'].map((color, i) => (
            <motion.span
              key={color}
              className="cm-light"
              style={{ background: color, color }}
              animate={
                active && !reduceMotion
                  ? { opacity: [1, 0.35, 1], scale: [1, 1.2, 1] }
                  : { opacity: [0.65, 1, 0.65] }
              }
              transition={{ repeat: Infinity, duration: active ? 0.35 : 1.6, delay: i * 0.08 }}
            />
          ))}
        </div>
        <div className="cm-machine__layer cm-machine__chute" />
        <motion.div
          className="cm-machine__layer cm-machine__lever cm-machine__slot-art"
          aria-hidden
          animate={leverActive && !reduceMotion ? { rotate: [0, 28, -6, 0] } : { rotate: 0 }}
          transition={{ duration: leverActive ? 0.75 : 0.2 }}
        />
        <div className="cm-machine__characters cm-machine__slot-art" title="Dad artwork slot" />
      </motion.div>
      <p className="cm-state-label">{stateLabel(phase)}</p>
    </div>
  );
}

function stateLabel(phase: MachineState): string {
  switch (phase) {
    case 'idle':
      return 'Ready';
    case 'validating':
      return 'Checking address';
    case 'scanning':
      return 'Scanning wallet';
    case 'dispensing':
      return 'Dispensing capsules';
    case 'revealing':
      return 'Open your capsules';
    case 'complete':
      return 'Discovery complete';
    case 'no_matches':
      return 'No matches this time';
    case 'error':
      return 'Try again';
    default:
      return phase;
  }
}