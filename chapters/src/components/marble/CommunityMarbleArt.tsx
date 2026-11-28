import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import { publicAssetUrl } from '../../lib/assets.ts';
import { marbleRunAssetUrl, marbleShellForCollection } from '../../lib/marbleRunAssets.ts';
import { publicCollectionLogosEnabled } from '../../lib/config.ts';

type Props = {
  collection: PreviewCollection;
  collections: PreviewCollection[];
  /** Scene or UI pixel diameter */
  size: number;
  className?: string;
  showShadow?: boolean;
};

export function CommunityMarbleArt({
  collection,
  collections,
  size,
  className = '',
  showShadow = true,
}: Props) {
  const shell = marbleShellForCollection(collection, collections);
  const logoEnabled = publicCollectionLogosEnabled();
  const logoSize = Math.round(size * 0.48);

  return (
    <div
      className={['ch-marble-ball', className].filter(Boolean).join(' ')}
      style={{ width: size, height: size }}
      data-collection-slug={collection.slug}
      data-ch-ball
    >
      {showShadow ? <span className="ch-marble-ball__shadow" aria-hidden="true" /> : null}
      <img
        className="ch-marble-ball__shell"
        src={marbleRunAssetUrl(shell)}
        alt=""
        width={size}
        height={size}
        draggable={false}
      />
      {logoEnabled ? (
        <img
          className="ch-marble-ball__logo"
          src={publicAssetUrl(collection.artworkRef)}
          alt=""
          width={logoSize}
          height={logoSize}
          draggable={false}
        />
      ) : null}
    </div>
  );
}