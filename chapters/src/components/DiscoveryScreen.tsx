import { discoveryPreviewEnabled } from '../lib/config.ts';
import { RainbowWord } from './RainbowWord.tsx';

type Props = {
  walletCount: number;
  onEdit: () => void;
};

export function DiscoveryScreen({ walletCount, onEdit }: Props) {
  const preview = discoveryPreviewEnabled();

  return (
    <section className="ch-discovery" aria-live="polite">
      {preview ? (
        <>
          <p className="ch-discovery__badge">Development preview</p>
          <h2 className="ch-section__title ch-section__title--upper">
            LET THE <RainbowWord text="ADVENTURE" /> BEGIN…
          </h2>
          <p>Dad and Ollie are getting things ready.</p>
          <p>
            This is a placeholder for our future interactive discovery experience. No blockchain scan has run.
            {walletCount > 1 ? ` (${walletCount} wallets noted for a future policy check.)` : null}
          </p>
        </>
      ) : (
        <>
          <h2 className="ch-section__title">
            Discovery is coming <RainbowWord text="soon" />
          </h2>
          <p>
            We&apos;re preparing the interactive experience. Your wallets were not checked on-chain and nothing was saved.
          </p>
        </>
      )}
      <button type="button" className="ch-btn-ghost" onClick={onEdit}>
        Edit wallets
      </button>
    </section>
  );
}