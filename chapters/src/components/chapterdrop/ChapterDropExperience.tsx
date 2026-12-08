import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { labsLogo } from '../../lib/assets.ts';
import { PREVIEW_COLLECTIONS } from '../../data/collectionsPreview.ts';
import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import { discoveryPreviewEnabled } from '../../lib/config.ts';
import {
  DROP_CHECK_MS,
  DROP_COMPOSE_MS,
  DROP_INTRO_MS,
  lineupTilt,
  revealStepMs,
} from '../../lib/chapterDrop.ts';
import {
  type DiscoveryScenarioId,
  parseDiscoveryScenario,
  resolveCollectionOutcomes,
} from '../../lib/marbleEligibility.ts';
import { CommunityBall } from '../CommunityBall.tsx';
import { PortalDevFixture } from '../portal/PortalDevFixture.tsx';
import { scenarioLabel } from '../portal/DiscoveryResults.tsx';
import { publicAssetUrl } from '../../lib/assets.ts';

type Phase = 'checking' | 'intro' | 'revealing' | 'compose' | 'results' | 'error';

type Props = {
  active: boolean;
  collections?: PreviewCollection[];
  walletCount: number;
  reducedMotion: boolean;
  onEditWallets: () => void;
  onStartAgain: () => void;
};

function readScenario(): DiscoveryScenarioId {
  const params = new URLSearchParams(window.location.search);
  return parseDiscoveryScenario(params.get('discovery')) ?? parseDiscoveryScenario(params.get('marble')) ?? 'two';
}

