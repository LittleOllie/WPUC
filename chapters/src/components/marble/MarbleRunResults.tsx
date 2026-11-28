import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import type { EligibilityOutcome, MarbleScenarioId } from '../../lib/marbleEligibility.ts';
import { discoveryPreviewEnabled } from '../../lib/config.ts';
import { CommunityMarble } from './CommunityMarble.tsx';
import { RainbowWord } from '../RainbowWord.tsx';

type Props = {
  collections: PreviewCollection[];
  outcomes: Record<string, EligibilityOutcome>;
  walletCount: number;
  previewScenarioLabel: string | null;
  scenario: MarbleScenarioId;
  onStartAgain: () => void;
};

export function MarbleRunResults({
  collections,
  outcomes,
  walletCount,
  previewScenarioLabel,
  scenario,
  onStartAgain,
}: Props) {
  const preview = discoveryPreviewEnabled();
  const qualifying = collections.filter((row) => outcomes[row.slug] === 'qualifying');
  const providerError = preview && scenario === 'error';

  return (
    <section className="ch-marble-results">
      <header className="ch-marble-results__header">
        <p className="ch-marble-results__eyebrow">Here&apos;s what we found</p>
        <h2 className="ch-marble-results__title">
          LOOK WHAT <RainbowWord text="MADE" /> IT!
        </h2>
      </header>

      {preview ? (
        <p className="ch-marble-results__badge">Development preview — simulated ownership only</p>
      ) : (
        <p className="ch-marble-results__badge ch-marble-results__badge--muted">
          Ownership checking is not live yet
        </p>
      )}

      {providerError ? (
        <p className="ch-marble-results__lead">
          We couldn&apos;t resolve ownership right now. Nothing was saved. Please try again later.
        </p>
      ) : qualifying.length === 0 && !preview ? (
        <p className="ch-marble-results__lead">
          Eligibility scanning is unavailable in production. Your wallets were not checked on-chain.
        </p>
      ) : qualifying.length === 0 ? (
        <div className="ch-marble-results__empty">
          <p className="ch-marble-results__lead">No qualifying communities in this preview run.</p>
          <p className="ch-marble-results__hint">Try another wallet or switch the development fixture.</p>
        </div>
      ) : (
        <>
          <p className="ch-marble-results__lead">
            <strong>{qualifying.length}</strong> qualifying{' '}
            {qualifying.length === 1 ? 'community' : 'communities'}
            {walletCount > 1 ? ` across ${walletCount} wallets` : ''}.
          </p>
          <ul className="ch-marble-results__grid">
            {qualifying.map((collection, index) => (
              <li key={collection.slug}>
                <CommunityMarble
                  collection={collection}
                  outcome="qualifying"
                  index={index}
                  racing={false}
                  size="result"
                  collections={collections}
                />
                <span>{collection.displayName}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {previewScenarioLabel ? (
        <p className="ch-marble-results__fixture">Fixture: {previewScenarioLabel}</p>
      ) : null}

      {qualifying.length > 0 && preview ? (
        <p className="ch-marble-results__alloc">
          Preview allocation estimate: {qualifying.length} — not a confirmed Founder place
        </p>
      ) : null}

      <button type="button" className="ch-marble-results__claim" disabled aria-disabled="true">
        CLAIM MY ALLOCATIONS (coming soon)
      </button>

      <button type="button" className="ch-btn-primary ch-marble-results__again" onClick={onStartAgain}>
        Start again
      </button>
      <button type="button" className="ch-btn-ghost" onClick={onStartAgain}>
        Edit wallets
      </button>
    </section>
  );
}