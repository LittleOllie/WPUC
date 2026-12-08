/**
 * Re-exports — Paste → Pick → Flex product flow (`productFlow.js`).
 */

export {
  isProductFlow as isAppV3,
  getFlowPane,
  setFlowPane,
  syncWalletRowsToLegacyTextarea,
  refreshWalletUiFromLegacy,
  onWalletLoadComplete,
  setFlowLoadingMessage,
  setFlowLoadingProgress,
  setWalletScanProgress,
  syncWalletScanPanel,
  kickHeroVideos,
  waitForProductLoadingGate,
  ensureMinimumLoadingPaneTime,
  isProductLoadingGateActive,
  applyDiscoveryScope,
  hydrateWalletRows,
  getSelectedPickCount,
  getSelectedPickIds,
  renderPickGallery,
  applyWalletDiscoveryResults,
  productFlowBack,
  productFlowBack as flowBack,
  syncProductDom as syncFlowDom,
  initProductFlow as initAppFlow,
} from "./productFlow.js";