import type { CSSProperties } from 'react';
import type { BallFlight } from '../../lib/ballFlights.ts';
import type { EligibilityOutcome } from '../../lib/marbleEligibility.ts';
import { CommunityBall } from '../CommunityBall.tsx';
import type { StorybookState } from './storybookState.ts';
import { ballMotionPhase } from './storybookState.ts';

type Props = {
  flights: BallFlight[];
  state: StorybookState;
  outcomes: Record<string, EligibilityOutcome>;
  layer: 'back' | 'front';
};

function sizePx(flight: BallFlight, phase: string): number {
  const base = flight.size || 64;
  if (phase === 'absorb') return Math.max(34, base * 0.52);
  if (phase === 'reveal') return Math.max(50, base * 0.88);
  if (phase === 'orbit' || phase === 'gather') return Math.max(46, base * 0.76);
  return base;
}

export function StorybookFlyingBalls({ flights, state, outcomes, layer }: Props) {
  const phase = ballMotionPhase(state);
  if (!phase) return null;

  const qualifyingFlights = flights.filter(
    (flight) => outcomes[flight.collection.slug] === 'qualifying',
  );

  return (
    <div
      className={[`ch-storybook-balls`, `ch-storybook-balls--${phase}`, `ch-storybook-balls--${layer}`]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
    >
      {flights.map((flight, index) => {
        const outcome = outcomes[flight.collection.slug] ?? 'non_qualifying';
        const qualifying = outcome === 'qualifying';
        const isBack = index % 2 === 0;
        if (layer === 'back' && !isBack) return null;
        if (layer === 'front' && isBack) return null;

        if (phase === 'reveal' && !qualifying) return null;

        const revealIndex = qualifyingFlights.findIndex((row) => row.collection.slug === flight.collection.slug);
        const layoutIndex = phase === 'reveal' ? revealIndex : index;
        const layoutCount = phase === 'reveal' ? qualifyingFlights.length : flights.length;

        return (
          <div
            key={flight.collection.slug}
            className={[
              'ch-storybook-ball',
              qualifying ? 'ch-storybook-ball--qualifying' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            style={
              {
                '--ch-ball-i': layoutIndex,
                '--ch-ball-n': layoutCount,
                '--ch-from-x': `${flight.startX}px`,
                '--ch-from-y': `${flight.startY}px`,
                '--ch-ball-size': `${sizePx(flight, phase)}px`,
                '--ch-ball-depth': layer === 'back' ? 0.88 : 1,
              } as CSSProperties
            }
            data-collection-slug={flight.collection.slug}
          >
            <CommunityBall
              collection={flight.collection}
              size="center"
              floating={false}
              className="ch-storybook-ball__orb"
            />
          </div>
        );
      })}
    </div>
  );
}