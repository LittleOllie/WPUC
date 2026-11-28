import { useId } from 'react';
import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import { publicAssetUrl } from '../../lib/assets.ts';
import { marbleRunAssetUrl, marbleShellForCollection } from '../../lib/marbleRunAssets.ts';
import { publicCollectionLogosEnabled } from '../../lib/config.ts';

type Props = {
  collection: PreviewCollection;
  collections: PreviewCollection[];
  size: number;
  x: number;
  y: number;
  rotate?: number;
  scale?: number;
};

export function MarbleSvgMarble({
  collection,
  collections,
  size,
  x,
  y,
  rotate = 0,
  scale = 1,
}: Props) {
  const clipId = useId().replace(/:/g, '');
  const shell = marbleRunAssetUrl(marbleShellForCollection(collection, collections));
  const logoEnabled = publicCollectionLogosEnabled();
  const logoSize = size * 0.48;
  const half = size / 2;

  return (
    <g
      transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale}) translate(${-half} ${-half})`}
      data-collection-slug={collection.slug}
      data-ch-ball
    >
      <ellipse cx={half} cy={size * 0.92} rx={size * 0.34} ry={size * 0.08} fill="rgba(17,17,17,0.2)" />
      <image href={shell} width={size} height={size} preserveAspectRatio="xMidYMid meet" />
      {logoEnabled ? (
        <>
          <defs>
            <clipPath id={clipId}>
              <circle cx={half} cy={half} r={logoSize / 2} />
            </clipPath>
          </defs>
          <image
            href={publicAssetUrl(collection.artworkRef)}
            x={half - logoSize / 2}
            y={half - logoSize / 2}
            width={logoSize}
            height={logoSize}
            clipPath={`url(#${clipId})`}
            preserveAspectRatio="xMidYMid slice"
          />
        </>
      ) : null}
    </g>
  );
}