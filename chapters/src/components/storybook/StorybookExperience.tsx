import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BallFlight } from '../../lib/ballFlights.ts';
import { PREVIEW_COLLECTIONS } from '../../data/collectionsPreview.ts';
import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import { discoveryPreviewEnabled } from '../../lib/config.ts';
import {
  type DiscoveryScenarioId,
  parseDiscoveryScenario,
  resolveCollectionOutcomes,
} from '../../lib/marbleEligibility.ts';
import { preloadStorybookAssets, storybookAssetUrl } from '../../lib/storybookAssets.ts';
import { PortalDevFixture } from '../portal/PortalDevFixture.tsx';
import { scenarioLabel } from '../portal/DiscoveryResults.tsx';
import { PortalParticles } from '../portal/PortalParticles.tsx';
import { StorybookBook } from './StorybookBook.tsx';
import { StorybookFlyingBalls } from './StorybookFlyingBalls.tsx';
import { StorybookResultsPages } from './StorybookResultsPages.tsx';
import {
  STORYBOOK_TIMING_MS,
  type StorybookState,
  stateToCssSuffix,
  showEnergySwirl,
} from './storybookState.ts';

type Props = {
  active: boolean;
  flights: BallFlight[];
  collections?: PreviewCollection[];
  walletCount: number;
  reducedMotion: boolean;
  onEditWallets: () => void;
  onStartAgain: () => void;
};

function readScenario(): DiscoveryScenarioId {
  const params = new URLSearchParams(window.location.search);
  return (
    parseDiscoveryScenario(params.get('discovery')) ??
    parseDiscoveryScenario(params.get('marble')) ??
    'two'
  );
}

/** Maps storybook states to portal particle hook (subset). */
function particleStage(state: StorybookState): 'idle' | 'activate' | 'open' | 'orbit' | 'absorb' | 'reveal' | 'results' {
  switch (state) {
    case 'COMMUNITY_ORBIT':
      return 'orbit';
    case 'COMMUNITY_ABSORPTION':
      return 'absorb';
    case 'BOOK_OPENING':
    case 'COMMUNITY_REVEAL':
      return 'reveal';
    case 'BOOK_APPEARING':
      return 'open';
    case 'ACTIVATING':
      return 'activate';
    default:
      return 'idle';
  }
}

