import { useEffect, useId, useRef, useState } from 'react';
import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import {
  MARBLE_PATH_START,
  MARBLE_RACE_DURATION_MS,
  MARBLE_RACE_STAGGER_MS,
} from '../../lib/marblePathGeometry.ts';
import { MarbleSvgMarble } from './MarbleSvgMarble.tsx';

type Props = {
  pathD: string;
  collection: PreviewCollection;
  collections: PreviewCollection[];
  index: number;
  running: boolean;
  durationMs?: number;
  size?: number;
};

function easeMarbleRoll(t: number): number {
  return t * t * (3 - 2 * t);
}

function bounceScale(progress: number): number {
  const bumps = [
    [0.18, 0.26],
    [0.38, 0.46],
    [0.58, 0.66],
    [0.78, 0.86],
  ];
  for (const [start, end] of bumps) {
    if (progress >= start && progress <= end) {
      const mid = (start + end) / 2;
      const dist = Math.abs(progress - mid) / (end - start);
      return 1 + (1 - dist) * 0.14;
    }
  }
  return 1;
}

export function MarbleOnPath({
  pathD,
  collection,
  collections,
  index,
  running,
  durationMs = MARBLE_RACE_DURATION_MS,
  size = 44,
}: Props) {
  const pathId = useId().replace(/:/g, '');
  const pathRef = useRef<SVGPathElement>(null);
  const [transform, setTransform] = useState({
    x: MARBLE_PATH_START.x,
    y: MARBLE_PATH_START.y,
    rotate: 0,
    scale: 1,
  });
  const rafRef = useRef(0);

  useEffect(() => {
    if (!running || !pathRef.current) return undefined;

    const path = pathRef.current;
    const length = path.getTotalLength();
    const delayMs = index * MARBLE_RACE_STAGGER_MS;
    let start: number | null = null;

    const tick = (now: number) => {
      if (start === null) start = now;
      const elapsed = now - start - delayMs;
      if (elapsed < 0) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      const progress = Math.min(1, elapsed / durationMs);
      const eased = easeMarbleRoll(progress);
      const at = length * eased;
      const point = path.getPointAtLength(at);
      const ahead = path.getPointAtLength(Math.min(length, at + 5));
      const angle = (Math.atan2(ahead.y - point.y, ahead.x - point.x) * 180) / Math.PI;
      setTransform({
        x: point.x,
        y: point.y,
        rotate: angle * 0.65,
        scale: bounceScale(progress),
      });
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [durationMs, index, running, pathD]);

  return (
    <>
      <path ref={pathRef} id={pathId} d={pathD} className="ch-marble-scene__motion-path" />
      <MarbleSvgMarble
        collection={collection}
        collections={collections}
        size={size}
        x={transform.x}
        y={transform.y}
        rotate={transform.rotate}
        scale={transform.scale}
      />
    </>
  );
}