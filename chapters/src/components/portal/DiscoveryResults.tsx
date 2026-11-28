import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import { discoveryPreviewEnabled } from '../../lib/config.ts';
import type { DiscoveryScenarioId } from '../../lib/marbleEligibility.ts';
import { DISCOVERY_SCENARIO_OPTIONS } from '../../lib/marbleEligibility.ts';
import { CommunityBall } from '../CommunityBall.tsx';
import { RainbowWord } from '../RainbowWord.tsx';

type Props = {
  collections: PreviewCollection[];
  qualifying: PreviewCollection[];
  walletCount: number;
  scenario: DiscoveryScenarioId;
  previewScenarioLabel: string | null;
  providerError: boolean;
  onEditWallets: () => void;
  onStartAgain: () => void;
};

export function DiscoveryResults({
  qualifying,
  walletCount,
  previewScenarioLabel,
  providerError,
  onEditWallets,
  onStartAgain,
}: Props) {
  const preview = discoveryPreviewEnabled();

  return (
    <section className="ch-discovery-results" aria-live="polite">
      <p className="ch-discovery-results__eyebrow">Little Ollie Chapters</p>
      <h2 className="ch-discovery-results__title">
        LOOK WHO <RainbowWord text="CAME THROUGH!" />
      </h2>

      {preview ? (
        <p className="ch-discovery-results__badge">Development preview — simulated ownership only</p>
      ) : (
        <p className="ch-discovery-results__badge ch-discovery-results__badge--muted">
          Ownership scanning is not live on this build yet.
        </p>
      )}

      {providerError ? (
        <div className="ch-discovery-results__empty">
          <p className="ch-discovery-results__lead">
            We couldn&apos;t reach the ownership service just now. Your wallets are saved — try again
            in a moment.
          </p>
          <p className="ch-discovery-results__hint">This is a separate issue from having zero qualifying communities.</p>
        </div>
      ) : qualifying.length === 0 ? (
        <div className="ch-discovery-results__empty">
          <p className="ch-discovery-results__lead">
            No qualifying communities showed up in this preview — but the portal still had fun looking.
          </p>
          <p className="ch-discovery-results__hint">
            Try another wallet, or switch the development fixture when preview mode is on.
          </p>
        </div>
      ) : (
        <>
          <p className="ch-discovery-results__lead">
            <strong>{qualifying.length}</strong>{' '}
            {qualifying.length === 1 ? 'community' : 'communities'}
            {walletCount > 1 ? ` across ${walletCount} wallets` : ''}.
          </p>
          <ul className="ch-discovery-results__grid">
            {qualifying.map((collection) => (
              <li key={collection.slug}>
                <CommunityBall
                  collection={collection}
                  size="center"
                  floating={false}
                  className="ch-discovery-results__ball"
                />
                <span>{collection.displayName}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {preview && previewScenarioLabel ? (
        <p className="ch-discovery-results__fixture">Fixture: {previewScenarioLabel}</p>
      ) : null}

      {qualifying.length > 0 && preview ? (
        <p className="ch-discovery-results__alloc">
          Preview allocation estimate: {qualifying.length} — not a confirmed Founder place
        </p>
      ) : null}

      <button type="button" className="ch-discovery-results__claim" disabled aria-disabled="true">
        CLAIM MY ALLOCATIONS
      </button>

      <div className="ch-discovery-results__actions">
        <button type="button" className="ch-btn-ghost" onClick={onEditWallets}>
          Edit wallets
        </button>
        <button type="button" className="ch-btn-primary ch-discovery-results__again" onClick={onStartAgain}>
          Start again
        </button>
      </div>
    </section>
  );
}

export function scenarioLabel(id: DiscoveryScenarioId): string | null {
  return DISCOVERY_SCENARIO_OPTIONS.find((row) => row.id === id)?.label ?? null;
}