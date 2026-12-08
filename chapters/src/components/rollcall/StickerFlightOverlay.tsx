import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import {
  easeFlight,
  flightPoint,
  lerp,
  rectCenter,
  STICKER_FLIGHT_MS,
  STICKER_FLIGHT_STAGGER_MS,
  type Rect,
} from '../../lib/stickerFlight.ts';
import { stickerTilt } from '../../lib/rollCall.ts';
import { CommunityBall } from '../CommunityBall.tsx';

export type FlightPlan = {
  collection: PreviewCollection;
  from: Rect;
  to: Rect;
  index: number;
};

type FlyerState = {
  slug: string;
  x: number;
  y: number;
  size: number;
  rotate: number;
  scale: number;
  landed: boolean;
  sparkle: boolean;
};

type Props = {
  plans: FlightPlan[];
  running: boolean;
  reducedMotion: boolean;
  onComplete: () => void;
  onLand: (slug: string) => void;
};

export function StickerFlightOverlay({ plans, running, reducedMotion, onComplete, onLand }: Props) {
  const [flyers, setFlyers] = useState<FlyerState[]>([]);
  const rafRef = useRef(0);
  const landedRef = useRef(new Set<string>());

  useEffect(() => {
    if (!running) {
      setFlyers([]);
      cancelAnimationFrame(rafRef.current);
      return undefined;
    }
    if (plans.length === 0) return undefined;

    if (reducedMotion) {
      plans.forEach((p) => onLand(p.collection.slug));
      onComplete();
      return undefined;
    }

    landedRef.current = new Set();
    const initial: FlyerState[] = plans.map((plan) => {
      const from = rectCenter(plan.from);
      return {
        slug: plan.collection.slug,
        x: from.x,
        y: from.y,
        size: plan.from.width,
        rotate: 0,
        scale: 1,
        landed: false,
        sparkle: false,
      };
    });
    setFlyers(initial);

    const starts = plans.map((_, i) => performance.now() + i * STICKER_FLIGHT_STAGGER_MS);
    let allDone = false;

    const tick = (now: number) => {
      const next: FlyerState[] = plans.map((plan, i) => {
        const start = starts[i];
        if (now < start) {
          const c = rectCenter(plan.from);
          return {
            slug: plan.collection.slug,
            x: c.x,
            y: c.y,
            size: plan.from.width,
            rotate: 0,
            scale: 1,
            landed: false,
            sparkle: false,
          };
        }

        const elapsed = now - start;
        const progress = Math.min(1, elapsed / STICKER_FLIGHT_MS);
        const eased = easeFlight(progress);
        const from = rectCenter(plan.from);
        const to = rectCenter(plan.to);
        const point = flightPoint(from, to, eased);
        const targetSize = plan.to.width;
        const size = lerp(plan.from.width, targetSize, eased);
        const tilt = stickerTilt(plan.collection.slug);
        const rotate = lerp(0, tilt, eased);
        const scale = progress < 0.92 ? 1 + Math.sin(progress * Math.PI) * 0.06 : 1;
        const landed = progress >= 1;

        if (landed && !landedRef.current.has(plan.collection.slug)) {
          landedRef.current.add(plan.collection.slug);
          onLand(plan.collection.slug);
        }

        return {
          slug: plan.collection.slug,
          x: point.x,
          y: point.y,
          size,
          rotate,
          scale,
          landed,
          sparkle: landed && elapsed < start + STICKER_FLIGHT_MS + 220,
        };
      });

      setFlyers(next);
      const done = next.every((f) => f.landed);
      if (done && !allDone) {
        allDone = true;
        window.setTimeout(onComplete, 280);
        return;
      }
      if (!done) rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [onComplete, onLand, plans, reducedMotion, running]);

  if (!running || flyers.length === 0) return null;

  return (
    <div className="ch-sticker-flight" aria-hidden="true">
      {flyers.map((flyer) => {
        const plan = plans.find((p) => p.collection.slug === flyer.slug);
        if (!plan || flyer.landed) return null;
        return (
          <MotionFlyer key={flyer.slug} flyer={flyer} collection={plan.collection} />
        );
      })}
    </div>
  );
}

function MotionFlyer({ flyer, collection }: { flyer: FlyerState; collection: PreviewCollection }) {
  const style: CSSProperties = {
    left: flyer.x,
    top: flyer.y,
    width: flyer.size,
    height: flyer.size,
    transform: `translate(-50%, -50%) rotate(${flyer.rotate}deg) scale(${flyer.scale})`,
  };

  return (
    <div className="ch-sticker-flyer" style={style}>
      {flyer.sparkle ? <span className="ch-sticker-flyer__spark" aria-hidden="true" /> : null}
      <CommunityBall collection={collection} size="center" floating={false} className="ch-sticker-flyer__ball" />
    </div>
  );
}