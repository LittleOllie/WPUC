/** Shared FlexGrid constants (no DOM dependencies). */

export const DEV =
  typeof window !== "undefined" && window.location?.hostname === "localhost";

/** Max NFTs (including custom uploads) in one grid build / reorder. */
export const FLEX_GRID_MAX_NFTS = 900;

/** Whale mode activates above this tile count. */
export const WHALE_MODE_THRESHOLD = 300;

/** Points users to #retryBtn when image loads fail. */
export const RETRY_MISSING_BUTTON_HINT =
  "Try the 🔄 Retry missing button above.";

export const MAX_WALLET_ADDRESSES = 12;

export const APP_SETTINGS_VERSION = "v2 Beta";

export const EXPORT_WATERMARK_TEXT = "⚡ Powered by Little Ollie";

/** Home link — same as paste footer / site credit. */
export const LITTLE_OLLIE_LABS_HOME_URL = "https://littleollielabs.com/";

/** Top strip on the first NFT tile (grid + PNG export); matches paste footer wording. */
export const GRID_POWERED_BY_BANNER_TEXT = "Made by Little Ollie Labs";

export const HUB_LINKS_PAGE = "https://littleollielabs.com/links/";

export const MAX_CONCURRENT_LOADS_DEFAULT = 12;
export const MAX_CONCURRENT_LOADS_WHALE = 8;

/** Neutral unavailable tile — not branded Little Ollie art (avoids looking like a loaded NFT). */
export const NFT_UNAVAILABLE_PLACEHOLDER_SRC =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='128' height='128' viewBox='0 0 128 128'%3E%3Crect width='128' height='128' rx='18' fill='%23f2ece0' stroke='%23d8d0c4' stroke-width='2'/%3E%3Cpath d='M44 64h40M64 44v40' stroke='%23b8b0a4' stroke-width='3' stroke-linecap='round'/%3E%3C/svg%3E";

/** Lightweight skeleton while a tile resolves. */
export const GRID_LOADING_PLACEHOLDER_SRC =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%23f8f4ec'/%3E%3Crect x='12' y='12' width='40' height='40' rx='8' fill='%23ebe4d6'/%3E%3C/svg%3E";

export const TILE_PLACEHOLDER_SRC = NFT_UNAVAILABLE_PLACEHOLDER_SRC;

/** Skeleton / “unavailable” SVGs — not real NFT art; must not be used as grid load targets. */
export function isFlexGridNonArtImageUrl(url) {
  const s = String(url || "").trim();
  if (!s) return true;
  if (s === NFT_UNAVAILABLE_PLACEHOLDER_SRC || s === GRID_LOADING_PLACEHOLDER_SRC) return true;
  return false;
}

export const PLACEHOLDER_DATA_URL =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1' height='1'%3E%3Crect fill='%23333' width='1' height='1'/%3E%3C/svg%3E";

export const GRID_EMPTY_SENTINEL = Object.freeze({ _gridEmpty: true });

export const ALCHEMY_HOST = {
  eth: "eth-mainnet.g.alchemy.com",
  base: "base-mainnet.g.alchemy.com",
  polygon: "polygon-mainnet.g.alchemy.com",
  apechain: "apechain-mainnet.g.alchemy.com",
};

/** When true, show the dev-only error log panel. */
export const SHOW_ERROR_PANEL = false;

export function isWhaleModeCount(n) {
  return Math.max(0, Math.round(Number(n) || 0)) > WHALE_MODE_THRESHOLD;
}
