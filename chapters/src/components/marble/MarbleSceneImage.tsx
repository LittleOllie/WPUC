import { spriteUrl } from '../../lib/marbleRunAssets.ts';
import { spriteHeight, type SpritePlacement } from '../../lib/marbleSceneLayout.ts';

type Props = {
  placement: SpritePlacement;
  assembled: boolean;
  gateOpen: boolean;
};

export function MarbleSceneImage({ placement, assembled, gateOpen }: Props) {
  const height = spriteHeight(placement.file, placement.w);
  const gateLift = placement.mechanical === 'gate' && gateOpen;
  const cx = placement.x + placement.w / 2;
  const rot = placement.rotate ?? 0;
  const flip = placement.flipX ? -1 : 1;

  const transform = [
    gateLift ? `translate(0 -24)` : '',
    rot ? `rotate(${rot} ${cx} ${placement.y + height / 2})` : '',
    flip === -1 ? `translate(${placement.x + placement.w} ${placement.y}) scale(-1 1) translate(${-placement.x} ${-placement.y})` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const image = (
    <image
      className={[
        'ch-marble-scene__img',
        `ch-marble-scene__img--${placement.id}`,
        assembled ? 'ch-marble-scene__img--in' : '',
        placement.mechanical ? `ch-marble-scene__img--mech-${placement.mechanical}` : '',
      ]
        .filter(Boolean)
        .join(' ')}
      href={spriteUrl(placement.file)}
      x={placement.x}
      y={placement.y}
      width={placement.w}
      height={height}
      style={{ ['--ch-sprite-assemble' as string]: placement.assemble ?? 0 }}
      preserveAspectRatio="xMidYMid meet"
    />
  );

  if (!transform) return image;

  return <g transform={transform.trim()}>{image}</g>;
}