import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { dadArt, ollieArt } from '../../lib/assets.ts';
import type { BallFlight } from '../../lib/ballFlights.ts';
import { PREVIEW_COLLECTIONS } from '../../data/collectionsPreview.ts';
import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import { discoveryPreviewEnabled } from '../../lib/config.ts';
import {
  type DiscoveryScenarioId,
  parseDiscoveryScenario,
  resolveCollectionOutcomes,
} from '../../lib/marbleEligibility.ts';
import { CommunityPortal } from './CommunityPortal.tsx';
import { DiscoveryResults, scenarioLabel } from './DiscoveryResults.tsx';
import { PortalDevFixture } from './PortalDevFixture.tsx';
import { PortalFlyingBalls } from './PortalFlyingBalls.tsx';
import { PortalParticles } from './PortalParticles.tsx';
import { PORTAL_TIMING_MS, PORTAL_TOTAL_MS, type PortalStage } from './portalTiming.ts';

type Props = {
  active: boolean;
  flights: BallFlight[];
  collections?: PreviewCollection[];
  walletCount: number;
  reducedMotion: boolean;
  onEditWallets: () => void;
  onStartAgain: () => void;
};

function readInitialScenario(): DiscoveryScenarioId {
  const params = new URLSearchParams(window.location.search);
  return (
    parseDiscoveryScenario(params.get('discovery')) ??
    parseDiscoveryScenario(params.get('marble')) ??
    'two'
  );
}

export function CommunityPortalExperience({
  active,
  flights,
  collections = PREVIEW_COLLECTIONS,
  walletCount,
  reducedMotion,
  onEditWallets,
  onStartAgain,
}: Props) {
  const preview = discoveryPreviewEnabled();
  const [stage, setStage] = useState<PortalStage>('idle');
  const [scenario, setScenario] = useState<DiscoveryScenarioId>(readInitialScenario);
  const timers = useRef<number[]>([]);

  const outcomes = useMemo(
    () => resolveCollectionOutcomes(collections, scenario, preview),
    [collections, scenario, preview],
  );

  const qualifying = useMemo(
    () => collections.filter((c) => outcomes[c.slug] === 'qualifying'),
    [collections, outcomes],
  );

  const providerError = preview && scenario === 'error';

  const clearTimers = useCallback(() => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  }, []);

  const schedule = useCallback(
    (fn: () => void, ms: number) => {
      timers.current.push(window.setTimeout(fn, ms));
    },
    [],
  );

  const jumpToResults = useCallback(() => {
    clearTimers();
    setStage('results');
  }, [clearTimers]);

  const runSequence = useCallback(() => {
    clearTimers();
    setStage('activate');
    if (reducedMotion) {
      setStage('results');
      return;
    }

    let t = 0;
    schedule(() => setStage('open'), (t += PORTAL_TIMING_MS.activate));
    schedule(() => setStage('orbit'), (t += PORTAL_TIMING_MS.open));
    schedule(() => setStage('absorb'), (t += PORTAL_TIMING_MS.orbit));
    schedule(() => setStage('reveal'), (t += PORTAL_TIMING_MS.absorb));
    schedule(() => setStage('results'), (t += PORTAL_TIMING_MS.reveal));
  }, [clearTimers, reducedMotion, schedule]);

  useEffect(() => {
    if (!active) {
      clearTimers();
      setStage('idle');
      return undefined;
    }

    runSequence();
    return clearTimers;
  }, [active, clearTimers, runSequence]);

  function onScenarioChange(next: DiscoveryScenarioId) {
    setScenario(next);
    const url = new URL(window.location.href);
    url.searchParams.set('discovery', next);
    url.searchParams.delete('marble');
    window.history.replaceState({}, '', url);
  }

  if (!active) return null;

  const animating = stage !== 'idle' && stage !== 'results';

  return (
    <section
      className={`ch-portal-experience ch-portal-experience--${stage}`}
      aria-live="polite"
      style={{ '--ch-portal-duration': `${PORTAL_TOTAL_MS}ms` } as CSSProperties}
    >
      <div className="ch-portal-experience__veil" aria-hidden="true" />

      {stage === 'results' ? (
        <div className="ch-portal-experience__results-shell">
          <DiscoveryResults
            collections={collections}
            qualifying={qualifying}
            walletCount={walletCount}
            scenario={scenario}
            previewScenarioLabel={preview ? scenarioLabel(scenario) : null}
            providerError={providerError}
            onEditWallets={onEditWallets}
            onStartAgain={onStartAgain}
          />
        </div>
      ) : (
        <>
          <CommunityPortal stage={stage} />
          <PortalParticles stage={stage} />
          <PortalFlyingBalls
            flights={flights}
            stage={stage}
            outcomes={outcomes}
            revealQualifyingOnly
          />

          <aside className="ch-portal-experience__cast" aria-hidden="true">
            <figure className="ch-portal-experience__character ch-portal-experience__character--dad">
              <img src={dadArt} alt="" decoding="async" />
              <p className="ch-portal-experience__bubble">Pretty sure this thing works…</p>
            </figure>
            <figure className="ch-portal-experience__character ch-portal-experience__character--ollie">
              <img src={ollieArt} alt="" decoding="async" />
              <p className="ch-portal-experience__bubble">Whoa! Look at that!</p>
            </figure>
          </aside>

          {animating ? (
            <p className="ch-portal-experience__sr" role="status">
              Opening the community portal…
            </p>
          ) : null}

          {animating ? (
            <button type="button" className="ch-portal-experience__skip" onClick={jumpToResults}>
              Skip animation
            </button>
          ) : null}
        </>
      )}

      {preview ? <PortalDevFixture scenario={scenario} onChange={onScenarioChange} /> : null}
    </section>
  );
}