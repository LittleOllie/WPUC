import type { CSSProperties } from 'react';
import type { PreviewCollection } from '../../data/collectionsPreview.ts';
import type { EligibilityOutcome } from '../../lib/marbleEligibility.ts';
import { marbleDebugEnabled } from '../../lib/config.ts';
import {
  MARBLE_DEBUG_PATHS,
  MARBLE_PATH_VIEWBOX,
  pathForOutcome,
} from '../../lib/marblePathGeometry.ts';
import { MARBLE_GATE_QUEUE, MARBLE_SCENE, spritesByLayer } from '../../lib/marbleSceneLayout.ts';
import { MarbleOnPath } from './MarbleOnPath.tsx';
import { MarbleSceneImage } from './MarbleSceneImage.tsx';
import { MarbleSvgMarble } from './MarbleSvgMarble.tsx';

type Props = {
  assembled: boolean;
  gateOpen: boolean;
  phaseRacing: boolean;
  showGateMarbles: boolean;
  collections: PreviewCollection[];
  outcomes: Record<string, EligibilityOutcome>;
};

/**
 * One SVG viewBox = one coordinate system for sprites, depth layers, and marble paths.
 * Layout: `marbleSceneLayout.ts` — motion graph: `marblePathWaypoints.ts`.
 */
export function MarbleArtBoard({
  assembled,
  gateOpen,
  phaseRacing,
  showGateMarbles,
  collections,
  outcomes,
}: Props) {
  const showDebug = marbleDebugEnabled();
  const back = spritesByLayer('back');
  const mid = spritesByLayer('mid');
  const front = spritesByLayer('front');

  return (
    <div
      className={[
        'ch-marble-scene',
        'ch-marble-scene--unified',
        assembled ? 'ch-marble-scene--assembled' : '',
        gateOpen ? 'ch-marble-scene--gate-open' : '',
        phaseRacing ? 'ch-marble-scene--racing' : '',
        showDebug ? 'ch-marble-scene--debug' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={
        {
          '--ch-scene-w': MARBLE_SCENE.width,
          '--ch-scene-h': MARBLE_SCENE.height,
        } as CSSProperties
      }
      role="img"
      aria-label="Little Ollie community marble run machine"
    >
      <svg
        className="ch-marble-scene__svg"
        viewBox={MARBLE_PATH_VIEWBOX}
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      >
        <g className="ch-marble-scene__layer ch-marble-scene__layer--back">
          {back.map((placement) => (
            <MarbleSceneImage
              key={placement.id}
              placement={placement}
              assembled={assembled}
              gateOpen={gateOpen}
            />
          ))}
        </g>

        <g className="ch-marble-scene__layer ch-marble-scene__layer--mid">
          {mid.map((placement) => (
            <MarbleSceneImage
              key={placement.id}
              placement={placement}
              assembled={assembled}
              gateOpen={gateOpen}
            />
          ))}
        </g>

        <g className="ch-marble-scene__layer ch-marble-scene__layer--marbles">
          {showGateMarbles && !phaseRacing && !gateOpen
            ? collections.map((collection, index) => (
                <MarbleSvgMarble
                  key={collection.slug}
                  collection={collection}
                  collections={collections}
                  size={MARBLE_GATE_QUEUE.size}
                  x={MARBLE_GATE_QUEUE.x + index * MARBLE_GATE_QUEUE.gap}
                  y={MARBLE_GATE_QUEUE.y}
                />
              ))
            : null}

          {phaseRacing
            ? collections.map((collection, index) => (
                <MarbleOnPath
                  key={collection.slug}
                  pathD={pathForOutcome(outcomes[collection.slug] ?? 'unresolved')}
                  collection={collection}
                  collections={collections}
                  index={index}
                  running
                />
              ))
            : null}
        </g>

        <g className="ch-marble-scene__layer ch-marble-scene__layer--front">
          {front.map((placement) => (
            <MarbleSceneImage
              key={placement.id}
              placement={placement}
              assembled={assembled}
              gateOpen={gateOpen}
            />
          ))}
        </g>

        {showDebug ? (
          <g className="ch-marble-scene__debug-paths" opacity="0.85">
            {MARBLE_DEBUG_PATHS.map((row) => (
              <path
                key={row.id}
                d={row.d}
                fill="none"
                stroke={row.stroke}
                strokeWidth={3}
                strokeDasharray="6 6"
                strokeLinecap="round"
              />
            ))}
          </g>
        ) : null}
      </svg>
    </div>
  );
}