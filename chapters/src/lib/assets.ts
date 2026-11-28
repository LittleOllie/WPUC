import { LABS_ORIGIN } from './config.ts';
import labsLogo from '../../../public/labs/branding/little-ollie-labs-logo-compact.png';
import dadArt from '../../../public/labs/characters/dad-about2.png';
import ollieArt from '../../../public/labs/characters/ollie-cta.png';

export { labsLogo, dadArt, ollieArt };

export function publicAssetUrl(relativePath: string): string {
  const path = relativePath.startsWith('public/') ? relativePath : `public/${relativePath}`;
  return `${LABS_ORIGIN.replace(/\/$/, '')}/${path}`;
}