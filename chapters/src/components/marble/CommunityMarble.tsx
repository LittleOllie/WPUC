import type { CSSProperties } from 'react';
import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import { PREVIEW_COLLECTIONS } from '../../data/collectionsPreview.ts';
import type { EligibilityOutcome } from '../../lib/marbleEligibility.ts';
import { CommunityMarbleArt } from './CommunityMarbleArt.tsx';

type Props = {
  collection: PreviewCollection;
  outcome: EligibilityOutcome;
  index: number;
  racing: boolean;
  size?: 'gate' | 'run' | 'result';
  className?: string;
  collections?: PreviewCollection[];
};

const SIZE_PX: Record<NonNullable<Props['size']>, number> = {
  gate: 40,
  run: 44,
  result: 72,
};

export function CommunityMarble({
  collection,
  outcome,
  index,
  racing,
  size = 'run',
  className = '',
  collections = PREVIEW_COLLECTIONS,
}: Props) {
  const px = SIZE_PX[size];

  return (
    <div
      className={[
        'ch-marble-token',
        racing ? 'ch-marble-token--racing-legacy' : '',
        `ch-marble-token--${outcome}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--ch-marble-i': index } as CSSProperties}
      data-collection-slug={collection.slug}
      data-ch-ball
      aria-hidden={racing ? true : undefined}
    >
      <CommunityMarbleArt collection={collection} collections={collections} size={px} />
    </div>
  );
}