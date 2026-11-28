import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import { discoveryPreviewEnabled } from '../../lib/config.ts';
import { CommunityBall } from '../CommunityBall.tsx';

type Props = {
  qualifying: PreviewCollection[];
  walletCount: number;
  providerError: boolean;
  previewFixtureLabel: string | null;
  onEditWallets: () => void;
  onStartAgain: () => void;
};

export function StorybookResultsPages({
  qualifying,
  walletCount,
  providerError,
  previewFixtureLabel,
  onEditWallets,
  onStartAgain,
}: Props) {
  const preview = discoveryPreviewEnabled();
  const empty = !providerError && qualifying.length === 0;

  return (
    <div className="ch-storybook-pages" role="region" aria-labelledby="ch-storybook-results-heading">
      <div className="ch-storybook-pages__col ch-storybook-pages__col--left">
        <h3 className="ch-storybook-pages__heading">YOUR STORY SO FAR</h3>
        {providerError ? (
          <p className="ch-storybook-pages__copy">
            We couldn&apos;t reach the ownership service. Try again shortly — this isn&apos;t the same as
            having zero communities.
          </p>
        ) : empty ? (
          <p className="ch-storybook-pages__copy ch-storybook-pages__copy--hand">
            YOUR STORY IS STILL BEING WRITTEN.
          </p>
        ) : (
          <>
            <p className="ch-storybook-pages__count">
              <strong>{qualifying.length}</strong>{' '}
              {qualifying.length === 1 ? 'community' : 'communities'}
              {walletCount > 1 ? ` across ${walletCount} wallets` : ''}
            </p>
            <ul className="ch-storybook-pages__collections">
              {qualifying.map((collection) => (
                <li key={collection.slug}>
                  <CommunityBall collection={collection} size="adjacent" floating={false} className="ch-storybook-pages__ball" />
                  <span>{collection.displayName}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="ch-storybook-pages__col ch-storybook-pages__col--right">
        <h3 className="ch-storybook-pages__heading">YOUR NEXT CHAPTER</h3>
        {empty && !providerError ? (
          <p className="ch-storybook-pages__copy">
            More communities and Chapters may join the story soon. You can edit your wallets or start
            again anytime.
          </p>
        ) : (
          <p className="ch-storybook-pages__copy">
            Different worlds.
            <br />
            One little adventure.
            <br />
            <em>Your next Chapter awaits.</em>
          </p>
        )}
        {preview && qualifying.length > 0 ? (
          <p className="ch-storybook-pages__preview">
            Preview allocation estimate: {qualifying.length} — not a confirmed Founder place
          </p>
        ) : null}
        {previewFixtureLabel ? (
          <p className="ch-storybook-pages__fixture">Fixture: {previewFixtureLabel}</p>
        ) : null}
      </div>

      <div className="ch-storybook-pages__actions">
        <button type="button" className="ch-storybook-pages__claim" disabled aria-disabled="true">
          {preview ? 'CLAIM MY ALLOCATIONS' : 'JOIN THE STORY'}
        </button>
        <button type="button" className="ch-btn-ghost" onClick={onEditWallets}>
          Edit wallets
        </button>
        <button type="button" className="ch-btn-primary" onClick={onStartAgain}>
          Start again
        </button>
      </div>

      <p id="ch-storybook-results-heading" className="ch-storybook-pages__sr">
        Storybook results
      </p>
    </div>
  );
}