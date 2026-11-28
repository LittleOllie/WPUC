import type { CSSProperties } from 'react';
import type { BallFlight } from '../../lib/ballFlights.ts';
import type { EligibilityOutcome } from '../../lib/marbleEligibility.ts';
import { CommunityBall } from '../CommunityBall.tsx';
import type { PortalStage } from './portalTiming.ts';

type Props = {
  flights: BallFlight[];
  stage: PortalStage;
  outcomes: Record<string, EligibilityOutcome>;
  revealQualifyingOnly: boolean;
};

function ballSizePx(flight: BallFlight, stage: PortalStage): number {
  const base = flight.size || 64;
  if (stage === 'absorb') return Math.max(36, base * 0.55);
  if (stage === 'reveal') return Math.max(52, base * 0.85);
  if (stage === 'orbit' || stage === 'open') return Math.max(48, base * 0.78);
  return base;
}

export function PortalFlyingBalls({ flights, stage, outcomes, revealQualifyingOnly }: Props) {
  if (stage === 'idle' || stage === 'results') return null;

  const qualifyingFlights = flights.filter(
    (flight) => outcomes[flight.collection.slug] === 'qualifying',
  );

  return (
    <div className={`ch-portal-balls ch-portal-balls--${stage}`} aria-hidden="true">
      {flights.map((flight, index) => {
        const outcome = outcomes[flight.collection.slug] ?? 'non_qualifying';
        const qualifying = outcome === 'qualifying';
        const hiddenInReveal = stage === 'reveal' && revealQualifyingOnly && !qualifying;
        const revealIndex = qualifyingFlights.findIndex((row) => row.collection.slug === flight.collection.slug);

        if (hiddenInReveal) return null;

        const sizePx = ballSizePx(flight, stage);
        const layoutIndex = stage === 'reveal' && qualifying ? revealIndex : index;
        const layoutCount = stage === 'reveal' && revealQualifyingOnly ? qualifyingFlights.length : flights.length;

        return (
          <div
            key={flight.collection.slug}
            className={[
              'ch-portal-ball',
              `ch-portal-ball--${stage}`,
              qualifying ? 'ch-portal-ball--qualifying' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            style={
              {
                '--ch-ball-i': layoutIndex,
                '--ch-ball-n': layoutCount,
                '--ch-from-x': `${flight.startX}px`,
                '--ch-from-y': `${flight.startY}px`,
                '--ch-ball-size': `${sizePx}px`,
              } as CSSProperties
            }
            data-collection-slug={flight.collection.slug}
          >
            <CommunityBall
              collection={flight.collection}
              size="center"
              floating={false}
              className="ch-portal-ball__orb"
            />
          </div>
        );
      })}
    </div>
  );
}