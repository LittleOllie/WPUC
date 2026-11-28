import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { captureBallFlights, type BallFlight } from '../lib/ballFlights.ts';
import { PREVIEW_COLLECTIONS } from '../data/collectionsPreview.ts';
import type { PreviewCollection } from '../data/collectionsPreview.ts';
import { CommunityBall } from './CommunityBall.tsx';

export type { BallFlight };
export { captureBallFlights };

type Phase = 'idle' | 'activate' | 'takeoff' | 'juggle' | 'burst';

type Props = {
  active: boolean;
  collections?: PreviewCollection[];
  flights: BallFlight[];
  onComplete: () => void;
  onSkip?: () => void;
};

const TIMINGS = {
  activate: 280,
  takeoff: 520,
  juggle: 1500,
  burst: 420,
} as const;

export function CommunityDiscoveryTransition({
  active,
  collections = PREVIEW_COLLECTIONS,
  flights,
  onComplete,
  onSkip,
}: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [balls, setBalls] = useState<BallFlight[]>([]);
  const timers = useRef<number[]>([]);
  const completedRef = useRef(false);

  const clearTimers = useCallback(() => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  }, []);

  const finish = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    clearTimers();
    setPhase('idle');
    setBalls([]);
    onComplete();
  }, [clearTimers, onComplete]);

  const skip = useCallback(() => {
    clearTimers();
    finish();
    onSkip?.();
  }, [clearTimers, finish, onSkip]);

  useEffect(() => {
    if (!active) {
      completedRef.current = false;
      setPhase('idle');
      setBalls([]);
      return undefined;
    }

    completedRef.current = false;
    const captured =
      flights.length > 0
        ? flights
        : captureBallFlights([], collections);

    setBalls(captured);
    setPhase('activate');

    const schedule = (fn: () => void, ms: number) => {
      timers.current.push(window.setTimeout(fn, ms));
    };

    schedule(() => setPhase('takeoff'), TIMINGS.activate);
    schedule(() => setPhase('juggle'), TIMINGS.activate + TIMINGS.takeoff);
    schedule(() => setPhase('burst'), TIMINGS.activate + TIMINGS.takeoff + TIMINGS.juggle);
    schedule(() => finish(), TIMINGS.activate + TIMINGS.takeoff + TIMINGS.juggle + TIMINGS.burst);

    return clearTimers;
  }, [active, clearTimers, collections, finish, flights]);

  if (!active || phase === 'idle') return null;

  return (
    <section className={`ch-transition ch-transition--${phase}`} aria-live="polite" aria-busy="true">
      <div className="ch-transition__backdrop" />
      <p className="ch-transition__line">
        {phase === 'juggle' || phase === 'burst' ? "Let's see who you roll with…" : null}
      </p>
      <button type="button" className="ch-transition__skip" onClick={skip}>
        Skip animation
      </button>
      <ul className="ch-transition__balls" aria-hidden="true">
        {balls.map((ball, index) => (
          <li
            key={`${ball.collection.slug}-${index}`}
            className="ch-transition__ball"
            style={
              {
                '--ch-start-x': `${ball.startX}px`,
                '--ch-start-y': `${ball.startY}px`,
                '--ch-start-size': `${ball.size}px`,
                '--ch-juggle-i': index,
              } as CSSProperties
            }
          >
            <CommunityBall collection={ball.collection} size="center" floating={false} />
          </li>
        ))}
      </ul>
      <div className="ch-transition__burst" aria-hidden="true">
        {['✦', '✧', '★', '✦', '✧'].map((mark, index) => (
          <span key={index} style={{ '--ch-spark-i': index } as CSSProperties}>
            {mark}
          </span>
        ))}
      </div>
    </section>
  );
}