export function ChapterDropExperience({
  active,
  collections = PREVIEW_COLLECTIONS,
  walletCount,
  reducedMotion,
  onEditWallets,
  onStartAgain,
}: Props) {
  const preview = discoveryPreviewEnabled();
  const [scenario, setScenario] = useState<DiscoveryScenarioId>(readScenario);
  const [phase, setPhase] = useState<Phase>('checking');
  const [revealIndex, setRevealIndex] = useState(-1);
  const timers = useRef<number[]>([]);

  const outcomes = useMemo(
    () => resolveCollectionOutcomes(collections, scenario, preview),
    [collections, scenario, preview],
  );

  const qualifying = useMemo(
    () => collections.filter((c) => outcomes[c.slug] === 'qualifying'),
    [collections, outcomes],
  );

  const allUnresolved = collections.every((c) => outcomes[c.slug] === 'unresolved');
  const providerError = preview && scenario === 'error';

  const clearTimers = useCallback(() => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  }, []);

  const finishToResults = useCallback(() => {
    clearTimers();
    setRevealIndex(qualifying.length - 1);
    setPhase('results');
  }, [clearTimers, qualifying.length]);

  const run = useCallback(() => {
    clearTimers();
    setRevealIndex(-1);

    if (providerError || (!preview && allUnresolved)) {
      setPhase('error');
      return;
    }
    if (reducedMotion) {
      setRevealIndex(qualifying.length - 1);
      setPhase('results');
      return;
    }

    setPhase('checking');
    timers.current.push(
      window.setTimeout(() => {
        setPhase('intro');
        timers.current.push(
          window.setTimeout(() => {
            if (qualifying.length === 0) {
              setPhase('results');
              return;
            }
            setPhase('revealing');
            setRevealIndex(0);
            const step = revealStepMs(qualifying.length);
            for (let i = 1; i < qualifying.length; i += 1) {
              timers.current.push(window.setTimeout(() => setRevealIndex(i), i * step));
            }
            const afterReveals = Math.max(0, qualifying.length - 1) * step + step * 0.85;
            timers.current.push(
              window.setTimeout(() => {
                setPhase('compose');
                timers.current.push(window.setTimeout(() => setPhase('results'), DROP_COMPOSE_MS));
              }, afterReveals),
            );
          }, DROP_INTRO_MS),
        );
      }, DROP_CHECK_MS),
    );
  }, [allUnresolved, clearTimers, preview, providerError, qualifying.length, reducedMotion]);

  useEffect(() => {
    if (!active) {
      clearTimers();
      setPhase('checking');
      setRevealIndex(-1);
      return undefined;
    }
    run();
    return clearTimers;
  }, [active, clearTimers, run]);

  function onScenarioChange(next: DiscoveryScenarioId) {
    setScenario(next);
    const url = new URL(window.location.href);
    url.searchParams.set('discovery', next);
    window.history.replaceState({}, '', url);
  }

  if (!active) return null;

  const revealed = qualifying.slice(0, Math.max(0, revealIndex + 1));
  const showPoster = phase === 'compose' || phase === 'results';
  const empty = qualifying.length === 0 && phase === 'results';
  const shareText = empty
    ? `Chapter preview — no qualifying communities this time.\n\nchapters.littleollielabs.com`
    : `My Little Ollie Chapter Lineup\n\n${qualifying.map((c) => c.displayName).join(' · ')}\n\n${qualifying.length} communities discovered.\n\nchapters.littleollielabs.com`;

  return (
    <section className={`ch-drop ch-drop--${phase}`} aria-live="polite">
      <div className="ch-drop__veil" aria-hidden="true" />

      <MotionStage phase={phase} empty={empty} revealed={revealed} all={collections} outcomes={outcomes} />

      <article
        className={`ch-drop__poster${showPoster ? ' ch-drop__poster--in' : ''}${phase === 'results' ? ' ch-drop__poster--final' : ''}`}
        aria-label={empty ? 'Chapter lineup empty' : 'Your chapter lineup'}
      >
        <header className="ch-drop__poster-head">
          <img className="ch-drop__logo" src={labsLogo} alt="" />
          <p className="ch-drop__eyebrow">Little Ollie Chapters</p>
        </header>

        {empty ? (
          <>
            <h2 className="ch-drop__title">No communities spotted this time</h2>
            <p className="ch-drop__lede">But your next chapter can still start here.</p>
            <div className="ch-drop__ghosts" aria-hidden="true">
              {collections.slice(0, 5).map((c) => (
                <img key={c.slug} src={publicAssetUrl(c.artworkRef)} alt="" />
              ))}
            </div>
          </>
        ) : (
          <>
            <h2 className="ch-drop__title">
              {phase === 'results' ? 'YOUR CHAPTER LINEUP' : "LOOK WHO'S COMING WITH YOU"}
            </h2>
            <p className="ch-drop__lede">Different worlds. One little adventure.</p>
            <ul className={`ch-drop__lineup ch-drop__lineup--count-${Math.min(qualifying.length, 5)}`}>
              {(phase === 'results' ? qualifying : revealed).map((collection, index) => (
                <li
                  key={collection.slug}
                  className="ch-drop__chip"
                  style={{
                    ['--ch-tilt' as string]: `${lineupTilt(collection.slug)}deg`,
                    ['--ch-i' as string]: index,
                  }}
                >
                  <CommunityBall
                    collection={collection}
                    size="center"
                    floating={false}
                    className="ch-drop__ball"
                  />
                  <span className="ch-drop__name">{collection.displayName}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {phase === 'results' ? (
          <footer className="ch-drop__footer">
            {!empty ? (
              <p className="ch-drop__stat">
                <strong>{qualifying.length}</strong>{' '}
                {qualifying.length === 1 ? 'COMMUNITY' : 'COMMUNITIES'} DISCOVERED
                {walletCount > 1 ? ` · ${walletCount} wallets` : ''}
              </p>
            ) : null}
            <p className="ch-drop__url">chapters.littleollielabs.com</p>
            {preview ? (
              <p className="ch-drop__preview">Preview only — not a confirmed allocation</p>
            ) : (
              <p className="ch-drop__preview ch-drop__preview--muted">Ownership scanning is not live on this build yet</p>
            )}
            {preview && scenarioLabel(scenario) ? (
              <p className="ch-drop__fixture">Development fixture: {scenarioLabel(scenario)}</p>
            ) : null}

            <div className="ch-drop__actions">
              <button type="button" className="ch-drop__cta" disabled>
                JOIN THE STORY
              </button>
              <div className="ch-drop__actions-row">
                <button type="button" className="ch-btn-ghost" onClick={onEditWallets}>
                  Edit wallets
                </button>
                <button type="button" className="ch-btn-primary" onClick={onStartAgain}>
                  Start again
                </button>
                <button
                  type="button"
                  className="ch-btn-ghost"
                  onClick={() => void navigator.clipboard?.writeText(shareText)}
                >
                  Copy share text
                </button>
              </div>
            </div>
          </footer>
        ) : null}
      </article>

      {phase === 'error' ? (
        <div className="ch-drop__error" role="alert">
          <h2>Couldn&apos;t check ownership</h2>
          <p>The service is unreachable right now. This isn&apos;t the same as having no communities.</p>
          <div className="ch-drop__actions-row">
            <button type="button" className="ch-btn-ghost" onClick={onEditWallets}>
              Edit wallets
            </button>
            <button type="button" className="ch-btn-primary" onClick={onStartAgain}>
              Start again
            </button>
          </div>
        </div>
      ) : null}

      {phase !== 'results' && phase !== 'error' ? (
        <button type="button" className="ch-drop__skip" onClick={finishToResults}>
          Skip reveal
        </button>
      ) : null}

      {preview ? <PortalDevFixture scenario={scenario} onChange={onScenarioChange} /> : null}
    </section>
  );
}

function MotionStage({
  phase,
  empty,
  revealed,
  all,
  outcomes,
}: {
  phase: Phase;
  empty: boolean;
  revealed: PreviewCollection[];
  all: PreviewCollection[];
  outcomes: Record<string, string>;
}) {
  const headline =
    phase === 'checking'
      ? 'Scanning your wallet'
      : phase === 'intro'
        ? 'The Chapter Drop'
        : phase === 'revealing' && revealed.length > 0
          ? revealed[revealed.length - 1]?.displayName ?? ''
          : phase === 'compose'
            ? 'Your lineup'
            : '';

  return (
    <div className="ch-drop__stage" aria-hidden={phase === 'results' || phase === 'error'}>
      <div className="ch-drop__halo" />
      {(phase === 'checking' || phase === 'intro' || phase === 'revealing') && headline ? (
        <p className={`ch-drop__kicker ch-drop__kicker--${phase}`}>{headline}</p>
      ) : null}

      <ul className="ch-drop__orbit">
        {all.map((collection, index) => {
          const outcome = outcomes[collection.slug] ?? 'non_qualifying';
          const isRevealed = revealed.some((c) => c.slug === collection.slug);
          const ghost = outcome !== 'qualifying';
          return (
            <li
              key={collection.slug}
              style={{ ['--ch-i' as string]: index }}
              className={[
                'ch-drop__orbit-item',
                ghost ? 'is-ghost' : '',
                isRevealed ? 'is-live' : '',
                phase === 'checking' ? 'is-scanning' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <CommunityBall collection={collection} size="adjacent" floating={false} className="ch-drop__orbit-ball" />
            </li>
          );
        })}
      </ul>

      {phase === 'revealing' && revealed.length > 0 && !empty ? (
        <MotionHero collection={revealed[revealed.length - 1]} index={revealed.length - 1} />
      ) : null}
    </div>
  );
}

function MotionHero({ collection, index }: { collection: PreviewCollection; index: number }) {
  return (
    <div
      className="ch-drop__hero"
      key={`${collection.slug}-${index}`}
      style={{ ['--ch-tilt' as string]: `${lineupTilt(collection.slug)}deg` }}
    >
      <span className="ch-drop__hero-ring" aria-hidden="true" />
      <CommunityBall collection={collection} size="center" floating={false} className="ch-drop__hero-ball" />
      <p className="ch-drop__hero-name">{collection.displayName}</p>
    </div>
  );
}