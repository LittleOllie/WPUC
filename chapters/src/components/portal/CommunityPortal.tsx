import { PortalEnergyRings } from './PortalEnergyRings.tsx';
import type { PortalStage } from './portalTiming.ts';

type Props = {
  stage: PortalStage;
};

export function CommunityPortal({ stage }: Props) {
  const visible = stage !== 'idle' && stage !== 'results';
  const bursting = stage === 'reveal';

  return (
    <div
      className={[
        'ch-portal',
        visible ? 'ch-portal--visible' : '',
        `ch-portal--${stage}`,
        bursting ? 'ch-portal--burst' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
    >
      <p className="ch-portal__halo ch-portal__halo--outer" />
      <p className="ch-portal__halo ch-portal__halo--mid" />
      <PortalEnergyRings stage={stage} />
      <div className="ch-portal__vortex">
        <div className="ch-portal__core" />
        <div className="ch-portal__iris" />
      </div>
    </div>
  );
}