import { publicAssetUrl } from './assets.ts';

const ROOT = 'chapters/art/storybook';

export const STORYBOOK_ASSET_MANIFEST = {
  bookClosed: { file: 'book-closed.webp', width: 1254, height: 1254 },
  bookOpen: { file: 'book-open.webp', width: 1448, height: 1086 },
  energySwirl: { file: 'energy-swirl.webp', width: 1254, height: 1254 },
  magicBurst: { file: 'magic-burst.webp', width: 1254, height: 1254 },
  dadPresenting: { file: 'dad-presenting.webp', width: 1086, height: 1448 },
  olliePresenting: { file: 'ollie-presenting.webp', width: 1086, height: 1448 },
  founderPass: { file: 'founder-pass.webp', width: 1536, height: 1024 },
  resultsPlaque: { file: 'results-plaque.webp', width: 1448, height: 1086 },
} as const;

export type StorybookAssetKey = keyof typeof STORYBOOK_ASSET_MANIFEST;

export function storybookAssetUrl(key: StorybookAssetKey): string {
  const file = STORYBOOK_ASSET_MANIFEST[key].file;
  return publicAssetUrl(`${ROOT}/${file}`);
}

const PRELOAD_KEYS: StorybookAssetKey[] = [
  'bookClosed',
  'bookOpen',
  'energySwirl',
  'magicBurst',
  'dadPresenting',
  'olliePresenting',
];

export function preloadStorybookAssets(): Promise<void[]> {
  return Promise.all(
    PRELOAD_KEYS.map(
      (key) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.decoding = 'async';
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = storybookAssetUrl(key);
        }),
    ),
  );
}