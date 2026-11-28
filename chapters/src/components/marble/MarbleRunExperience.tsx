import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { BallFlight } from '../CommunityDiscoveryTransition.tsx';
import { PREVIEW_COLLECTIONS } from '../../data/collectionsPreview.ts';
import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import { discoveryPreviewEnabled } from '../../lib/config.ts';
import {
  MARBLE_SCENARIO_OPTIONS,
  type MarbleScenarioId,
  parseMarbleScenario,
  resolveCollectionOutcomes,
} from '../../lib/marbleEligibility.ts';
import { MARBLE_RACE_DURATION_MS, MARBLE_RACE_STAGGER_MS } from '../../lib/marblePathGeometry.ts';
import { CommunityMarble } from './CommunityMarble.tsx';
import { MarbleMachine } from './MarbleMachine.tsx';
import { MarbleRunCopyPanel } from './MarbleRunCopyPanel.tsx';
import { MarbleRunResults } from './MarbleRunResults.tsx';

export type MarblePhase = 'activate' | 'assemble' | 'ready' | 'racing' | 'results';

type Props = {
  active: boolean;
  flights: BallFlight[];
  collections?: PreviewCollection[];
  walletCount: number;
  reducedMotion: boolean;
  onExit: () => void;
};

const TIMINGS = {
  activate: 520,
  assemble: 1300,
} as const;

export function MarbleRunExperience({
  active,
  flights,
  collections = PREVIEW_COLLECTIONS,
  walletCount,
  reducedMotion,
  onExit,
}: Props) {
  const preview = discoveryPreviewEnabled();
  const [phase, setPhase] = useState<MarblePhase>('activate');
  const [gateOpen, setGateOpen] = useState(false);
  const [scenario, setScenario] = useState<MarbleScenarioId>(() => {
    return parseMarbleScenario(new URLSearchParams(window.location.search).get('marble')) ?? 'two';
  });
  const timers = useRef<number[]>([]);

  const outcomes = useMemo(
    () => resolveCollectionOutcomes(collections, scenario, preview),
    [collections, scenario, preview],
  );

  const scenarioLabel = MARBLE_SCENARIO_OPTIONS.find((row) => row.id === scenario)?.label ?? null;

  const clearTimers = useCallback(() => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  useEffect(() => {
    if (!active) {
      clearTimers();
      setPhase('activate');
      setGateOpen(false);
      return undefined;
    }

    clearTimers();

    if (reducedMotion) {
      setPhase('results');
      return clearTimers;
    }

    setPhase('activate');
    schedule(() => setPhase('assemble'), TIMINGS.activate);
    schedule(() => setPhase('ready'), TIMINGS.activate + TIMINGS.assemble);

    return clearTimers;
  }, [active, clearTimers, reducedMotion, schedule]);

  useEffect(() => {
    if (phase !== 'racing') return undefined;
    const raceMs =
      MARBLE_RACE_DURATION_MS + (collections.length - 1) * MARBLE_RACE_STAGGER_MS + 500;
    schedule(() => setPhase('results'), raceMs);
    return clearTimers;
  }, [clearTimers, collections.length, phase, schedule]);

  function rollMarbles() {
    setGateOpen(true);
    setPhase('racing');
  }

  function skipToResults() {
    clearTimers();
    setGateOpen(true);
    setPhase('results');
  }

  function onScenarioChange(next: MarbleScenarioId) {
    setScenario(next);
    const url = new URL(window.location.href);
    url.searchParams.set('marble', next);
    window.history.replaceState({}, '', url);
  }

  if (!active) return null;

  const showTrack = phase !== 'activate';
  const showGateMarbles = phase === 'ready';

  return (
    <section className={`ch-marble-run ch-marble-run--${phase}`} aria-live="polite">
      <div className="ch-marble-run__backdrop" />

      <div className="ch-marble-run__activate-layer" aria-hidden={phase !== 'activate'}>
        {flights.map((flight, index) => (
          <div
            key={`${flight.collection.slug}-fly`}
            className="ch-marble-run__fly-ball"
            style={
              {
                '--ch-start-x': `${flight.startX}px`,
                '--ch-start-y': `${flight.startY}px`,
                '--ch-start-size': `${flight.size}px`,
                '--ch-marble-i': index,
              } as CSSProperties
            }
          >
            <CommunityMarble
              collection={flight.collection}
              outcome={outcomes[flight.collection.slug] ?? 'unresolved'}
              index={index}
              racing={false}
              size="gate"
              collections={collections}
            />
          </div>
        ))}
      </div>

      <div className="ch-marble-run__shell">
        {phase === 'results' ? (
          <MarbleRunResults
            collections={collections}
            outcomes={outcomes}
            walletCount={walletCount}
            previewScenarioLabel={preview ? scenarioLabel : null}
            scenario={scenario}
            onStartAgain={onExit}
          />
        ) : (
          <div className="ch-marble-run__layout">
            <MarbleRunCopyPanel
              phase={phase}
              preview={preview}
              scenario={scenario}
              onScenarioChange={onScenarioChange}
              onRoll={rollMarbles}
              showCta={phase === 'ready'}
            />

            {showTrack ? (
              <MarbleMachine
                assembled={phase !== 'assemble'}
                gateOpen={gateOpen}
                phaseRacing={phase === 'racing'}
                showGateMarbles={showGateMarbles}
                collections={collections}
                outcomes={outcomes}
                onSkip={skipToResults}
                showSkip={(phase === 'assemble' || phase === 'ready' || phase === 'racing') && !reducedMotion}
              />
            ) : (
              <div className="ch-marble-run__machine-placeholder" aria-hidden="true">
                <p>Loading the marble machine…</p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}