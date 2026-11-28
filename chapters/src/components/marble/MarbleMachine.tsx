import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import type { EligibilityOutcome } from '../../lib/marbleEligibility.ts';
import { dadArt, ollieArt } from '../../lib/assets.ts';
import { MarbleArtBoard } from './MarbleArtBoard.tsx';

type Props = {
  assembled: boolean;
  gateOpen: boolean;
  phaseRacing: boolean;
  showGateMarbles: boolean;
  collections: PreviewCollection[];
  outcomes: Record<string, EligibilityOutcome>;
  onSkip?: () => void;
  showSkip: boolean;
};

export function MarbleMachine({
  assembled,
  gateOpen,
  phaseRacing,
  showGateMarbles,
  collections,
  outcomes,
  onSkip,
  showSkip,
}: Props) {
  return (
    <div className="ch-marble-machine">
      <figure className="ch-marble-machine__frame">
        <MarbleArtBoard
          assembled={assembled}
          gateOpen={gateOpen}
          phaseRacing={phaseRacing}
          showGateMarbles={showGateMarbles}
          collections={collections}
          outcomes={outcomes}
        />
      </figure>

      <div className="ch-marble-machine__crew" aria-hidden="true">
        <figure className="ch-marble-machine__crew-member">
          <img src={dadArt} alt="" decoding="async" />
          <figcaption>Proud builder</figcaption>
        </figure>
        <figure className="ch-marble-machine__crew-member">
          <img src={ollieArt} alt="" decoding="async" />
          <figcaption>Ready to roll</figcaption>
        </figure>
      </div>

      {showSkip && onSkip ? (
        <button type="button" className="ch-marble-machine__skip" onClick={onSkip}>
          Skip animation
        </button>
      ) : null}
    </div>
  );
}