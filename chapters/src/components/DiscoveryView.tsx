import { dadArt, ollieArt } from '../lib/assets.ts';
import { discoveryPreviewEnabled } from '../lib/config.ts';
import { RainbowWord } from './RainbowWord.tsx';

type Props = {
  walletCount: number;
  onEdit: () => void;
};

export function DiscoveryView({ walletCount, onEdit }: Props) {
  const preview = discoveryPreviewEnabled();

  return (
    <section className="ch-discovery-view" aria-live="polite">
      <span className="ch-character ch-character--dad ch-discovery-view__dad">
        <img src={dadArt} alt="" decoding="async" />
      </span>
      <span className="ch-character ch-character--ollie ch-discovery-view__ollie">
        <img src={ollieArt} alt="" decoding="async" />
      </span>

      <div className="ch-discovery-view__panel">
        {preview ? (
          <>
            <p className="ch-discovery__badge">Development preview</p>
            <h2 className="ch-section__title ch-section__title--upper">
              LET THE <RainbowWord text="ADVENTURE" /> BEGIN…
            </h2>
            <p className="ch-discovery-view__lead">What will Ollie discover?</p>
            <p>
              Dad and Ollie are getting things ready. This is a placeholder for our future interactive
              discovery experience. No blockchain scan has run.
              {walletCount > 1 ? ` (${walletCount} wallets noted for a future policy check.)` : null}
            </p>
            <p className="ch-discovery-view__future">
              Mystery capsules, collection reveals, and registration flows will appear here when ownership
              checking is live.
            </p>
          </>
        ) : (
          <>
            <h2 className="ch-section__title">
              Discovery is coming <RainbowWord text="soon" />
            </h2>
            <p className="ch-discovery-view__lead">What will Ollie discover?</p>
            <p>
              We&apos;re preparing the interactive experience. Your wallets were not checked on-chain and
              nothing was saved.
            </p>
          </>
        )}
        <button type="button" className="ch-btn-ghost" onClick={onEdit}>
          Edit wallets
        </button>
      </div>
    </section>
  );
}