export function StorybookExperience({
  active,
  flights,
  collections = PREVIEW_COLLECTIONS,
  walletCount,
  reducedMotion,
  onEditWallets,
  onStartAgain,
}: Props) {
  const preview = discoveryPreviewEnabled();
  const [state, setState] = useState<StorybookState>('IDLE');
  const [scenario, setScenario] = useState<DiscoveryScenarioId>(readScenario);
  const [assetsReady, setAssetsReady] = useState(false);
  const timers = useRef<number[]>([]);
  const openingRef = useRef(false);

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

  const schedule = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  const goResults = useCallback(() => {
    clearTimers();
    setState('STORYBOOK_RESULTS');
  }, [clearTimers]);

  const goError = useCallback(() => {
    clearTimers();
    setState('ERROR');
  }, [clearTimers]);

  const runPrePortalSequence = useCallback(() => {
    clearTimers();
    if (providerError) {
      setState('ACTIVATING');
      schedule(() => goError(), STORYBOOK_TIMING_MS.activating);
      return;
    }

    if (reducedMotion) {
      setState('BOOK_READY');
      return;
    }

    setState('ACTIVATING');
    let t = 0;
    schedule(() => setState('BOOK_APPEARING'), (t += STORYBOOK_TIMING_MS.activating));
    schedule(() => setState('COMMUNITY_ORBIT'), (t += STORYBOOK_TIMING_MS.bookAppearing));
    schedule(() => setState('COMMUNITY_ABSORPTION'), (t += STORYBOOK_TIMING_MS.communityOrbit));
    schedule(() => setState('BOOK_READY'), (t += STORYBOOK_TIMING_MS.communityAbsorption));
  }, [clearTimers, goError, providerError, reducedMotion, schedule]);

  const openStory = useCallback(() => {
    if (openingRef.current) return;
    openingRef.current = true;
    clearTimers();

    if (reducedMotion) {
      goResults();
      return;
    }

    setState('BOOK_OPENING');
    schedule(() => setState('COMMUNITY_REVEAL'), STORYBOOK_TIMING_MS.bookOpening);
    const revealTotal =
      STORYBOOK_TIMING_MS.bookOpening +
      Math.max(STORYBOOK_TIMING_MS.revealSettle, qualifying.length * STORYBOOK_TIMING_MS.revealStagger);
    schedule(() => goResults(), revealTotal);
  }, [clearTimers, goResults, qualifying.length, reducedMotion, schedule]);

  useEffect(() => {
    if (!active) {
      clearTimers();
      setState('IDLE');
      openingRef.current = false;
      setAssetsReady(false);
      return undefined;
    }

    let cancelled = false;
    preloadStorybookAssets().then(() => {
      if (!cancelled) setAssetsReady(true);
    });

    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [active, clearTimers]);

  useEffect(() => {
    if (!active || !assetsReady) return undefined;
    runPrePortalSequence();
    return clearTimers;
  }, [active, assetsReady, clearTimers, runPrePortalSequence]);

  function onScenarioChange(next: DiscoveryScenarioId) {
    setScenario(next);
    const url = new URL(window.location.href);
    url.searchParams.set('discovery', next);
    window.history.replaceState({}, '', url);
  }

  if (!active) return null;

  const showScene = state !== 'IDLE';
  const showResults = state === 'STORYBOOK_RESULTS';
  const showBookCta = state === 'BOOK_READY';
  const animating =
    state !== 'IDLE' &&
    state !== 'BOOK_READY' &&
    state !== 'STORYBOOK_RESULTS' &&
    state !== 'ERROR';

  return (
    <section
      className={`ch-storybook ch-storybook--${stateToCssSuffix(state)}`}
      aria-live="polite"
    >
      <div className="ch-storybook__veil" aria-hidden="true" />

      {showScene && !showResults && state !== 'ERROR' ? (
        <header className="ch-storybook__headline">
          <p className="ch-storybook__headline-main">
            {state === 'BOOK_READY' ? (
              <>YOUR STORY IS WAITING&hellip;</>
            ) : (
              <>EVERY WALLET TELLS A <span className="ch-storybook__headline-accent">STORY</span>&hellip;</>
            )}
          </p>
        </header>
      ) : null}

      {state === 'ERROR' ? (
        <div className="ch-storybook__error" role="alert">
          <h2>Ownership check unavailable</h2>
          <p>We couldn&apos;t complete the preview ownership request. Your wallets are still saved.</p>
          <div className="ch-storybook__error-actions">
            <button type="button" className="ch-btn-ghost" onClick={onEditWallets}>
              Edit wallets
            </button>
            <button type="button" className="ch-btn-primary" onClick={onStartAgain}>
              Start again
            </button>
          </div>
        </div>
      ) : null}

      {showScene && !showResults && state !== 'ERROR' ? (
        <div className="ch-storybook__stage">
          <div className="ch-storybook__glow" aria-hidden="true" />

          {showEnergySwirl(state) ? (
            <img
              className={`ch-storybook__swirl${state === 'BOOK_READY' ? ' ch-storybook__swirl--soft' : ''}`}
              src={storybookAssetUrl('energySwirl')}
              alt=""
              draggable={false}
              decoding="sync"
            />
          ) : null}

          <StorybookFlyingBalls flights={flights} state={state} outcomes={outcomes} layer="back" />
          <StorybookBook state={state} opening={state === 'BOOK_OPENING'} />
          <StorybookFlyingBalls flights={flights} state={state} outcomes={outcomes} layer="front" />

          <PortalParticles stage={particleStage(state)} />

          <aside className="ch-storybook__cast" aria-hidden="true">
            <img
              className="ch-storybook__dad"
              src={storybookAssetUrl('dadPresenting')}
              alt=""
              decoding="sync"
            />
            <img
              className="ch-storybook__ollie"
              src={storybookAssetUrl('olliePresenting')}
              alt=""
              decoding="sync"
            />
          </aside>
        </div>
      ) : null}

      {showBookCta ? (
        <div className="ch-storybook__cta-wrap">
          <button type="button" className="ch-btn-primary ch-storybook__cta" onClick={openStory}>
            OPEN MY STORY
          </button>
        </div>
      ) : null}

      {showResults ? (
        <div className="ch-storybook__results">
          <div className="ch-storybook__results-book">
            <img
              className="ch-storybook__results-book-img"
              src={storybookAssetUrl('bookOpen')}
              alt=""
              decoding="sync"
            />
            <StorybookResultsPages
              qualifying={qualifying}
              walletCount={walletCount}
              providerError={providerError}
              previewFixtureLabel={preview ? scenarioLabel(scenario) : null}
              onEditWallets={onEditWallets}
              onStartAgain={onStartAgain}
            />
          </div>
        </div>
      ) : null}

      {animating || showBookCta ? (
        <button type="button" className="ch-storybook__skip" onClick={goResults}>
          Skip animation
        </button>
      ) : null}

      <button type="button" className="ch-storybook__sound" disabled title="Sound coming soon" aria-label="Sound (coming soon)">
        🔇
      </button>

      {preview ? <PortalDevFixture scenario={scenario} onChange={onScenarioChange} /> : null}
    </section>
  );
}