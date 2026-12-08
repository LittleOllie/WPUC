import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { dadArt, labsLogo, ollieArt } from '../../lib/assets.ts';
import { PREVIEW_COLLECTIONS } from '../../data/collectionsPreview.ts';
import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import { discoveryPreviewEnabled } from '../../lib/config.ts';
import {
  type DiscoveryScenarioId,
  parseDiscoveryScenario,
  resolveCollectionOutcomes,
} from '../../lib/marbleEligibility.ts';
import { callStepMs, responseCopy, stickerTilt } from '../../lib/rollCall.ts';
import { CommunityBall } from '../CommunityBall.tsx';
import { PortalDevFixture } from '../portal/PortalDevFixture.tsx';
import { scenarioLabel } from '../portal/DiscoveryResults.tsx';
import { StickerFlightOverlay, type FlightPlan } from './StickerFlightOverlay.tsx';

type Stage = 'intro' | 'calling' | 'sheet' | 'transform' | 'placing' | 'results' | 'error';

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

export function RollCallExperience({
  active,
  collections = PREVIEW_COLLECTIONS,
  walletCount,
  reducedMotion,
  onEditWallets,
  onStartAgain,
}: Props) {
  const preview = discoveryPreviewEnabled();
  const [scenario, setScenario] = useState<DiscoveryScenarioId>(readScenario);
  const [stage, setStage] = useState<Stage>('intro');
  const [callIndex, setCallIndex] = useState(-1);
  const [flightPlans, setFlightPlans] = useState<FlightPlan[]>([]);
  const [landedSlugs, setLandedSlugs] = useState<Set<string>>(new Set());
  const [flying, setFlying] = useState(false);
  const timers = useRef<number[]>([]);
  const rosterRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const slotRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const placingMeasured = useRef(false);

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

  const jumpToResults = useCallback(() => {
    clearTimers();
    setFlying(false);
    setFlightPlans([]);
    setCallIndex(collections.length);
    setLandedSlugs(new Set(qualifying.map((c) => c.slug)));
    setStage('results');
  }, [clearTimers, collections.length, qualifying]);

  const run = useCallback(() => {
    clearTimers();
    setLandedSlugs(new Set());
    setFlightPlans([]);
    setFlying(false);
    placingMeasured.current = false;

    if (providerError || (!preview && allUnresolved)) {
      setStage('error');
      return;
    }
    if (reducedMotion) {
      setCallIndex(collections.length);
      setLandedSlugs(new Set(qualifying.map((c) => c.slug)));
      setStage('results');
      return;
    }

    setStage('intro');
    setCallIndex(-1);
    const step = callStepMs(collections.length);
    timers.current.push(
      window.setTimeout(() => {
        setStage('calling');
        collections.forEach((_, index) => {
          timers.current.push(window.setTimeout(() => setCallIndex(index), index * step));
        });
        const afterCalls = collections.length * step + 320;
        timers.current.push(
          window.setTimeout(() => {
            if (qualifying.length === 0) {
              setStage('results');
              return;
            }
            setStage('sheet');
            timers.current.push(
              window.setTimeout(() => setStage('transform'), 380),
            );
            timers.current.push(
              window.setTimeout(() => setStage('placing'), 380 + 450),
            );
          }, afterCalls),
        );
      }, 420),
    );
  }, [allUnresolved, clearTimers, collections, preview, providerError, qualifying.length, reducedMotion]);

  useEffect(() => {
    if (!active) {
      clearTimers();
      setStage('intro');
      setCallIndex(-1);
      setFlying(false);
      setFlightPlans([]);
      setLandedSlugs(new Set());
      rosterRefs.current.clear();
      slotRefs.current.clear();
      return undefined;
    }
    run();
    return clearTimers;
  }, [active, clearTimers, run]);

  useLayoutEffect(() => {
    if (stage !== 'placing') {
      placingMeasured.current = false;
      return;
    }
    if (qualifying.length === 0) return;
    if (placingMeasured.current) return;
    placingMeasured.current = true;

    const plans: FlightPlan[] = [];
    qualifying.forEach((collection, index) => {
      const source = rosterRefs.current.get(collection.slug);
      const target = slotRefs.current.get(collection.slug);
      if (!source || !target) return;
      const badge = source.querySelector('.ch-roll__badge') as HTMLElement | null;
      const slotMark = target.querySelector('.ch-pack__slot-mark') as HTMLElement | null;
      const fromEl = badge ?? source;
      const toEl = slotMark ?? target;
      plans.push({
        collection,
        from: fromEl.getBoundingClientRect(),
        to: toEl.getBoundingClientRect(),
        index,
      });
    });

    if (plans.length === 0) {
      window.setTimeout(() => setStage('results'), 0);
      return;
    }

    setFlightPlans(plans);
    setFlying(true);
  }, [stage, qualifying]);

  const onLand = useCallback((slug: string) => {
    setLandedSlugs((prev) => new Set(prev).add(slug));
  }, []);

  const onFlightComplete = useCallback(() => {
    setFlying(false);
    timers.current.push(window.setTimeout(() => setStage('results'), 200));
  }, []);

  function onScenarioChange(next: DiscoveryScenarioId) {
    setScenario(next);
    const url = new URL(window.location.href);
    url.searchParams.set('discovery', next);
    window.history.replaceState({}, '', url);
  }

  if (!active) return null;

  const showSheet = stage === 'sheet' || stage === 'transform' || stage === 'placing' || stage === 'results';
  const showRoster = stage !== 'results';
  const transformStickers = stage === 'transform' || stage === 'placing' || flying;
  const hideSource = (slug: string, outcome: string) =>
    (stage === 'placing' && (flying || landedSlugs.has(slug)) && outcome === 'qualifying');

  const dadLine =
    stage === 'calling' && callIndex >= 0
      ? `${collections[callIndex]?.displayName ?? ''}?`
      : stage === 'placing' || stage === 'transform'
        ? "Let's make it official!"
        : stage === 'results'
          ? "That's the crew."
          : "Righto, let's see who's here!";
  const ollieLine =
    stage === 'sheet' || stage === 'transform' || stage === 'placing'
      ? "Let's make some stickers!"
      : 'Anyone coming on an adventure?';

  return (
    <section className={`ch-roll ch-roll--${stage}`} aria-live="polite">
      <div className="ch-roll__veil" />

      {stage !== 'results' && stage !== 'error' ? (
        <header className="ch-roll__head">
          <p className="ch-roll__kicker">The Great Little Ollie Roll Call</p>
          <h2 className="ch-roll__title">
            {stage === 'sheet' || stage === 'transform' || stage === 'placing'
              ? "LET'S MAKE IT OFFICIAL!"
              : 'ROLL CALL TIME!'}
          </h2>
          <p className="ch-roll__hand">Let&apos;s see who&apos;s coming along!</p>
        </header>
      ) : null}

      {stage === 'error' ? (
        <div className="ch-roll__error" role="alert">
          <h3>We couldn&apos;t check ownership yet</h3>
          <p>This isn&apos;t the same as having no communities. Try again in a moment.</p>
          <div className="ch-roll__actions">
            <button type="button" className="ch-btn-ghost" onClick={onEditWallets}>
              Edit wallets
            </button>
            <button type="button" className="ch-btn-primary" onClick={onStartAgain}>
              Start again
            </button>
          </div>
        </div>
      ) : (
        <>
          {showRoster ? (
            <div className="ch-roll__stage">
              <figure className="ch-roll__character ch-roll__character--dad">
                <img src={dadArt} alt="" />
                <p className="ch-roll__bubble">{dadLine}</p>
              </figure>

              <ul className="ch-roll__roster">
                {collections.map((collection, index) => {
                  const outcome = outcomes[collection.slug] ?? 'unresolved';
                  const called = callIndex >= index;
                  const activeCall = stage === 'calling' && callIndex === index;
                  const copy = called && activeCall ? responseCopy(outcome) : null;
                  const hidden = hideSource(collection.slug, outcome);
                  return (
                    <li
                      key={collection.slug}
                      ref={(el) => {
                        if (el) rosterRefs.current.set(collection.slug, el);
                        else rosterRefs.current.delete(collection.slug);
                      }}
                      className={[
                        'ch-roll__item',
                        activeCall ? 'is-active' : '',
                        called && outcome === 'qualifying' ? 'is-here' : '',
                        called && outcome === 'non_qualifying' ? 'is-quiet' : '',
                        called && outcome === 'unresolved' ? 'is-unknown' : '',
                        transformStickers && outcome === 'qualifying' ? 'is-sticker-ready' : '',
                        hidden ? 'is-source-hidden' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      style={
                        outcome === 'qualifying'
                          ? { ['--ch-tilt' as string]: `${stickerTilt(collection.slug)}deg` }
                          : undefined
                      }
                    >
                      <CommunityBall
                        collection={collection}
                        size="center"
                        floating={false}
                        className="ch-roll__badge"
                      />
                      <span className="ch-roll__name">{collection.displayName}</span>
                      {copy ? (
                        <span className={`ch-roll__reply ch-roll__reply--${outcome}`}>{copy}</span>
                      ) : null}
                      {called && outcome === 'qualifying' && !hidden ? (
                        <span className="ch-roll__tick" aria-hidden="true">
                          ✓
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>

              <figure className="ch-roll__character ch-roll__character--ollie">
                <img src={ollieArt} alt="" />
                <p className="ch-roll__bubble">{ollieLine}</p>
              </figure>
            </div>
          ) : null}

          {showSheet ? (
            <StickerSheet
              qualifying={qualifying}
              stage={stage}
              landedSlugs={landedSlugs}
              walletCount={walletCount}
              preview={preview}
              fixtureLabel={preview ? scenarioLabel(scenario) : null}
              slotRefs={slotRefs}
              onEditWallets={onEditWallets}
              onStartAgain={onStartAgain}
            />
          ) : null}

          <StickerFlightOverlay
            plans={flightPlans}
            running={flying}
            reducedMotion={reducedMotion}
            onComplete={onFlightComplete}
            onLand={onLand}
          />
        </>
      )}

      {stage !== 'results' && stage !== 'error' ? (
        <button type="button" className="ch-roll__skip" onClick={jumpToResults}>
          Skip animation
        </button>
      ) : null}

      {preview ? <PortalDevFixture scenario={scenario} onChange={onScenarioChange} /> : null}
    </section>
  );
}

function StickerSheet({
  qualifying,
  stage,
  landedSlugs,
  walletCount,
  preview,
  fixtureLabel,
  slotRefs,
  onEditWallets,
  onStartAgain,
}: {
  qualifying: PreviewCollection[];
  stage: Stage;
  landedSlugs: Set<string>;
  walletCount: number;
  preview: boolean;
  fixtureLabel: string | null;
  slotRefs: MutableRefObject<Map<string, HTMLLIElement>>;
  onEditWallets: () => void;
  onStartAgain: () => void;
}) {
  const empty = qualifying.length === 0;
  const showSummary = stage === 'results';
  const shareText = `Roll call complete!\n\nLook who's coming along for my Little Ollie adventure.\n\n${qualifying.length} communities discovered.\n\nEvery story has a beginning.\nchapters.littleollielabs.com`;

  return (
    <div className={`ch-pack ch-pack--${stage}${showSummary ? ' ch-pack--focused' : ''}`}>
      <article className="ch-pack__sheet" aria-label="Community sticker pack">
        <img className="ch-pack__logo" src={labsLogo} alt="" />
        <p className="ch-pack__brand">LITTLE OLLIE CHAPTERS</p>
        <h3 className="ch-pack__title">{empty ? 'NO STICKERS THIS TIME…' : "LOOK WHO'S COMING WITH ME!"}</h3>
        <p className="ch-pack__sub">{empty ? 'Your story is still being written.' : 'My community sticker pack.'}</p>
        {empty ? (
          <p className="ch-pack__empty">More communities may join the adventure in future.</p>
        ) : (
          <ul className="ch-pack__stickers">
            {qualifying.map((collection, index) => {
              const landed = landedSlugs.has(collection.slug);
              return (
                <li
                  key={collection.slug}
                  ref={(el) => {
                    if (el) slotRefs.current.set(collection.slug, el);
                    else slotRefs.current.delete(collection.slug);
                  }}
                  className={landed ? 'is-landed' : ''}
                  style={{
                    ['--ch-tilt' as string]: `${stickerTilt(collection.slug)}deg`,
                    ['--ch-i' as string]: index,
                  }}
                >
                  <div className="ch-pack__slot-mark">
                    {landed ? (
                      <CommunityBall
                        collection={collection}
                        size="adjacent"
                        floating={false}
                        className="ch-pack__sticker"
                      />
                    ) : null}
                  </div>
                  <span>{collection.displayName}</span>
                </li>
              );
            })}
          </ul>
        )}
        <p className={`ch-pack__count${showSummary ? ' ch-pack__count--pop' : ''}`}>
          <strong>{qualifying.length}</strong> {qualifying.length === 1 ? 'COMMUNITY' : 'COMMUNITIES'} DISCOVERED
          {walletCount > 1 ? ` · ${walletCount} wallets` : ''}
        </p>
        <p className="ch-pack__hand">Different worlds. One little adventure.</p>
        <p className="ch-pack__url">chapters.littleollielabs.com</p>
        {preview ? <p className="ch-pack__watermark">PREVIEW — not a confirmed allocation</p> : null}
      </article>

      {showSummary ? (
        <div className="ch-roll__summary">
          <h3>YOUR NEXT CHAPTER STARTS HERE.</h3>
          <p>
            You&apos;ve discovered <strong>{qualifying.length}</strong>{' '}
            {qualifying.length === 1 ? 'community' : 'communities'}.
          </p>
          {fixtureLabel ? <p className="ch-roll__fixture">Development fixture: {fixtureLabel}</p> : null}
          <p className="ch-roll__note">Registration is not open yet. This is not a confirmed Founder place.</p>
          <div className="ch-roll__actions">
            <button type="button" className="ch-roll__join" disabled>
              JOIN THE STORY
            </button>
            <button type="button" className="ch-btn-ghost" onClick={onEditWallets}>
              Edit wallets
            </button>
            <button type="button" className="ch-btn-primary" onClick={onStartAgain}>
              Start again
            </button>
            <button type="button" className="ch-btn-ghost" onClick={() => navigator.clipboard?.writeText(shareText)}>
              Copy share text
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}