import type { CSSProperties, ReactNode } from 'react';
import type { PreviewCollection } from '../data/collectionsPreview.ts';
import { publicAssetUrl } from '../lib/assets.ts';
import type { CarouselOffset } from '../lib/carousel.ts';
import { slotRole } from '../lib/carousel.ts';

export type CommunityBallProps = {
  collection: PreviewCollection;
  offset?: CarouselOffset;
  size?: 'outer' | 'adjacent' | 'center';
  floating?: boolean;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
  style?: CSSProperties;
  tabIndex?: number;
};

export function CommunityBall({
  collection,
  offset,
  size,
  floating = true,
  selected = false,
  onClick,
  className = '',
  style,
  tabIndex,
}: CommunityBallProps) {
  const role = size ?? (offset !== undefined ? slotRole(offset) : 'center');

  const inner: ReactNode = (
    <>
      <img
        className="ch-community-ball__art"
        src={publicAssetUrl(collection.artworkRef)}
        alt=""
        width={96}
        height={96}
        decoding="async"
        draggable={false}
      />
      <span className="ch-community-ball__glass" aria-hidden="true" />
    </>
  );

  const classes = [
    'ch-community-ball',
    `ch-community-ball--${role}`,
    floating ? 'ch-community-ball--float' : '',
    selected ? 'is-selected' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const shared = {
    className: classes,
    style,
    'data-ch-ball': true,
    'data-collection-slug': collection.slug,
  };

  if (onClick) {
    return (
      <button
        type="button"
        {...shared}
        onClick={onClick}
        tabIndex={tabIndex ?? 0}
        aria-label={`Show ${collection.displayName}`}
        aria-current={selected ? 'true' : undefined}
      >
        {inner}
      </button>
    );
  }

  return (
    <div {...shared} aria-hidden="true">
      {inner}
    </div>
  );
}