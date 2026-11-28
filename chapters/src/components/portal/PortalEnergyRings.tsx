type Props = {
  stage: string;
};

export function PortalEnergyRings({ stage }: Props) {
  const active = stage !== 'idle' && stage !== 'results';

  return (
    <div className={`ch-portal-rings${active ? ' ch-portal-rings--live' : ''}`} aria-hidden="true">
      <span className="ch-portal-rings__ring ch-portal-rings__ring--1" />
      <span className="ch-portal-rings__ring ch-portal-rings__ring--2" />
      <span className="ch-portal-rings__ring ch-portal-rings__ring--3" />
      <span className="ch-portal-rings__ring ch-portal-rings__ring--4" />
      <span className="ch-portal-rings__spark ch-portal-rings__spark--1">✦</span>
      <span className="ch-portal-rings__spark ch-portal-rings__spark--2">✦</span>
      <span className="ch-portal-rings__spark ch-portal-rings__spark--3">★</span>
    </div>
  );
}