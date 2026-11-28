import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from 'react';
import { useNarrowMobile } from '../hooks/useNarrowMobile.ts';
import { PREVIEW_COLLECTIONS } from '../data/collectionsPreview.ts';
import type { PreviewCollection } from '../data/collectionsPreview.ts';
import { publicCollectionLogosEnabled } from '../lib/config.ts';
import { CAROUSEL_OFFSETS, wrapIndex } from '../lib/carousel.ts';
import { CommunityBall } from './CommunityBall.tsx';

export type CommunityCarouselHandle = {
  getBallElements: () => HTMLElement[];
  getActiveCollection: () => PreviewCollection;
  pause: () => void;
};

type Props = {
  collections?: PreviewCollection[];
  paused?: boolean;
  reducedMotion?: boolean;
  veil?: boolean;
  onActiveIndexChange?: (index: number) => void;
};

const ROTATE_MS = 2600;

export const CommunityCarousel = forwardRef(function CommunityCarousel(
  {
    collections = PREVIEW_COLLECTIONS,
    paused = false,
    reducedMotion = false,
    veil = false,
    onActiveIndexChange,
  }: Props,
  ref: Ref<CommunityCarouselHandle>,
) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [nudging, setNudging] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const intervalRef = useRef<number | null>(null);
  const narrowMobile = useNarrowMobile();

  const count = collections.length;
  const active = collections[wrapIndex(activeIndex, count)] ?? collections[0];
  const logosEnabled = publicCollectionLogosEnabled();
  const autoPaused = paused || userPaused || reducedMotion;

  const selectIndex = useCallback(
    (index: number) => {
      const next = wrapIndex(index, count);
      setActiveIndex(next);
      onActiveIndexChange?.(next);
      setNudging(true);
      window.setTimeout(() => setNudging(false), 480);
    },
    [count, onActiveIndexChange],
  );

  const advance = useCallback(() => {
    selectIndex(activeIndex + 1);
  }, [activeIndex, selectIndex]);

  const retreat = useCallback(() => {
    selectIndex(activeIndex - 1);
  }, [activeIndex, selectIndex]);

  useImperativeHandle(
    ref,
    () => ({
      getBallElements: () => {
        const root = trackRef.current;
        if (!root) return [];
        return [...root.querySelectorAll<HTMLElement>('[data-ch-ball]')];
      },
      getActiveCollection: () => active,
      pause: () => setUserPaused(true),
    }),
    [active],
  );

  useEffect(() => {
    if (autoPaused || count < 2 || veil) return undefined;
    intervalRef.current = window.setInterval(advance, ROTATE_MS);
    return () => {
      if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
    };
  }, [advance, autoPaused, count, veil]);

  function onTouchStart(event: React.TouchEvent) {
    touchStartX.current = event.changedTouches[0]?.clientX ?? null;
    setUserPaused(true);
  }

  function onTouchEnd(event: React.TouchEvent) {
    const start = touchStartX.current;
    const end = event.changedTouches[0]?.clientX ?? null;
    touchStartX.current = null;
    if (start === null || end === null) return;
    const delta = end - start;
    if (Math.abs(delta) > 40) {
      if (delta < 0) advance();
      else retreat();
    }
    window.setTimeout(() => setUserPaused(false), 4000);
  }

  if (!logosEnabled) return null;

  return (
    <section
      className={`ch-carousel${veil ? ' ch-carousel--veil' : ''}${reducedMotion ? ' ch-carousel--static' : ''}`}
      aria-label="Eligible communities preview"
    >
      <h2 className="ch-carousel__title">Discover your communities</h2>

      {reducedMotion && !narrowMobile ? (
        <CarouselStaticRow collections={collections} activeIndex={activeIndex} onSelect={selectIndex} />
      ) : (
        <div
          className={`ch-carousel__stage${nudging ? ' ch-carousel__stage--nudge' : ''}`}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <div className="ch-carousel__track" ref={trackRef} aria-live="polite" aria-atomic="true">
            {CAROUSEL_OFFSETS.map((offset) => {
              const index = wrapIndex(activeIndex + offset, count);
              const collection = collections[index];
              if (!collection) return null;
              return (
                <div key={offset} className="ch-carousel__slot" data-offset={offset}>
                  <CommunityBall
                    key={offset === 0 ? collection.slug : offset}
                    collection={collection}
                    offset={offset}
                    selected={offset === 0}
                    className={offset === 0 ? 'ch-carousel__solo-ball' : undefined}
                    onClick={() => {
                      setUserPaused(true);
                      selectIndex(index);
                      window.setTimeout(() => setUserPaused(false), 5000);
                    }}
                  />
                </div>
              );
            })}
          </div>
          <p className="ch-carousel__active-name" key={active.slug}>
            {active.displayName}
          </p>
        </div>
      )}
    </section>
  );
});

function CarouselStaticRow({
  collections,
  activeIndex,
  onSelect,
}: {
  collections: PreviewCollection[];
  activeIndex: number;
  onSelect: (index: number) => void;
}) {
  const active = collections[wrapIndex(activeIndex, collections.length)];
  return (
    <section className="ch-carousel__static" aria-live="polite">
      <div className="ch-carousel__static-row">
        {collections.map((collection, index) => (
          <CommunityBall
            key={collection.slug}
            collection={collection}
            size="adjacent"
            selected={index === activeIndex}
            onClick={() => onSelect(index)}
          />
        ))}
      </div>
      {active ? <p className="ch-carousel__active-name">{active.displayName}</p> : null}
    </section>
  );
}