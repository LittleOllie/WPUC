/* Little Ollie Flex Grid (SAFE export for file:// + Multi-Wallet)
   - GRID loads via Worker proxy — no direct IPFS (avoids CORS/rate limits)
   - SECURITY: API keys in Worker env only (see config.js)
*/
import {
  fetchNFTsFromWorker,
  loadWalletSafe,
  fetchContractMetadataFromWorker,
  getWorkerBase,
  setResolvedWorkerApiOrigin,
  filterNftsToContract,
  takeNftFetchIncomplete,
  NftFetchIncompleteError,
} from "./api.js";
import { collectionsListMount, refreshProductOptionsPanels } from "./wizard/productOptions.js";
import { readPolygonSavedCollections, upsertPolygonSavedCollection, removePolygonSavedCollection, makePolygonSavedId } from "./chains/polygon/polygonCache.js";
import { KNOWN_COLLECTIONS, logoForKnownCollection } from "./collections/knownCollections.js";
import { isValidPolygonEvmAddress, normalizePolygonContract } from "./chains/polygon/polygonService.js";
import { loadPolygonWalletsContractSequential } from "./chains/polygon/polygonLoader.js";
import { getAlchemyNetworkId } from "./alchemyNetworks.js";
import {
  buildImageCandidates as buildImageCandidatesCore,
  buildImageCandidatesFromSeeds as buildImageCandidatesFromSeedsCore,
} from "./core/imageCandidates.js";
import {
  pickPrimaryTokenArtUrl,
  collectTokenArtUrlVariants as collectTokenArtUrlVariantsCore,
  contractsWithSharedArtFingerprint,
  normArtCompareKey,
} from "../../../shared/tokenArtUrl.js";
import {
  hydrateImageLoaderFromSession,
  resolveImageUrlWithCandidates,
  preloadResolvedUrlsForExport,
  clearImageLoaderFailure,
  cacheKeyFromRawArt,
  peekResolvedForRawArt,
  primeResolvedRawArt,
  clearImageLoaderSession,
} from "./modules/imageLoader.js";
import {
  DEV,
  FLEX_GRID_MAX_NFTS,
  RETRY_MISSING_BUTTON_HINT,
  MAX_WALLET_ADDRESSES,
  APP_SETTINGS_VERSION,
  EXPORT_WATERMARK_TEXT,
  GRID_POWERED_BY_BANNER_TEXT,
  HUB_LINKS_PAGE,
  MAX_CONCURRENT_LOADS_DEFAULT,
  MAX_CONCURRENT_LOADS_WHALE,
  TILE_PLACEHOLDER_SRC,
  GRID_LOADING_PLACEHOLDER_SRC,
  isFlexGridNonArtImageUrl,
  PLACEHOLDER_DATA_URL,
  GRID_EMPTY_SENTINEL,
  ALCHEMY_HOST,
  SHOW_ERROR_PANEL,
} from "./core/constants.js";
import { $, safeText } from "./core/dom.js";
import { escapeHtml } from "./core/escapeHtml.js";
import {
  state,
  uiState,
  currentStep,
  setCurrentStep,
  syncOrderedItemsFromGrid,
  configLoaded,
  setConfigLoaded,
  IMG_PROXY,
  setImgProxy,
} from "./core/state.js";
import { addError, clearErrorLog, errorLog } from "./core/errors.js";
import { setStatus, showLoading, hideLoading, showConnectionStatus, yieldToPaint } from "./ui/loading.js";
import { showToast } from "./ui/notifications.js";
import {
  isValidEvmWalletAddress,
  isValidSolanaWalletAddress,
} from "./wallets/walletValidation.js";
import { isIOS, sleep } from "./platform/ios.js";
import { initThemeToggle } from "./ui/theme.js";
import { initBootstrapUi } from "./bootstrap.js";
import { initFlexgrid2Shell } from "./ui/flexgrid2.js";
import { isPreviewFixtureActive } from "./dev/fixtures.js";
import {
  getSelectedChain,
  getSelectedChains,
  initChainStep,
  syncChainStepUi,
  applyChainToHiddenSelect,
} from "./wizard/chainStep.js";
import { knownCollectionsForChain } from "./collections/knownCollections.js";
import {
  getLoadContractFilter,
  initWalletScope,
  isReadyForWalletLoad,
  syncWalletScopeForChain,
} from "./wizard/walletScope.js";
import { loadGifExportLibs } from "./export/gifLazyLoad.js";
import { buildDeterministicExportPlan, maxCanvasArea } from "./export/gridExportLayout.js";
import {
  initAppFlow,
  syncWalletRowsToLegacyTextarea,
  refreshWalletUiFromLegacy,
  isAppV3,
  getFlowPane,
  setFlowPane,
  syncFlowDom,
  flowBack,
  onWalletLoadComplete,
  setFlowLoadingMessage,
  setFlowLoadingProgress,
  setWalletScanProgress,
  kickHeroVideos,
  waitForProductLoadingGate,
  ensureMinimumLoadingPaneTime,
  isProductLoadingGateActive,
  applyDiscoveryScope,
  applyWalletDiscoveryResults,
  renderPickGallery,
  getSelectedPickCount,
} from "./wizard/appFlow.js";
import { resolvePickSpecs, specFromWalletCollection } from "./wizard/collectionPicks.js";

hydrateImageLoaderFromSession();

function getGridPrimary() {
  return $("grid");
}

function getGridOverflow() {
  return $("gridOverflow");
}

/** Direct child .tile elements in primary + overflow grids (overflow may be hidden while DOM still holds tiles). */
function queryAllGridTiles() {
  const tiles = [];
  const p = getGridPrimary();
  const o = getGridOverflow();
  if (p) {
    for (const ch of p.children) {
      if (ch.classList?.contains("tile")) tiles.push(ch);
    }
  }
  if (o) {
    for (const ch of o.children) {
      if (ch.classList?.contains("tile")) tiles.push(ch);
    }
  }
  return tiles;
}

// ---------- Step-based UI flow (wizard) ----------
// Welcome overlay first; then 0 = Wallet, 1 = Chain, 2 = Collections, 3 = Grid — one screen at a time.

// ---------- UI-only onboarding state ----------
// This is a UX control layer only. It must not replace or interfere with existing app state / data logic.

function isCustomGridMode() {
  return String(uiState.chain || state.chain || "").trim().toLowerCase() === "custom";
}

function syncCustomModeUi() {
  const custom = isCustomGridMode();
  const customScreen = $("screen-custom");
  if (customScreen) {
    customScreen.style.display = currentStep === 1 && custom ? "block" : "none";
  }

  const trait = $("traitOrderSection");
  if (trait) trait.style.display = custom && currentStep === 3 ? "none" : "";

  const chainStepEl = document.querySelector('.stepItem[data-step="1"]');
  if (chainStepEl) chainStepEl.textContent = custom ? "Images" : document.body.classList.contains("fg-product") ? "Find" : "Chain";
  const walletStepEl = document.querySelector('.stepItem[data-step="0"]');
  if (walletStepEl) walletStepEl.textContent = "Wallet";

  const collectionsStep = document.querySelector('.stepItem[data-step="2"]');
  const collectionsConnector = document.querySelector('.stepConnector:nth-of-type(2)');
  if (collectionsStep) collectionsStep.style.display = custom ? "none" : "";
  if (collectionsConnector) collectionsConnector.style.display = custom ? "none" : "";

  try {
    document.body.classList.toggle("flexgrid-custom-mode", custom);
  } catch (_) {}

  updateCustomGridBuildBtn();
}

function updateCustomGridBuildBtn() {
  const btn = $("customGridBuildBtn");
  if (!btn) return;
  const count = getSelectedCustomsForBuild().length;
  btn.disabled = count === 0;
  btn.textContent = count
    ? `🧩 Build grid (${count} image${count === 1 ? "" : "s"})`
    : "🧩 Build grid";
}

function buildCustomGrid() {
  const items = getSelectedCustomsForBuild();
  if (!items.length) {
    setStatus("📷 Choose at least one image to build your grid");
    return;
  }

  BUILD_ID = Date.now();
  const buildId = BUILD_ID;
  const exportBtn = $("gridExportBtn");

  state.imageLoadState = {
    total: 0,
    loaded: 0,
    failed: 0,
    retrying: 0,
  };
  errorLog.imageErrorCount = 0;
  state.selectedKeys.clear();

  let gridItems = items.slice();
  if (gridItems.length > FLEX_GRID_MAX_NFTS) {
    gridItems = gridItems.slice(0, FLEX_GRID_MAX_NFTS);
    setStatus(`Using first ${FLEX_GRID_MAX_NFTS} images`);
  }

  state.whaleMode = gridItems.length > 300;
  state.chain = "custom";
  uiState.chain = "custom";

  const oldBar = document.getElementById("traitBar");
  if (oldBar) oldBar.remove();

  const stageMeta = $("stageMeta");
  if (stageMeta) stageMeta.textContent = "";

  const shuffleBtn = $("gridShuffleBtn");
  if (shuffleBtn) shuffleBtn.style.display = "";

  renderFullLayoutFromItems(gridItems, "classic", buildId);
  syncLayoutPickerActiveStates();

  const wm = $("wmGrid");
  if (wm) wm.style.display = "block";
  requestAnimationFrame(syncWatermarkDOMToOneTile);

  if (exportBtn) exportBtn.disabled = false;
  syncGridFooterButtons(false, false);

  enableDragDrop();
  updateGuideGlow();
  goToStep(3);
  setStatus("🔥 Your grid is ready! Drag tiles to reorder.");
}

function startFlexDiscovery() {
  syncWalletRowsToLegacyTextarea();
  applyDiscoveryScope();
  syncWalletsFromInput();
  applyChainSelectionFromDom();
  setFlowPane("loading");
  setFlowLoadingMessage("Finding your goodies…");
  setStatus("");
  goToStep(2);
  triggerLoadWallets({ immediate: true });
}

let productFlexGeneration = 0;
let productDiscoveryOnly = false;
let productFlexInFlight = false;

function setProductFlexBusy(busy) {
  productFlexInFlight = !!busy;
  const btn = $("fgMakeFlexGrid");
  if (btn) btn.disabled = busy || getSelectedPickCount() < 1;
  try {
    window.__fgOnMakeFlexBusy?.(busy);
  } catch (_) {}
}

async function waitForWalletLoadIdle(maxMs = 120000) {
  const start = Date.now();
  while (loadWalletsInFlight && Date.now() - start < maxMs) {
    await new Promise((r) => setTimeout(r, 80));
  }
  return !loadWalletsInFlight;
}

function failMakeFlex(message, { backToPick = true } = {}) {
  setStatus(message);
  setFlowLoadingMessage(message);
  if (backToPick) setFlowPane("pick");
  setProductFlexBusy(false);
}

function productFlexDebugEnabled() {
  try {
    const h = String(window.location?.hostname || "");
    const local = h === "localhost" || h === "127.0.0.1";
    if (!local) return false;
    if (DEV) return true;
    return new URLSearchParams(window.location.search).get("fgDebug") === "1";
  } catch (_) {
    return false;
  }
}

function logProductFlexDiag(label, payload) {
  if (!productFlexDebugEnabled()) return;
  try {
    console.log(`[FlexGrid][MakeFlex] ${label}`, payload);
  } catch (_) {}
}

async function countOwnedNftsForContract(wallets, chain, contract) {
  const c = String(chain || "eth").trim().toLowerCase();
  const addr = String(contract || "").trim().toLowerCase();
  const tokenKeys = new Set();
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  let workerCalls = 0;
  const WALLET_BATCH = 2;
  const contractScoped = /^0x[a-f0-9]{40}$/.test(addr);
  for (let i = 0; i < wallets.length; i += WALLET_BATCH) {
    const batch = wallets.slice(i, i + WALLET_BATCH);
    const results = await Promise.all(
      batch.map(async (w) => {
        workerCalls += 1;
        const rows = await fetchNFTsFromWorker({
          wallet: w,
          chain: c,
          contractAddresses: addr,
          minimal: true,
        });
        return filterNftsToContract(rows, addr, { assumeContractScoped: contractScoped });
      })
    );
    for (const rows of results) {
      for (const n of rows) {
        const tid = String(n?.tokenId ?? n?.id?.tokenId ?? "").trim();
        if (!tid) continue;
        tokenKeys.add(`${addr}:${tid}`);
      }
    }
  }
  const incomplete = takeNftFetchIncomplete();
  if (incomplete) {
    throw new NftFetchIncompleteError(incomplete.message, tokenKeys.size);
  }
  try {
    const prev = window.__fgFeaturedOwnershipMetrics || { checks: 0, workerCalls: 0, ms: 0 };
    window.__fgFeaturedOwnershipMetrics = {
      checks: (prev.checks || 0) + 1,
      workerCalls: (prev.workerCalls || 0) + workerCalls,
      ms: (prev.ms || 0) + (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0,
      lastContract: addr,
      lastCount: tokenKeys.size,
    };
  } catch (_) {}
  return tokenKeys.size;
}

async function fetchRawNftsForContract(
  wallets,
  chain,
  contract,
  { bypassCache = false, minimal = false } = {}
) {
  const c = String(chain || "eth").trim().toLowerCase();
  const addr = String(contract || "").trim().toLowerCase();
  const contractScoped = /^0x[a-f0-9]{40}$/.test(addr);
  const scopeOpt = { assumeContractScoped: contractScoped };
  const out = [];
  if (c === "polygon") {
    const pc = normalizePolygonContract(addr);
    const chunk = await loadPolygonWalletsContractSequential({
      wallets: wallets.slice(),
      contract: pc,
      onProgress: () => {},
    });
    out.push(...filterNftsToContract(chunk || [], addr, scopeOpt));
    return out;
  }
  if (c === "apechain") {
    for (const w of wallets) {
      const nfts = await loadWalletSafe({
        wallet: w,
        chain: c,
        contractAddresses: addr,
        bypassCache,
        minimal,
        refreshAlchemy: !minimal,
      });
      out.push(...filterNftsToContract(nfts || [], addr, scopeOpt));
    }
    return out;
  }
  const WALLET_BATCH = 3;
  for (let i = 0; i < wallets.length; i += WALLET_BATCH) {
    const batch = wallets.slice(i, i + WALLET_BATCH);
    const results = await Promise.all(
      batch.map((w) =>
        fetchNFTsFromWorker({
          wallet: w,
          chain: c,
          contractAddresses: addr,
          bypassCache,
          minimal,
          refreshAlchemy: !minimal,
        })
      )
    );
    results.forEach((nfts) => out.push(...filterNftsToContract(nfts || [], addr, scopeOpt)));
  }
  return out;
}

async function makeFlexGridFromSelections(selectedIds, walletPickExtra) {
  const gen = ++productFlexGeneration;
  syncWalletRowsToLegacyTextarea();
  syncWalletsFromInput();
  const specs = resolvePickSpecs(selectedIds, walletPickExtra);
  if (!specs.length) {
    failMakeFlex("Select at least one collection.");
    return;
  }
  if (!state.wallets.length) {
    failMakeFlex("Enter a wallet address first.");
    return;
  }

  if (!configLoaded && !isPreviewFixtureActive()) {
    failMakeFlex(
      "App configuration is still loading. Wait a moment and try again, or check that the Worker is running."
    );
    return;
  }

  setFlowPane("loading");
  setFlowLoadingMessage("Finding your goodies…");
  setStatus("");
  setProductFlexBusy(true);
  try {
    hideLoading();
  } catch (_) {}

  if (loadWalletsInFlight) {
    setFlowLoadingMessage("Waiting for wallet scan to finish…");
    const idle = await waitForWalletLoadIdle();
    if (!idle) {
      failMakeFlex("A wallet scan is still running. Try again in a moment.");
      return;
    }
  }

  if (productFlexInFlight && gen !== productFlexGeneration) return;

  try {
    const contractTargets = new Set(specs.map((s) => s.contract.toLowerCase()));
    const failedFetches = [];
    let walletNftRows = [];

    logProductFlexDiag("start", {
      wallets: state.wallets.length,
      picks: specs.length,
      contracts: [...contractTargets],
      preview: isPreviewFixtureActive(),
    });

    const jobs = [];
    const seenJob = new Set();
    for (const s of specs) {
      const ch = String(s.chain || "eth").trim().toLowerCase();
      const contract = s.contract.toLowerCase();
      const key = `${ch}:${contract}`;
      if (seenJob.has(key)) continue;
      seenJob.add(key);
      jobs.push({ chain: ch, contract, name: s.name });
    }
    for (let jobIndex = 0; jobIndex < jobs.length; jobIndex++) {
      const job = jobs[jobIndex];
      if (gen !== productFlexGeneration) return;
      applyChainToHiddenSelect(job.chain);
      applyChainSelectionFromDom();
      const jobFrac = jobs.length ? jobIndex / jobs.length : 0;
      setFlowLoadingProgress(null);
      setFlowLoadingMessage(`Gathering the gang — ${job.name || "collection"}…`);
      try {
        const rows = await fetchRawNftsForContract(state.wallets, job.chain, job.contract, {
          bypassCache: false,
        });
        logProductFlexDiag("fetched", {
          chain: job.chain,
          contract: job.contract,
          name: job.name,
          rows: rows?.length ?? 0,
        });
        walletNftRows.push(...(rows || []));
      } catch (err) {
        console.warn("[FlexGrid] Collection fetch failed", job.chain, job.contract, err?.message || err);
        failedFetches.push(job.name || job.contract.slice(0, 10));
      }
      setFlowLoadingProgress(null);
    }

    if (gen !== productFlexGeneration) return;

    const chainForRow = (nft) => {
      const a = String(
        nft?.contract?.address || nft?.sourceKey || nft?.contractAddress || ""
      )
        .trim()
        .toLowerCase();
      const hit = specs.find((s) => s.contract.toLowerCase() === a);
      return String(hit?.chain || state.chain || "eth").toLowerCase();
    };

    const primaryChain = String(specs[0]?.chain || "eth").toLowerCase();
    state.chain = primaryChain;
    applyChainToHiddenSelect(primaryChain);
    applyChainSelectionFromDom();

    const normalized = [];
    for (const nft of walletNftRows.filter((n) => n && typeof n === "object")) {
      normalized.push(normalizeNFT(nft, chainForRow(nft)));
    }
    const deduped = dedupeNFTs(normalized);
    const expanded = expandNFTs(deduped);
    let grouped = groupByCollection(expanded).filter((c) =>
      contractTargets.has(String(c.key || "").toLowerCase())
    );

    const withArt = expanded.filter((n) => {
      const u = primaryRawArtUrlForNft(n);
      const logo = extractCollectionLogoRawUrlFromNft(n);
      if (!u) return false;
      if (logo && normArtCompareKey(u) === normArtCompareKey(logo)) return false;
      return true;
    });
    logProductFlexDiag("normalized", {
      rawRows: walletNftRows.length,
      normalized: normalized.length,
      deduped: deduped.length,
      expanded: expanded.length,
      withIndividualArt: withArt.length,
      collections: grouped.map((c) => ({ key: c.key, name: c.name, nfts: c.nfts?.length ?? 0 })),
    });
    if (productFlexDebugEnabled() && expanded.length) {
      const sample = expanded.slice(0, 3).map((n) => ({
        tokenId: n._tokenId,
        contract: n._contractAddress,
        art: primaryRawArtUrlForNft(n)?.slice(0, 72),
      }));
      logProductFlexDiag("sampleTokens", sample);
    }

    const emptySpecs = specs.filter(
      (s) => !grouped.some((g) => g.key === s.contract.toLowerCase())
    );
    if (!grouped.length) {
      const hint = failedFetches.length
        ? ` Could not load: ${failedFetches.join(", ")}.`
        : "";
      failMakeFlex(`No NFTs found in these wallets for the collections you picked.${hint}`);
      return;
    }
    if (emptySpecs.length) {
      setStatus(
        `No NFTs for: ${emptySpecs.map((s) => s.name).join(", ")}. Showing the rest.`
      );
    }
    if (failedFetches.length) {
      setStatus(
        (String($("status")?.textContent || "") + ` Some collections could not be loaded: ${failedFetches.join(", ")}.`).trim()
      );
    }

    state.collections = grouped;
    resetCollectionSelectionState();
    for (const c of grouped) {
      if ((c.nfts || []).length > 0) {
        state.selectionModeByCollection[c.key] = "all";
        delete state.selectedNFTsByCollection[c.key];
      }
    }
    syncSelectedKeysFromSelection();

    if (withArt.length === 0 && expanded.length > 0) {
      failMakeFlex(
        "We found wallet holdings but could not resolve individual NFT artwork (only collection images). Try again in a moment."
      );
      return;
    }

    setFlowLoadingProgress(null);
    setFlowLoadingMessage("Building your FlexGrid…");
    await yieldToPaint();
    buildGrid();
    uiState.step = 4;
    syncFlexCounts();
    renderUI({ scrollTop: false });
    await waitForProductLoadingGate({ isStale: () => gen !== productFlexGeneration });
    if (gen !== productFlexGeneration) return;
    await ensureMinimumLoadingPaneTime();
    if (gen !== productFlexGeneration) return;
    reloadTilesShowingPlaceholderArt();
    void retryMissingTiles({ auto: true });
    setFlowPane("flex");
    renderUI({ scrollTop: true });
    refreshProductOptionsPanels();
    const gridItems = getMergedSortedGridItems();
    const logoTiles = gridItems.filter((it) => it.isLogo).length;
    logProductFlexDiag("gridBuilt", {
      gridItems: gridItems.length,
      logoTiles,
      nftTiles: gridItems.length - logoTiles,
      selectedKeys: state.selectedKeys.size,
    });
    requestAnimationFrame(() => {
      requestAnimationFrame(() => queueCollectionLogoFetches());
    });
    if (!failedFetches.length && !emptySpecs.length) setStatus("");
  } catch (err) {
    console.error("[FlexGrid] makeFlexGridFromSelections", err);
    failMakeFlex("Something went wrong loading your NFTs. Please try again.");
  } finally {
    setProductFlexBusy(false);
    if (isAppV3() && getFlowPane() === "flex") {
      syncProductGridExportState();
      updateProductFlexMissingActions();
    } else {
      enableButtons();
    }
  }
}

async function mergeProductCollectionsFromSpecs(specs) {
  if (!specs?.length || !state.wallets?.length) return { added: 0 };
  const existingKeys = new Set((state.collections || []).map((c) => String(c.key || "").toLowerCase()));
  const toFetch = specs.filter((s) => {
    const k = String(s.contract || "").toLowerCase();
    return k && !existingKeys.has(k);
  });
  if (!toFetch.length) {
    setStatus("Those collections are already on your grid.");
    return { added: 0 };
  }
  const failedFetches = [];
  const walletNftRows = [];
  for (const job of toFetch) {
    const ch = String(job.chain || "eth").trim().toLowerCase();
    const contract = job.contract.toLowerCase();
    applyChainToHiddenSelect(ch);
    applyChainSelectionFromDom();
    try {
      const rows = await fetchRawNftsForContract(state.wallets, ch, contract, { bypassCache: false });
      walletNftRows.push(...(rows || []));
      const inc = takeNftFetchIncomplete();
      if (inc) setStatus(inc.message);
    } catch (err) {
      failedFetches.push(job.name || contract.slice(0, 10));
    }
  }
  const contractTargets = new Set(toFetch.map((s) => s.contract.toLowerCase()));
  const chainForRow = (nft) => {
    const a = String(nft?.contract?.address || nft?.contractAddress || "").trim().toLowerCase();
    const hit = toFetch.find((s) => s.contract.toLowerCase() === a);
    return String(hit?.chain || state.chain || "eth").toLowerCase();
  };
  const normalized = [];
  for (const nft of walletNftRows.filter((n) => n && typeof n === "object")) {
    normalized.push(normalizeNFT(nft, chainForRow(nft)));
  }
  const deduped = dedupeNFTs(normalized);
  const expanded = expandNFTs(deduped);
  const grouped = groupByCollection(expanded).filter((c) => contractTargets.has(String(c.key || "").toLowerCase()));
  if (!grouped.length) {
    setStatus(
      failedFetches.length
        ? `Could not add: ${failedFetches.join(", ")}.`
        : "No NFTs found in your wallets for those collections."
    );
    return { added: 0, failed: failedFetches };
  }
  const byKey = new Map((state.collections || []).map((c) => [c.key, c]));
  for (const g of grouped) {
    const prev = byKey.get(g.key);
    if (prev) {
      state.collections = state.collections.map((c) => (c.key === g.key ? { ...g, name: prev.name || g.name } : c));
    } else {
      state.collections.push(g);
      state.selectionModeByCollection[g.key] = "all";
      delete state.selectedNFTsByCollection[g.key];
    }
  }
  syncSelectedKeysFromSelection();
  buildGrid();
  syncFlexCounts();
  renderCollectionsList();
  renderProductOptionsNftPanel();
  syncProductGridExportState();
  if (failedFetches.length) {
    setStatus(`Added ${grouped.length} collection(s). Some failed: ${failedFetches.join(", ")}.`);
  } else {
    setStatus(`Added ${grouped.length} collection(s) to your FlexGrid.`);
  }
  return { added: grouped.length, failed: failedFetches };
}

async function discoverWalletCollectionsProduct(chain, { updateWalletTab = true } = {}) {
  syncWalletRowsToLegacyTextarea();
  syncWalletsFromInput();
  if (!state.wallets.length) throw new Error("Enter a wallet on the previous screen.");
  applyChainToHiddenSelect(chain);
  productDiscoveryOnly = true;
  document.querySelector('.fg-mode-btn[data-wallet-mode="full"]')?.click();
  const scoped = $("scopedContractInput");
  if (scoped) scoped.value = "";
  await new Promise((r) => {
    triggerLoadWallets({ immediate: true });
    const poll = setInterval(() => {
      if (!loadWalletsInFlight) {
        clearInterval(poll);
        r();
      }
    }, 120);
  });
  const specs = (state.collections || []).map((c) => {
    const s = specFromWalletCollection(c, chain);
    s.count = c.count ?? c.nfts?.length ?? 0;
    if (!s.logo && c.logo) s.logo = c.logo;
    return s;
  });
  if (updateWalletTab) {
    applyWalletDiscoveryResults(chain, state.collections || []);
  }
  return specs;
}

function syncFlexCounts() {
  const el = $("fgFlexMeta");
  if (!el) return;
  let nfts = (state.currentGridItems || []).filter((it) => !isGridSlotEmpty(it) && !it.isLogo).length;
  if (!nfts) {
    try {
      nfts = getMergedSortedGridItems().filter((it) => !it.isLogo).length;
    } catch (_) {}
  }
  const cols = state.collections.filter((c) => state.selectionModeByCollection[c.key] !== "none").length;
  el.textContent = nfts ? `${nfts} NFTs · ${cols} collection${cols === 1 ? "" : "s"}` : "";
}

let lastRenderedStep = -1;

function renderUI({ scrollTop = false } = {}) {
  const prevRendered = lastRenderedStep;
  // Keep legacy step index in sync (0..3) so existing UI helpers keep working.
  setCurrentStep(Math.max(0, Math.min(3, (uiState.step || 1) - 1)));
  lastRenderedStep = currentStep;

  const chain = $("screen-chain");
  const find = $("screen-find");
  const wallets = $("screen-wallets");
  const collections = $("screen-collections");
  const grid = $("screen-grid");
  const gridStage = $("gridStageWrapper");
  const custom = isCustomGridMode();
  const v3 = isAppV3();

  if (v3) {
    if (wallets) wallets.style.display = "none";
    if (chain) chain.style.display = "none";
    if (find) find.style.display = "none";
    if (collections) collections.style.display = "none";
    if (grid) grid.style.display = "none";
    const prefetchWhileLoading = isProductLoadingGateActive();
    const onFlex = getFlowPane() === "flex";
    if (gridStage) {
      gridStage.style.display = onFlex || prefetchWhileLoading ? "block" : "none";
      gridStage.classList.toggle("fg-grid-prefetch", prefetchWhileLoading && !onFlex);
    }
    if (onFlex) {
      try {
        document.body.dataset.fgOnGrid = "1";
      } catch (_) {}
      syncFlexCounts();
    } else {
      try {
        delete document.body.dataset.fgOnGrid;
      } catch (_) {}
    }
    syncFlowDom();
  } else {
    if (wallets) wallets.style.display = currentStep === 0 && !custom ? "block" : "none";
    if (chain) chain.style.display = currentStep === 1 && !custom ? "block" : "none";
    if (find) find.style.display = "none";
    if (collections) collections.style.display = currentStep === 2 && !custom ? "block" : "none";
    if (grid) grid.style.display = currentStep === 3 ? "block" : "none";
    if (gridStage) gridStage.style.display = currentStep === 3 ? "block" : "none";
  }
  syncCustomModeUi();

  try {
    document.body.dataset.flexgridStep = String(uiState.step ?? 1);
  } catch (_) {}
  syncChainStepUi(uiState.chain || "");
  /* Never leave the global loading veil up on early steps (it would block taps). */
  if (currentStep === 0 || currentStep === 1) {
    try {
      hideLoading();
    } catch (_) {}
  }

  syncCollectionsWizardUi();

  if (currentStep === 0 && v3 && prevRendered !== 0) {
    try {
      refreshWalletUiFromLegacy();
    } catch (_) {}
  }

  // Step indicator: 0=Wallets, 1=Find, 2=Pick, 3=Flex
  document.querySelectorAll(".stepItem").forEach((el) => {
    const s = parseInt(el.dataset.step, 10);
    el.classList.remove("active", "completed");
    el.removeAttribute("aria-current");
    if (!Number.isFinite(s)) return;
    const active = s === currentStep;
    const completed = s < currentStep;
    if (active) {
      el.classList.add("active");
      el.setAttribute("aria-current", "step");
    } else if (completed) {
      el.classList.add("completed");
    }
  });

  // Expand sections when entering their step
  const walletSection = $("walletSection");
  const collectionsSection = $("collectionsSection");
  if (currentStep === 0 && walletSection) {
    walletSection.classList.remove("collapsed");
    state.walletCollapsed = false;
  }
  if (currentStep === 2 && collectionsSection) collectionsSection.classList.remove("collapsed");
  if (currentStep === 3) {
    syncLayoutPickerActiveStates();
    applySettingsToLiveGrids();
    syncStageCaptionOverlay();
    syncGridRemoveImportedBtnVisibility();
  } else if (state.customImageRemoveMode) {
    setCustomImageRemoveMode(false);
  }

  syncHubBackButton();
  updateGuideGlow();

  if (scrollTop) {
    try {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (_) {
      window.scrollTo(0, 0);
    }
  }
}

function handleStepClick(stepIdx) {
  const targetStep = stepIdx + 1;

  if (targetStep < uiState.step) {
    uiState.step = targetStep;
    renderUI({ scrollTop: true });
    return;
  }

  if (targetStep === 1) {
    uiState.step = 1;
    renderUI({ scrollTop: true });
    return;
  }
  if (targetStep === 2 && state.wallets.length) {
    uiState.step = 2;
    renderUI({ scrollTop: true });
    return;
  }
  if (targetStep === 3 && (getSelectedChains().length || uiState.chain) && state.wallets.length && !isCustomGridMode()) {
    uiState.step = 3;
    renderUI({ scrollTop: true });
    return;
  }
  if (targetStep === 4) {
    if (isCustomGridMode() && (getSelectedCustomsForBuild().length > 0 || queryAllGridTiles().length > 0)) {
      uiState.step = 4;
      renderUI({ scrollTop: true });
      return;
    }
    if (uiState.chain && uiState.wallet) {
      uiState.step = 4;
      renderUI({ scrollTop: true });
    }
  }
}

function goToStep(step) {
  const prevStep = currentStep;
  uiState.step = Math.max(1, Math.min(4, step + 1));
  renderUI({ scrollTop: prevStep !== step });
}

/** Little Ollie Labs links hub (absolute so it works from /flexgrid/site/ or any deploy path). */
function syncHubBackButton() {
  const btn = $("hubBackBtn");
  if (!btn) return;
  btn.textContent = "← BACK";
  if (currentStep === 0) {
    btn.title = "Back to Links";
    btn.setAttribute("aria-label", "Back to Links");
  } else if (currentStep === 1) {
    btn.title = "Back to Wallet";
    btn.setAttribute("aria-label", "Back to Wallet");
  } else if (currentStep === 2) {
    btn.title = "Back to Find";
    btn.setAttribute("aria-label", "Back to Find");
  } else {
    btn.title = isCustomGridMode() ? "Back to Images" : "Back to Pick";
    btn.setAttribute("aria-label", isCustomGridMode() ? "Back to Images" : "Back to Pick");
  }
}

function onHubBackClick() {
  if (isAppV3()) {
    flexgridFlowBack();
    return;
  }
  if (currentStep === 0) {
    window.location.href = HUB_LINKS_PAGE;
    return;
  }
  if (currentStep === 1) {
    goToStep(0);
    return;
  }
  if (currentStep === 2) {
    goToStep(1);
    return;
  }
  goToStep(isCustomGridMode() ? 0 : 2);
}

function flexgridFlowBack() {
  if (isAppV3()) {
    flowBack();
    return;
  }
  const pane = getFlowPane();
  if (pane === "wallet" || pane === "paste") {
    window.location.href = HUB_LINKS_PAGE;
    return;
  }
  if (currentStep === 3) {
    goToStep(2);
    setFlowPane("pick");
    return;
  }
  flowBack();
}

function walletStepHasValidInput() {
  return parseWalletAddressesFromInput($("walletInput")?.value || "").length > 0;
}

function advanceFromWalletStep() {
  syncWalletRowsToLegacyTextarea();
  syncWalletsFromInput();
  if (!state.wallets.length) {
    setStatus("Enter at least one valid wallet address.");
    return;
  }
  uiState.wallet = state.wallets[0] || null;
  setStatus("");
  if (isAppV3()) {
    setFlowPane("pick");
    goToStep(1);
    try {
      renderPickGallery?.();
    } catch (_) {}
    return;
  }
  goToStep(1);
}

function syncCollectionsWizardUi() {
  const hasLoaded = (state.collections?.length || 0) > 0;
  const choice = $("fgLoadChoice");
  const card = $("collectionsCard");
  const loadBtn = $("loadBtn");
  if (currentStep === 2 && !isCustomGridMode()) {
    if (choice) {
      choice.classList.toggle("hidden", hasLoaded);
      choice.setAttribute("aria-hidden", hasLoaded ? "true" : "false");
    }
    if (card) {
      card.classList.toggle("hidden", !hasLoaded);
      card.classList.toggle("fg-collections-results", hasLoaded);
      card.setAttribute("aria-hidden", hasLoaded ? "false" : "true");
    }
    if (loadBtn && hasLoaded) loadBtn.removeAttribute("hidden");
    renderPresavedCollectionShortcuts();
    const chain = getSelectedChain() || String(state.chain || "eth");
    try {
      syncWalletScopeForChain(chain);
    } catch (_) {}
  }
  const walletNext = $("walletNextBtn");
  if (walletNext && currentStep === 0) {
    walletNext.disabled = !walletStepHasValidInput();
  }
  const letsGo = $("walletLetsGoBtn");
  if (letsGo && currentStep === 0) {
    letsGo.disabled = !walletStepHasValidInput();
  }
  const pickLead = $("fgPickLead");
  if (pickLead && currentStep === 2) {
    if (loadWalletsInFlight) pickLead.textContent = "Finding your goodies…";
    else if (hasLoaded) {
      pickLead.textContent = isAppV3()
        ? "Tap a collection to choose NFTs."
        : "Tap collections to include in your grid.";
    } else pickLead.textContent = "Finding your goodies…";
  }
}

function renderPresavedCollectionShortcuts() {
  const wrap = $("fgPresavedCollections");
  if (!wrap) return;
  const chain = getSelectedChain() || String(state.chain || "eth").toLowerCase();
  wrap.innerHTML = "";
  const known = knownCollectionsForChain(chain).slice(0, 8);
  for (const item of known) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "fg-presaved-pick";
    btn.textContent = item.name;
    btn.addEventListener("click", () => {
      try {
        document.querySelector('.fg-mode-btn[data-wallet-mode="collection"]')?.click();
      } catch (_) {}
      const scoped = $("scopedContractInput");
      const search = $("knownCollectionSearch");
      if (scoped) scoped.value = item.contract;
      if (search) search.value = item.name;
      const poly = $("polygonContractInput");
      if (poly) poly.value = item.contract;
      beginWalletLookupUi("Loading collection…");
      triggerLoadWallets({ immediate: true });
    });
    wrap.appendChild(btn);
  }
  wrap.hidden = known.length === 0;
}

// ---------- Guided glow (onboarding highlight) ----------
function setGuideGlow(ids = []) {
  const all = [
    "walletInput",
    "loadBtn",
    "controlsPanel",
    "collectionsList",
    "collectionSearch",
  ];

  // clear glow everywhere
  all.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.remove("guideGlow");
  });

  // apply glow to current targets
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.add("guideGlow");
  });
}

// Call this any time state changes
function updateGuideGlow() {
  const gridHasTiles = queryAllGridTiles().length > 0;

  // Clear primaryCTA from all CTA buttons
  ["loadBtn", "gridBuildBtn", "gridExportBtn", "customGridBuildBtn", "customGridChooseBtn"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.remove("primaryCTA");
  });

  if (isCustomGridMode()) {
    const count = getSelectedCustomsForBuild().length;
    if (currentStep === 1 && count === 0) {
      setGuideGlow(["customGridChooseBtn"]);
      $("customGridChooseBtn")?.classList.add("primaryCTA");
      return;
    }
    if (currentStep === 1 && count > 0 && !gridHasTiles) {
      setGuideGlow(["customGridBuildBtn"]);
      $("customGridBuildBtn")?.classList.add("primaryCTA");
      return;
    }
    if (gridHasTiles) {
      setGuideGlow(["gridExportBtn"]);
      $("gridExportBtn")?.classList.add("primaryCTA");
      return;
    }
    setGuideGlow([]);
    return;
  }

  const hasWallets = state.wallets.length > 0;
  const hasLoadedWallets = state.collections.length > 0;
  const controlsVisible = currentStep === 2;
  const hasOneOrMoreForBuild = hasItemsForBuild();

  // Empty states
  const walletEmpty = $("walletEmptyState");
  const walletHint = document.querySelector(".walletHint");
  if (walletEmpty) walletEmpty.style.display = hasWallets ? "none" : "";
  if (walletHint) walletHint.style.display = hasWallets ? "" : "none";

  const collEmpty = $("collectionsEmptyState");
  if (collEmpty && (controlsVisible || hasLoadedWallets)) {
    collEmpty.style.display = state.collections.length > 0 ? "none" : "";
  } else if (collEmpty) collEmpty.style.display = "none";

  if (currentStep === 0) {
    if (!hasWallets) setGuideGlow(["walletInput"]);
    else setGuideGlow(["walletNextBtn"]);
    $("walletNextBtn")?.classList.toggle("primaryCTA", hasWallets);
    return;
  }

  if (currentStep === 1) {
    if (document.body.classList.contains("fg-product")) {
      setGuideGlow(["fgFindContinueBtn"]);
      $("fgFindContinueBtn")?.classList.add("primaryCTA");
    } else {
      const chainNext = $("chainNextBtn");
      if (getSelectedChains().length) {
        setGuideGlow(["chainNextBtn"]);
        chainNext?.classList.add("primaryCTA");
      } else {
        setGuideGlow([]);
      }
    }
    return;
  }

  // 1) No wallets yet -> highlight wallet textarea
  if (!hasWallets) {
    setGuideGlow(["walletInput"]);
    return;
  }

  // 2) Wallet(s) added but not loaded yet -> highlight load on collections step
  if (hasWallets && !hasLoadedWallets && controlsVisible) {
    setGuideGlow(["fgLoadWholeWallet"]);
    $("fgLoadWholeWallet")?.classList.add("primaryCTA");
    return;
  }

  // 3) Wallets loaded, no selection for build -> highlight search (green ring)
  if (controlsVisible && !hasOneOrMoreForBuild) {
    setGuideGlow(["collectionSearch"]);
    return;
  }

  // 4) At least one collection has NFTs selected for build -> highlight build
  if (hasOneOrMoreForBuild && !gridHasTiles) {
    setGuideGlow(["gridBuildBtn"]);
    const buildBtn = $("gridBuildBtn");
    if (buildBtn) buildBtn.classList.add("primaryCTA");
    return;
  }

  // 5) Grid built -> highlight export
  if (gridHasTiles) {
    setGuideGlow(["gridExportBtn"]);
    const exportBtn = $("gridExportBtn");
    if (exportBtn) exportBtn.classList.add("primaryCTA");
    return;
  }

  setGuideGlow([]);
}

function getSelectedCustomsForBuild() {
  const ids = state.selectedCustomImageIds;
  if (!ids?.size || !state.customImages?.length) return [];
  return state.customImages.filter((c) => ids.has(c.id));
}

function hasItemsForBuild() {
  syncSelectedKeysFromSelection();
  return state.selectedKeys.size > 0 || getSelectedCustomsForBuild().length > 0;
}

/** Sorted NFT grid items + selected custom images (NFTs first, then customs). */
function getMergedSortedGridItems() {
  const nfts = flattenItems(getSelectedCollections());
  const customs = getSelectedCustomsForBuild();
  return [...nfts, ...customs];
}

/** Manual selection modal: draft only until Confirm */
let manualModal = {
  collectionKey: null,
  draftKeys: null,
  overlay: null,
  /** { total, settled, failed } — previews with real URLs only */
  imageLoadState: null,
  /** NFT list not ready yet — show waiting UI and poll */
  waitingForNfts: false,
  _nftPollTid: null,
  _nftPollAttempts: 0,
  /** getNFTSelectionKey -> "ok" | "fail" — first load terminal state (for virtual remount + progress) */
  previewKeyOutcome: null,
  /** Keys whose last resolved preview failed */
  _previewFailedKeys: null,
  _virtualRaf: null,
  _virtualScrollEl: null,
  _virtualOnScroll: null,
  _virtualOnResize: null,
  _virtualResizeObserver: null,
  _virtualSliceEl: null,
  _virtualLayout: null,
  _virtualLastRange: null,
  /** Active collection object for virtual indices (single ref; no duplicate NFT arrays). */
  _virtualCollection: null,
  /** Scroll-thrash guard: pause expanding mounted previews until user taps resume. */
  _manualLoadPaused: false,
  _sliceRebuildMs: null,
};

function destroyManualModalVirtualizer() {
  if (manualModal._virtualRaf != null) {
    try {
      cancelAnimationFrame(manualModal._virtualRaf);
    } catch (_) {}
    manualModal._virtualRaf = null;
  }
  const scroll = manualModal._virtualScrollEl;
  if (scroll && manualModal._virtualOnScroll) {
    try {
      scroll.removeEventListener("scroll", manualModal._virtualOnScroll);
    } catch (_) {}
  }
  manualModal._virtualScrollEl = null;
  manualModal._virtualOnScroll = null;
  if (manualModal._virtualOnResize) {
    try {
      window.removeEventListener("resize", manualModal._virtualOnResize);
    } catch (_) {}
    manualModal._virtualOnResize = null;
  }
  if (manualModal._virtualResizeObserver) {
    try {
      manualModal._virtualResizeObserver.disconnect();
    } catch (_) {}
    manualModal._virtualResizeObserver = null;
  }
  manualModal._virtualSliceEl = null;
  manualModal._virtualLayout = null;
  manualModal._virtualLastRange = null;
  manualModal._virtualCollection = null;
  manualModal._manualLoadPaused = false;
  manualModal._sliceRebuildMs = null;
  const pauseEl = document.getElementById("manualSelectionPauseBanner");
  if (pauseEl) pauseEl.remove();
}

/** Match `.manual-selection-grid` + breakpoints: auto-fill minmax(72|88px, 1fr). */
function computeManualModalGridMetrics(gridEl) {
  const w = Math.max(1, gridEl?.clientWidth || 0) || 300;
  const narrow = typeof window.matchMedia === "function" && window.matchMedia("(max-width: 520px)").matches;
  const minCol = narrow ? 72 : 88;
  const gap = narrow ? 8 : 10;
  const cols = Math.max(1, Math.floor((w + gap) / (minCol + gap)));
  const cellSize = (w - gap * (cols - 1)) / cols;
  const rowStride = cellSize + gap;
  return { cols, gap, minCol, cellSize, rowStride, width: w };
}

function manualModalVirtualBufferRows() {
  if (isIOS()) return 1;
  if (typeof window.innerWidth === "number" && window.innerWidth < 520) return 2;
  return 3;
}

function scheduleManualModalVirtualUpdate() {
  if (manualModal._virtualRaf != null) return;
  manualModal._virtualRaf = requestAnimationFrame(() => {
    manualModal._virtualRaf = null;
    renderManualModalVirtualSlice();
  });
}

function detachManualModalNFTCell(cell) {
  if (!cell) return;
  const img = cell.querySelector("img");
  if (!img) return;
  try {
    img.onload = null;
    img.onerror = null;
  } catch (_) {}
  try {
    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
    img.removeAttribute("src");
    img.src = "";
  } catch (_) {}
}

function finalizeManualPreviewKey(nftKey, outcome) {
  const out = outcome === "ok" ? "ok" : "fail";
  if (!nftKey) return;
  const om = manualModal.previewKeyOutcome;
  if (!om || om.has(nftKey)) return;
  om.set(nftKey, out);
  if (out === "fail") manualModal._previewFailedKeys?.add(nftKey);
  else manualModal._previewFailedKeys?.delete(nftKey);
  const st = manualModal.imageLoadState;
  if (st) {
    st.settled++;
    updateManualModalLoadProgress();
  }
}

function createManualModalNFTCell(collection, nftIndex, k, cellPx) {
  const nft = collection?.nfts?.[nftIndex];
  if (!nft) return null;
  const cell = document.createElement("button");
  cell.type = "button";
  cell.className = "manual-nft-tile";
  cell.dataset.nftKey = k;
  if (manualModal.draftKeys?.has(k)) cell.classList.add("manual-nft-tile--selected");

  const img = document.createElement("img");
  img.alt = "";
  img.loading = "lazy";
  img.decoding = "async";
  try {
    if ("fetchPriority" in img) img.fetchPriority = "low";
  } catch (_) {}
  img.referrerPolicy = "no-referrer";
  img.crossOrigin = "anonymous";
  const dpr = typeof window.devicePixelRatio === "number" && window.devicePixelRatio > 0 ? Math.min(2, window.devicePixelRatio) : 1;
  const cs = Math.max(48, Math.round(cellPx || 88));
  const attrPx = Math.min(512, Math.ceil(cs * dpr));
  try {
    img.width = attrPx;
    img.height = attrPx;
    img.setAttribute("sizes", `${cs}px`);
  } catch (_) {}

  const retryBtn = document.createElement("button");
  retryBtn.type = "button";
  retryBtn.className = "manual-nft-tile-retry";
  retryBtn.textContent = "↻";
  retryBtn.title = "Retry loading image";
  retryBtn.setAttribute("aria-label", "Retry loading image");
  retryBtn.hidden = true;
  retryBtn.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    retryManualModalImage(img, nft, retryBtn, cell);
  });

  const src = modalThumbSrcForNFT(nft);
  const isPlaceholder = !src || src === TILE_PLACEHOLDER_SRC;

  cell.appendChild(img);
  cell.appendChild(retryBtn);
  cell.addEventListener("click", (e) => {
    if (e.target.closest(".manual-nft-tile-retry")) return;
    e.stopPropagation();
    toggleManualNFTSelection(k);
  });

  if (!isPlaceholder) {
    void startManualModalThumbnailLoad(img, cell, retryBtn, nft, { isRetry: false });
  } else {
    img.src = src;
  }
  return cell;
}

function ensureManualModalPauseBanner(scroll) {
  if (!scroll) return null;
  let el = document.getElementById("manualSelectionPauseBanner");
  if (el) return el;
  el = document.createElement("div");
  el.id = "manualSelectionPauseBanner";
  el.className = "manual-selection-pause-banner hidden";
  el.setAttribute("role", "status");
  const wrap = document.createElement("div");
  wrap.className = "manual-selection-pause-banner-inner";
  const msg = document.createElement("span");
  msg.className = "manual-selection-pause-banner-msg";
  msg.textContent = "Loading previews paused to save memory.";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn btnSmall manual-selection-pause-banner-btn";
  btn.textContent = "Tap to resume";
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    manualModal._manualLoadPaused = false;
    manualModal._sliceRebuildMs = [];
    manualModal._virtualLastRange = null;
    el.classList.add("hidden");
    scheduleManualModalVirtualUpdate();
  });
  wrap.appendChild(msg);
  wrap.appendChild(btn);
  el.appendChild(wrap);
  scroll.appendChild(el);
  return el;
}

function renderManualModalVirtualSlice() {
  const scroll = manualModal._virtualScrollEl;
  const grid = document.getElementById("manualSelectionGrid");
  const layout = manualModal._virtualLayout;
  const slice = manualModal._virtualSliceEl;
  const collection = manualModal._virtualCollection;
  if (!scroll || !grid || !layout || !slice || !collection) return;

  const n = layout.itemIndices.length;
  const metrics = computeManualModalGridMetrics(grid);
  if (
    metrics.cols !== layout.cols ||
    Math.abs(metrics.cellSize - layout.cellSize) > 0.5 ||
    Math.abs(metrics.rowStride - layout.rowStride) > 0.5
  ) {
    layout.cols = metrics.cols;
    layout.gap = metrics.gap;
    layout.minCol = metrics.minCol;
    layout.cellSize = metrics.cellSize;
    layout.rowStride = metrics.rowStride;
    layout.width = metrics.width;
    layout.totalRows = Math.max(1, Math.ceil(n / layout.cols));
    const totalH = layout.totalRows * layout.rowStride - layout.gap;
    grid.style.minHeight = `${Math.max(0, totalH)}px`;
    slice.style.gridTemplateColumns = `repeat(${layout.cols}, 1fr)`;
    slice.style.gap = `${layout.gap}px`;
    manualModal._virtualLastRange = null;
  }

  const st = scroll.scrollTop;
  const vh = scroll.clientHeight;
  const rs = layout.rowStride || 1;
  const buf = manualModalVirtualBufferRows();
  let firstRow = Math.floor(st / rs);
  firstRow = Math.max(0, firstRow - buf);
  let lastRow = Math.ceil((st + vh) / rs) - 1 + buf;
  lastRow = Math.min(layout.totalRows - 1, lastRow);

  const maxCells = manualModalMaxDomCells();
  const maxRows = Math.max(1, Math.ceil(maxCells / layout.cols));
  if (lastRow - firstRow + 1 > maxRows) {
    const midRow = Math.floor((st + vh * 0.5) / rs);
    const half = Math.floor(maxRows / 2);
    firstRow = Math.max(0, midRow - half);
    lastRow = Math.min(layout.totalRows - 1, firstRow + maxRows - 1);
    if (lastRow - firstRow + 1 < maxRows) firstRow = Math.max(0, lastRow - maxRows + 1);
  }

  if (
    manualModal._virtualLastRange &&
    manualModal._virtualLastRange.fr === firstRow &&
    manualModal._virtualLastRange.lr === lastRow &&
    manualModal._virtualLastRange.paused === !!manualModal._manualLoadPaused
  ) {
    const pb = ensureManualModalPauseBanner(scroll);
    if (pb) pb.classList.toggle("hidden", !manualModal._manualLoadPaused);
    return;
  }

  const now = performance.now();
  if (!manualModal._manualLoadPaused) {
    if (!Array.isArray(manualModal._sliceRebuildMs)) manualModal._sliceRebuildMs = [];
    manualModal._sliceRebuildMs.push(now);
    manualModal._sliceRebuildMs = manualModal._sliceRebuildMs.filter((t) => now - t < 2000);
    if (manualModal._sliceRebuildMs.length > 18) {
      manualModal._manualLoadPaused = true;
      manualModal._sliceRebuildMs = [];
    }
  }

  manualModal._virtualLastRange = { fr: firstRow, lr: lastRow, paused: !!manualModal._manualLoadPaused };

  slice.querySelectorAll(".manual-nft-tile").forEach((el) => detachManualModalNFTCell(el));
  slice.innerHTML = "";

  const firstIdx = firstRow * layout.cols;
  const lastIdx = Math.min(n - 1, (lastRow + 1) * layout.cols - 1);
  const frag = document.createDocumentFragment();
  for (let i = firstIdx; i <= lastIdx && i < n; i++) {
    const ni = layout.itemIndices[i];
    const nft = collection.nfts[ni];
    const key = getNFTSelectionKey(nft);
    if (!key) continue;
    const cell = createManualModalNFTCell(collection, ni, key, layout.cellSize);
    if (cell) frag.appendChild(cell);
  }
  slice.appendChild(frag);

  slice.style.top = `${firstRow * rs}px`;

  const pb = ensureManualModalPauseBanner(scroll);
  if (pb) pb.classList.toggle("hidden", !manualModal._manualLoadPaused);
}

function wireManualModalVirtualizer(grid, collection) {
  const scroll = manualModal.overlay?.querySelector(".manual-selection-scroll");
  if (!scroll || !grid) return;

  const modalShell = manualModal.overlay?.querySelector(".manual-selection-modal");
  if (modalShell) modalShell.classList.toggle("manual-selection-modal--ios-perf", isIOS());

  manualModal._virtualScrollEl = scroll;
  manualModal._virtualOnScroll = () => scheduleManualModalVirtualUpdate();
  scroll.addEventListener("scroll", manualModal._virtualOnScroll, { passive: true });

  manualModal._virtualOnResize = () => {
    manualModal._virtualLastRange = null;
    scheduleManualModalVirtualUpdate();
  };
  window.addEventListener("resize", manualModal._virtualOnResize);

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      manualModal._virtualLastRange = null;
      scheduleManualModalVirtualUpdate();
    });
    try {
      ro.observe(grid);
      manualModal._virtualResizeObserver = ro;
    } catch (_) {}
  }

  requestAnimationFrame(() => {
    if (manualModal.collectionKey !== collection.key) return;
    scheduleManualModalVirtualUpdate();
  });
}

const MANUAL_MODAL_NFT_POLL_MS = 320;
const MANUAL_MODAL_NFT_POLL_MAX = 140;

function clearManualModalNftPoll() {
  if (manualModal._nftPollTid != null) {
    clearTimeout(manualModal._nftPollTid);
    manualModal._nftPollTid = null;
  }
  manualModal._nftPollAttempts = 0;
}

function scheduleManualModalNftPoll() {
  clearManualModalNftPoll();
  const tick = () => {
    manualModal._nftPollTid = null;
    const key = manualModal.collectionKey;
    if (!key || !manualModal.overlay || manualModal.overlay.classList.contains("hidden")) return;
    const c = state.collections.find((x) => x.key === key);
    const n = (c?.nfts || []).length;
    if (n > 0) {
      manualModal.waitingForNfts = false;
      renderManualSelectionModalGrid(c);
      return;
    }
    manualModal._nftPollAttempts++;
    if (manualModal._nftPollAttempts >= MANUAL_MODAL_NFT_POLL_MAX) {
      manualModal.waitingForNfts = false;
      const grid = document.getElementById("manualSelectionGrid");
      if (grid && !grid.querySelector(".manual-nft-tile")) {
        grid.innerHTML = "";
        const err = document.createElement("div");
        err.className = "manual-selection-nfts-waiting manual-selection-nfts-waiting--timeout";
        err.innerHTML =
          "<p class=\"manual-selection-nfts-waiting-title\">No NFTs showed up in time</p>" +
          "<p class=\"manual-selection-nfts-waiting-hint\">Try <strong>🔍 LOAD WALLET</strong> again, or close and tap <strong>Select Manually</strong> once your collections finish loading.</p>";
        grid.appendChild(err);
      }
      updateManualModalLoadProgress();
      return;
    }
    manualModal._nftPollTid = setTimeout(tick, MANUAL_MODAL_NFT_POLL_MS);
  };
  manualModal._nftPollTid = setTimeout(tick, MANUAL_MODAL_NFT_POLL_MS);
}

/** After collections list re-renders (e.g. logos), fill manual grid if it was waiting on NFTs. */
function maybeRefreshManualModalGrid() {
  const key = manualModal.collectionKey;
  if (!key || !manualModal.overlay || manualModal.overlay.classList.contains("hidden")) return;
  if (!manualModal.waitingForNfts) return;
  const c = state.collections.find((x) => x.key === key);
  const n = (c?.nfts || []).length;
  if (n === 0) return;
  clearManualModalNftPoll();
  manualModal.waitingForNfts = false;
  renderManualSelectionModalGrid(c);
}

/** Title + collection logo in manual picker (updates when list re-renders / logo loads). */
function syncManualSelectionModalHeader() {
  const key = manualModal.collectionKey;
  if (!key || !manualModal.overlay || manualModal.overlay.classList.contains("hidden")) return;
  const c = state.collections.find((x) => x.key === key);
  if (!c) return;
  const title = document.getElementById("manualSelectionTitle");
  if (title) title.textContent = shortenForDisplay(c.name) || "Collection";
}

function getNFTSelectionKey(nft) {
  if (!nft || typeof nft !== "object") return "";
  if (nft._instanceId != null && String(nft._instanceId).length) return String(nft._instanceId);
  const addr = (
    nft._contractAddress ||
    nft?.contract?.address ||
    nft?.collection?.address ||
    nft?.contractAddress ||
    ""
  )
    .toString()
    .trim()
    .toLowerCase();
  const tid = (
    nft._tokenId ??
    nft?.tokenId ??
    nft?.token_id ??
    nft?.id?.tokenId ??
    nft?.id ??
    ""
  )
    .toString()
    .trim();
  return addr && tid ? `${addr}:${tid}` : "";
}

function syncSelectedKeysFromSelection() {
  const next = new Set();
  for (const c of state.collections) {
    const key = c.key;
    const mode = state.selectionModeByCollection[key] || "none";
    const nfts = c.nfts || [];
    if (mode === "all" && nfts.length > 0) next.add(key);
    else if (mode === "manual") {
      const set = state.selectedNFTsByCollection[key];
      if (set && set.size > 0) next.add(key);
    }
  }
  state.selectedKeys = next;
}

function getEffectiveCollectionForBuild(c) {
  const key = c.key;
  const mode = state.selectionModeByCollection[key] || "none";
  const nfts = c.nfts || [];
  if (mode === "none" || nfts.length === 0) return null;
  if (mode === "all") return { ...c, nfts: nfts.slice() };
  if (mode === "manual") {
    const keySet = state.selectedNFTsByCollection[key];
    if (!keySet || keySet.size === 0) return null;
    const filtered = nfts.filter((nft) => keySet.has(getNFTSelectionKey(nft)));
    if (filtered.length === 0) return null;
    return { ...c, nfts: filtered };
  }
  return null;
}

function getSelectedCollections() {
  const out = [];
  for (const c of state.collections) {
    const eff = getEffectiveCollectionForBuild(c);
    if (eff) out.push(eff);
  }
  return out;
}

/** Shown inline next to collection name when something is selected; empty when none / no selection. */
function getCollectionSelectionInlineSuffix(c) {
  const key = c.key;
  const mode = state.selectionModeByCollection[key] || "none";
  const total = c.count ?? c.nfts?.length ?? 0;
  if (total === 0) return "";
  if (mode === "none") return "";
  if (mode === "all") return "· All selected";
  if (mode === "manual") {
    const n = state.selectedNFTsByCollection[key]?.size ?? 0;
    if (n === 0) return "";
    return `· ${n} NFT${n === 1 ? "" : "s"}`;
  }
  return "";
}

function resetCollectionSelectionState() {
  state.selectionModeByCollection = {};
  state.selectedNFTsByCollection = {};
  state.selectedKeys = new Set();
  state.includeCollectionLogoInBuild = new Set();
  state.gridCollectionOrder = [];
}

function notifyBuildAffectedByLogoOrCollectionChange() {
  if (currentStep === 3 && queryAllGridTiles().length > 0) {
    setBuildGridNeedsRebuild(true);
  }
}


/** Keep `state.chain` / `state.host` in sync with the Chain dropdown so loads never use a stale chain. */
function applyChainSelectionFromDom() {
  const sel = $("chainSelect");
  if (!sel) return;
  const raw = String(sel.value || "").trim().toLowerCase();
  if (!raw) return;
  if (raw === "solana") {
    state.chain = "solana";
    uiState.chain = "solana";
    syncChainStepUi("solana");
    return;
  }
  if (raw === "apechain") {
    state.chain = "apechain";
    state.host = null;
    uiState.chain = "apechain";
    syncChainStepUi("apechain");
    console.log("[FlexGrid] Chain UI synced to state:", state.chain, "(NFTs via Moralis on Worker)");
    return;
  }
  const host = ALCHEMY_HOST[raw];
  if (!host) return;
  state.chain = raw;
  state.host = host;
  uiState.chain = raw;
  syncChainStepUi(raw);
  console.log("[FlexGrid] Chain UI synced to state:", state.chain);
}

// ---------- Build cache-buster (GRID only) ----------
let BUILD_ID = Date.now();

// ---------- Global image cache (reuse loaded images) ----------
const imageCache = new Map();
/** `getNFTSelectionKey` → last verified winning image URL from manual picker or grid */
const resolvedImageBySelectionKey = new Map();

// ---------- Concurrent load limiter (prevents network overload) ----------
/** Higher than before, but capped to avoid CDN/worker stampede causing synchronized onerror bursts. */
let activeLoads = 0;
const loadQueue = [];

function getMaxConcurrentLoads() {
  return state?.whaleMode ? MAX_CONCURRENT_LOADS_WHALE : MAX_CONCURRENT_LOADS_DEFAULT;
}

function queueImageLoad(fn) {
  return new Promise((resolve, reject) => {
    loadQueue.push({ fn, resolve, reject });
    processQueue();
  });
}

function processQueue() {
  if (activeLoads >= getMaxConcurrentLoads() || loadQueue.length === 0) return;
  const { fn, resolve, reject } = loadQueue.shift();
  activeLoads++;
  fn()
    .then(resolve)
    .catch(reject)
    .finally(() => {
      activeLoads--;
      processQueue();
    });
}

function setImgCORS(imgEl, enabled) {
  try {
    if (!imgEl) return;
    if (enabled) {
      imgEl.crossOrigin = "anonymous";
    } else {
      imgEl.removeAttribute("crossorigin");
      imgEl.crossOrigin = null;
    }
  } catch (_) {}
}


function isGridSlotEmpty(it) {
  return !it || it === GRID_EMPTY_SENTINEL || it._gridEmpty === true;
}

function buildClassicPaddedItems(items, totalSlots) {
  const src = (items || []).slice(0, totalSlots);
  if (src.some(isGridSlotEmpty)) {
    const out = src.slice();
    while (out.length < totalSlots) out.push(GRID_EMPTY_SENTINEL);
    return out.slice(0, totalSlots);
  }
  const dense = src.filter((it) => !isGridSlotEmpty(it));
  const out = [];
  for (let i = 0; i < totalSlots; i++) {
    out.push(i < dense.length ? dense[i] : GRID_EMPTY_SENTINEL);
  }
  return out;
}

/** @param {string} orderIndexStr */
function makeGridTileForClassicSlot(item, orderIndexStr) {
  if (isGridSlotEmpty(item)) {
    const t = makeFillerTile();
    t.dataset.orderIndex = orderIndexStr;
    t.title = "Empty slot — drag an NFT here to leave a gap or start a new row";
    return t;
  }
  const t = makeNFTTile(item);
  t.dataset.orderIndex = orderIndexStr;
  return t;
}

function showDonationPopup() {
  try {
    const existing = document.querySelector(".donation-modal");
    if (existing) existing.remove();
  } catch (_) {}

  const address = "0x19d72c2e078fab2dbc70a664e18061dc06eb0fe3";
  const modal = document.createElement("div");
  modal.className = "donation-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.innerHTML = `
    <div class="donation-content" role="document">
      <button class="donation-close-x" type="button" aria-label="Close">×</button>
      <img
        class="donation-header flexgrid-modal-banner"
        src="src/assets/images/header.webp"
        alt=""
        aria-hidden="true"
        decoding="async"
        onerror="this.onerror=null;this.src='src/assets/images/header.png';"
      />
      <div class="donation-body">
        <h2 class="donation-title">Thanks for using FlexGrid!</h2>
        <p class="donation-text">
          If you enjoyed this and want to help us keep improving,
          feel free to send a donation.
        </p>

        <div class="wallet-box">
          <span class="wallet-label">Donation wallet</span>
          <span id="walletAddress" class="wallet-address">${escapeHtml(address)}</span>
          <button id="copyWalletBtn" class="btn btnSmall" type="button">📋 Copy</button>
        </div>

        <button id="closeDonationModal" class="btn" type="button">Close</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const close = () => {
    try {
      modal.remove();
    } catch (_) {}
  };

  modal.addEventListener("click", (e) => {
    if (e.target === modal) close();
  });
  const panel = modal.querySelector(".donation-content");
  if (panel) panel.addEventListener("click", (e) => e.stopPropagation());

  const closeX = modal.querySelector(".donation-close-x");
  if (closeX) closeX.addEventListener("click", close);
  const closeBtn = modal.querySelector("#closeDonationModal");
  if (closeBtn) closeBtn.addEventListener("click", close);

  const copyBtn = modal.querySelector("#copyWalletBtn");
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const txt = address;
      let ok = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(txt);
          ok = true;
        }
      } catch (_) {}
      if (!ok) {
        try {
          const ta = document.createElement("textarea");
          ta.value = txt;
          ta.setAttribute("readonly", "true");
          ta.style.position = "fixed";
          ta.style.left = "-9999px";
          document.body.appendChild(ta);
          ta.select();
          ok = document.execCommand("copy");
          ta.remove();
        } catch (_) {}
      }
      const prev = copyBtn.textContent;
      copyBtn.textContent = ok ? "✅ Copied!" : "⚠️ Copy failed";
      setTimeout(() => {
        try {
          copyBtn.textContent = prev || "📋 Copy";
        } catch (_) {}
      }, 2000);
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  }, { once: true });
}

function updateImageProgress() {
  const { total, loaded, failed, retrying } = state.imageLoadState;

  const barWrap = document.getElementById("imageProgressBarWrap");
  const bar = document.getElementById("imageProgressBar");
  const retryBtn = document.getElementById("retryBtn");
  const stageLoadBar = document.getElementById("gridStageImageLoading");

  const stageFill = document.getElementById("gridStageImageLoadingBarFill");
  const stageHint = document.querySelector(".grid-stage-image-loading-hint");

  if (total === 0) {
    if (barWrap) barWrap.style.display = "none";
    if (retryBtn) retryBtn.classList.remove("pulseAlert");
    const rb = $("removeUnloadedBtn");
    if (rb) rb.style.display = "none";
    if (stageLoadBar) {
      stageLoadBar.classList.add("grid-stage-image-loading--empty");
      stageLoadBar.classList.remove("grid-stage-image-loading--busy", "grid-stage-image-loading--done");
    }
    if (stageFill) {
      stageFill.style.width = "0%";
      stageFill.classList.remove("indeterminate");
    }
    /* Avoid stale “All images loaded” from a previous build when this grid has zero image loads. */
    const stageHint = document.querySelector(".grid-stage-image-loading-hint");
    if (stageHint) stageHint.textContent = "Loading images…";
    return;
  }

  const settled = Math.min(total, loaded + failed);
  const progress = Math.round((settled / total) * 100);
  const isComplete = settled >= total && failed === 0;
  let statusMsg = isComplete
    ? `${loaded} of ${total} images ready`
    : `${settled} of ${total} images ready`;
  if (failed > 0) statusMsg = `${loaded} loaded · ${failed} couldn't be retrieved`;
  if (retrying > 0) statusMsg += " · retrying…";

  setStatus(statusMsg);

  /* Top-of-grid: red→green progress bar while images settle */
  if (stageLoadBar) {
    stageLoadBar.classList.remove("grid-stage-image-loading--empty");
    const busy = settled < total;
    stageLoadBar.classList.toggle("grid-stage-image-loading--busy", busy);
    stageLoadBar.classList.toggle("grid-stage-image-loading--done", !busy);
    if (stageFill) {
      stageFill.classList.remove("indeterminate");
      stageFill.style.width = `${progress}%`;
    }
    if (stageHint) {
      if (settled >= total) {
        let missingTiles = 0;
        try {
          missingTiles = document.querySelectorAll(".tile.isMissing").length;
        } catch (_) {}
        const needAttention = Math.max(failed, missingTiles);
        stageHint.textContent =
          needAttention > 0
            ? `Finished — ${needAttention} image(s) need attention. ${RETRY_MISSING_BUTTON_HINT}`
            : "All images loaded";
      } else {
        stageHint.textContent =
          failed > 0
            ? `Loading images… ${settled}/${total} — ${failed} need attention · ${RETRY_MISSING_BUTTON_HINT}`
            : `Loading images… ${settled}/${total}`;
      }
    }
  }

  /* Legacy left-panel elements */
  if (barWrap) barWrap.style.display = "";
  if (bar) bar.style.width = progress + "%";

  if (retryBtn) {
    if (failed > 0) retryBtn.classList.add("pulseAlert");
    else retryBtn.classList.remove("pulseAlert");
  }
  const removeUnloadedBtn = $("removeUnloadedBtn");
  if (removeUnloadedBtn) {
    removeUnloadedBtn.style.display = failed > 0 ? "" : "none";
  }
  syncProductGridExportState();
  updateProductFlexMissingActions();
}

/** Keep product flex Download/GIF enabled after auto-build (enableButtons() must not stomp). */
function syncProductGridExportState() {
  if (!isAppV3() || getFlowPane() !== "flex") return;
  const hasGrid = queryAllGridTiles().length > 0;
  syncGridFooterButtons(!hasItemsForBuild(), !hasGrid);
}

function updateProductFlexMissingActions() {
  let missingTiles = 0;
  try {
    missingTiles = document.querySelectorAll(".tile.isMissing").length;
  } catch (_) {}
  const show = missingTiles > 0 && isAppV3() && getFlowPane() === "flex";
  const retry = $("fgRetryMissingBtn");
  const rem = $("fgRemoveMissingBtn");
  if (retry) {
    retry.hidden = !show;
    retry.classList.toggle("fg-btn--pulse", show);
  }
  if (rem) rem.hidden = !show;
}

function syncGridFooterButtons(buildDisabled, exportDisabled) {
  const gridBuild = $("gridBuildBtn");
  const gridExport = $("gridExportBtn");
  const gridGif = $("gridGifBtn");
  const exportTop = $("gridExportBtnTop");
  const fgCount = $("fgSelectedCount");
  const fgEditorCount = $("fgEditorNftCount");
  const selected = state.selectedKeys?.size ?? 0;
  if (fgCount) fgCount.textContent = `${selected} NFT${selected === 1 ? "" : "s"} selected`;
  if (fgEditorCount) fgEditorCount.textContent = selected ? `${selected} NFTs in grid` : "";
  if (gridBuild != null) gridBuild.disabled = buildDisabled ?? !hasItemsForBuild();
  if (gridExport != null) gridExport.disabled = exportDisabled ?? true;
  if (gridGif != null) gridGif.disabled = exportDisabled ?? true;
  if (exportTop != null) exportTop.disabled = exportDisabled ?? true;
  const fgDl = $("fgDownloadBtn");
  const fgGif = $("fgGifBtn");
  const fgCreate = $("fgCreateGridBtn");
  if (fgDl != null) fgDl.disabled = exportDisabled ?? true;
  if (fgGif != null) fgGif.disabled = exportDisabled ?? true;
  if (fgCreate != null) fgCreate.disabled = buildDisabled ?? !hasItemsForBuild();
  if (isAppV3() && fgCount) {
    const n = state.selectedKeys?.size ?? 0;
    fgCount.textContent = n ? `${n} selected` : "None selected yet";
  }
}
function enableButtons() {
  const walletNextBtn = $("walletNextBtn");
  if (walletNextBtn && currentStep === 0) {
    walletNextBtn.disabled = !walletStepHasValidInput();
  }
  const continueWallet = $("fgContinueWallet");
  if (continueWallet && currentStep === 0 && isAppV3()) {
    continueWallet.disabled = !walletStepHasValidInput();
  }
  const loadBtn = $("loadBtn");
  const buildBtn = $("gridBuildBtn");
  const exportBtn = $("gridExportBtn");
  const gifBtn = $("gridGifBtn");

  const hasWallets = state.wallets.length > 0;
  const ch = getWalletParseChain();
  const scopeOk = isReadyForWalletLoad(ch);
  if (loadBtn) loadBtn.disabled = loadWalletsInFlight || !hasWallets || !scopeOk;
  const polySave = $("polygonSaveCollectionBtn");
  if (polySave) {
    polySave.disabled = !(ch === "polygon" && hasWallets && scopeOk);
  }
  syncSelectedKeysFromSelection();
  const buildDisabled = !hasItemsForBuild();
  const onProductFlexGrid = isAppV3() && getFlowPane() === "flex" && queryAllGridTiles().length > 0;
  if (buildBtn) buildBtn.disabled = buildDisabled;
  if (exportBtn) exportBtn.disabled = !onProductFlexGrid;
  if (gifBtn) gifBtn.disabled = !onProductFlexGrid;
  syncGridFooterButtons(buildDisabled, !onProductFlexGrid);

  updateGuideGlow();
}

function setGridColumns(cols) {
  const grid = $("grid");
  if (grid) grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
}


// ---------- URL helpers ----------
function tryParseJsonObject(val) {
  if (val == null) return null;
  if (typeof val === "object") return val;
  if (typeof val !== "string") return null;
  const t = val.trim();
  if (!t || (t[0] !== "{" && t[0] !== "[")) return null;
  try {
    const o = JSON.parse(t);
    return typeof o === "object" && o !== null ? o : null;
  } catch {
    return null;
  }
}

/** Alchemy v2/v3 may ship `metadata` as a stringified JSON blob. */
function mergedNFTMetadata(nft) {
  const m0 = tryParseJsonObject(nft?.metadata) || (typeof nft?.metadata === "object" && nft.metadata ? nft.metadata : {});
  const m1 = tryParseJsonObject(nft?.rawMetadata) || (typeof nft?.rawMetadata === "object" && nft.rawMetadata ? nft.rawMetadata : {});
  const m2 = tryParseJsonObject(nft?.raw?.metadata) || (typeof nft?.raw?.metadata === "object" && nft.raw?.metadata ? nft.raw.metadata : {});
  return { ...m0, ...m1, ...m2 };
}

/** Moralis / gateways sometimes emit protocol-relative URLs or a broken `https:///2F…` prefix. */
function repairBrokenImageUrl(url) {
  if (!url || typeof url !== "string") return url;
  let s = url.trim();
  if (!s) return url;
  if (s.startsWith("//")) s = `https:${s}`;
  s = s.replace(/^https:\/\/{2,}2F(?=[a-zA-Z0-9])/i, "https://");
  s = s.replace(/^http:\/\/{2,}2F(?=[a-zA-Z0-9])/i, "http://");
  s = s.replace(/^https:\/\/{3,}/i, "https://");
  s = s.replace(/^http:\/\/{3,}/i, "http://");
  return s;
}

/** Lower = try sooner. Prefer edge/CDN mirrors over slow origin buckets (e.g. Quirklings S3). */
function imageHostPriority(url) {
  try {
    const h = new URL(String(url)).hostname.toLowerCase();
    if (h === "nft2-cdn.alchemy.com" || h.endsWith(".nft2-cdn.alchemy.com")) return 0;
    if (h.includes("cloudinary.com")) return 1;
    if (h.endsWith(".seadn.io") || h === "i.seadn.io" || h === "i2c.seadn.io") return 2;
    if (h.endsWith(".googleusercontent.com") || h === "storage.googleapis.com") return 3;
    if (h.includes("jsdelivr.net") || h.endsWith(".github.io") || h.includes("githubusercontent")) return 3;
    if (h.endsWith(".w3s.link") || h.endsWith(".dweb.link") || h.includes("ipfs")) return 3;
    if (/^bearish\.s3(\.[a-z0-9-]+)?\.amazonaws\.com$/i.test(h)) return 4;
    if (h.endsWith(".amazonaws.com")) return 9;
    if (h.endsWith(".alchemy.com")) return 4;
    return 5;
  } catch (_) {
    return 6;
  }
}

function isFastCdnImageUrl(url) {
  try {
    const h = new URL(String(url)).hostname.toLowerCase();
  /** BEARISH art is S3-only and hotlink-blocked; always route through Worker proxy. */
    if (/^bearish\.s3(\.[a-z0-9-]+)?\.amazonaws\.com$/i.test(h)) return false;
  } catch (_) {}
  return imageHostPriority(url) <= 4;
}

function coerceUrlCandidate(value) {
  if (value == null || value === "") return "";
  if (typeof value === "object" && value) {
    const ou =
      (typeof value.url === "string" && value.url.trim()) ||
      (typeof value.uri === "string" && value.uri.trim()) ||
      (typeof value.gateway === "string" && value.gateway.trim()) ||
      "";
    return ou ? repairBrokenImageUrl(String(ou).trim()) : "";
  }
  const s = repairBrokenImageUrl(String(value).trim());
  return s && s !== "[object Object]" ? s : "";
}

/**
 * All non-logo art URLs for an NFT, CDN-first (Alchemy / Cloudinary before slow S3 originals).
 * Used for grid tiles + manual picker fallbacks.
 */
function collectNftImageUrlVariants(nft) {
  if (!nft || typeof nft !== "object") return [];
  const logo = extractCollectionLogoRawUrlFromNft(nft);
  const primary = pickPrimaryTokenArtUrl(nft, { collectionLogo: logo });
  const primaryFixed = primary ? coerceUrlCandidate(primary) : "";
  const seen = new Set();
  const out = [];
  const add = (s) => {
    if (!s || seen.has(s)) return;
    seen.add(s);
    out.push(s);
  };
  const logoNorm = logo ? String(logo).trim() : "";
  for (const u of collectTokenArtUrlVariantsCore(nft, { collectionLogo: logo })) {
    const s = coerceUrlCandidate(u);
    if (!s || (logoNorm && s === logoNorm)) continue;
    add(s);
  }
  for (const c of [
    nft?.image?.largeImageUrl,
    nft?.tokenUri?.gateway,
    nft?.media?.[0]?.url,
  ]) {
    const s = coerceUrlCandidate(c);
    if (s && (!logoNorm || s !== logoNorm)) add(s);
  }
  const sorted = out.slice().sort((a, b) => imageHostPriority(a) - imageHostPriority(b));
  if (primaryFixed) {
    const rest = sorted.filter((u) => u !== primaryFixed);
    return [primaryFixed, ...rest];
  }
  return sorted;
}

/** Inline SVG / image_data from OpenSea-style metadata → usable data URL (bounded size). */
function coerceImageDataUrl(imageData) {
  if (typeof imageData !== "string" || !imageData.trim()) return null;
  const d = imageData.trim();
  if (d.startsWith("data:")) return d;
  if (d.length > 750000) return null;
  if (d.includes("<svg")) return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(d)}`;
  return null;
}

/**
 * Broad image discovery (does not apply collection-logo exclusion — pair with getImage() first when needed).
 * Safe for messy v3 / ApeChain payloads; never throws to callers.
 */
function getBestImage(nft) {
  try {
    const merged = mergedNFTMetadata(nft);
    const pick = (v) => {
      if (typeof v !== "string" || !v.trim()) return null;
      return repairBrokenImageUrl(v.trim());
    };
    return (
      pick(nft?.media?.[0]?.gateway) ||
      pick(nft?.media?.[0]?.raw) ||
      pick(nft?.media?.[0]?.thumbnail) ||
      pick(merged.image) ||
      pick(merged.image_url) ||
      pick(nft?.rawMetadata?.image) ||
      pick(nft?.rawMetadata?.image_url) ||
      coerceImageDataUrl(nft?.rawMetadata?.image_data) ||
      pick(typeof nft?.image === "string" ? nft.image : null) ||
      pick(nft?.image?.originalUrl) ||
      pick(nft?.image?.cachedUrl) ||
      pick(nft?.image?.pngUrl) ||
      pick(nft?.image?.thumbnailUrl) ||
      pick(nft?.normalized_metadata?.image) ||
      pick(nft?.normalized_metadata?.image_url) ||
      null
    );
  } catch (err) {
    console.warn("[FlexGrid] getBestImage:", err?.message || err);
    return null;
  }
}

/** Raw URL for art before proxy (grid + normalization). Prefer logo-safe getImage, then getBestImage. */
function primaryRawArtUrlForNft(nft) {
  try {
    const logo = extractCollectionLogoRawUrlFromNft(nft);
    const logoKey = logo ? normArtCompareKey(logo) : "";
    const a = (getImage(nft) || "").toString().trim();
    if (a && (!logoKey || normArtCompareKey(a) !== logoKey)) return a;
    const b = getBestImage(nft);
    const bs = b ? String(b).trim() : "";
    if (bs && logoKey && normArtCompareKey(bs) === logoKey) return "";
    return bs;
  } catch (err) {
    console.warn("[FlexGrid] primaryRawArtUrlForNft:", err?.message || err);
    return "";
  }
}

/**
 * Collection-level image hints (ApeChain / Moralis rows may omit contract-level logos).
 * Returns a URL string or null (UI uses placeholder when null).
 */
function getCollectionLogoFromNFTs(collection) {
  if (!collection || typeof collection !== "object") return null;
  if (typeof collection.image === "string" && collection.image.trim()) {
    return repairBrokenImageUrl(collection.image.trim());
  }
  if (typeof collection.logo === "string" && collection.logo.trim()) {
    return repairBrokenImageUrl(collection.logo.trim());
  }
  const nfts = collection.nfts || [];
  for (let i = 0; i < nfts.length; i++) {
    const n = nfts[i];
    if (!n) continue;
    if (typeof n.image === "string" && n.image.trim()) return repairBrokenImageUrl(n.image.trim());
    if (n.image && typeof n.image === "object") {
      const u = n.image.cachedUrl || n.image.originalUrl || n.image.thumbnailUrl || n.image.pngUrl;
      if (typeof u === "string" && u.trim()) return repairBrokenImageUrl(u.trim());
    }
    const art = primaryRawArtUrlForNft(n);
    if (art) return repairBrokenImageUrl(art);
  }
  return null;
}

/**
 * Collection row / logo: contract-level URL first, then per-NFT contract metadata, last resort first token art.
 */
function getCollectionLogoUrlForRow(collection) {
  try {
    if (!collection || typeof collection !== "object") return null;
    const key = String(collection.key || "").trim().toLowerCase();
    const logApe = (source, url) => {
      if (state?.chain === "apechain" && url) {
        console.log("[FlexGrid][ApeChain] collection logo source:", source, "contract:", key || "(unknown)");
      }
    };
    if (typeof collection.image === "string" && collection.image.trim()) {
      const u = collection.image.trim();
      logApe("collection.image", u);
      return u;
    }
    if (typeof collection.logo === "string" && collection.logo.trim()) {
      const u = collection.logo.trim();
      logApe("collection.logo", u);
      return u;
    }
    const nfts = collection.nfts || [];
    for (let i = 0; i < nfts.length; i++) {
      const u = extractCollectionLogoRawUrlFromNft(nfts[i]);
      if (u) {
        logApe("nft.contract/collection metadata", u);
        return u;
      }
    }
    const fromNfts = getCollectionLogoFromNFTs({ ...collection, image: null, logo: null });
    if (fromNfts) {
      logApe("first token art / nft.image", fromNfts);
      return fromNfts;
    }
    if (state?.chain === "apechain") {
      console.log("[FlexGrid][ApeChain] collection logo source: none (placeholder)", "contract:", key || "(unknown)");
    }
    return null;
  } catch (err) {
    console.warn("[FlexGrid] getCollectionLogoUrlForRow:", err?.message || err);
    return null;
  }
}

/** Optional strict filter (e.g. analytics). Not applied to wallet load — would hide valid fixer-upper NFTs. */
function isValidNFT(nft) {
  return !!(nft && (nft._rawImageUrl || nft.image || primaryRawArtUrlForNft(nft)));
}

function isAlreadyProxied(url) {
  return typeof url === "string" && !!IMG_PROXY && url.startsWith(IMG_PROXY);
}

function getIpfsPath(url) {
  if (!url) return "";
  const s = String(url).trim();

  if (s.startsWith("ipfs://")) {
    let p = s.slice("ipfs://".length);
    p = p.replace(/^ipfs\//, "");
    return p.replace(/^\/+/, "");
  }

  try {
    const u = new URL(s);
    const host = u.hostname.toLowerCase();
    const sub = host.match(/^([a-zA-Z0-9]{30,})\.ipfs\.(w3s\.link|dweb\.link)$/);
    if (sub) {
      const cid = sub[1];
      const tail = (u.pathname || "").replace(/^\/+/, "").split("?")[0].split("#")[0];
      return tail ? `${cid}/${tail}` : cid;
    }
    const idx = u.pathname.indexOf("/ipfs/");
    if (idx !== -1) {
      return u.pathname.slice(idx + "/ipfs/".length).replace(/^\/+/, "");
    }
  } catch (e) {}

  return "";
}

/** HTTP(S) / IPFS / ar / CID normalization. IPFS is upgraded to https gateways; use `toProxyUrl` for Worker `/img?url=` (not `/api/img`). */
function normalizeImageUrl(url) {
  if (!url) return null;

  const s = repairBrokenImageUrl(String(url).trim());

  // Already good
  if (s.startsWith("https://")) return s;
  if (s.startsWith("http://")) return s;
  if (s.startsWith("data:")) return s;

  // ar://… (common in Alchemy v3 / on-chain metadata)
  if (/^ar:\/\//i.test(s)) {
    const id = s.replace(/^ar:\/\//i, "").replace(/^\/+/, "");
    return id ? `https://arweave.net/${id}` : null;
  }

  // ipfs://
  if (s.startsWith("ipfs://")) {
    const path = s.replace("ipfs://", "").replace(/^ipfs\//, "");
    return "https://dweb.link/ipfs/" + path;
  }

  // Raw CID
  if (!s.startsWith("http") && s.length > 40) {
    return "https://dweb.link/ipfs/" + s;
  }

  return s;
}

/** Prefer Worker proxy when available; fallback to direct gateways for reliability. */
function toProxyUrl(rawUrl) {
  if (!rawUrl || !IMG_PROXY) return null;
  const raw = String(rawUrl).trim();
  if (/^data:/i.test(raw) || /^blob:/i.test(raw)) return null;
  if (isAlreadyProxied(rawUrl)) return rawUrl;
  const normalized = normalizeImageUrl(rawUrl);
  const urlToProxy = normalized || String(rawUrl).trim();
  if (!urlToProxy) return null;
  return IMG_PROXY + encodeURIComponent(urlToProxy);
}

function safeProxyUrl(src) {
  return toProxyUrl(src) || normalizeImageUrl(src) || "";
}

function gridProxyUrl(src) {
  if (isAlreadyProxied(src)) return src;
  return toProxyUrl(src) || normalizeImageUrl(src) || src;
}

/** Worker `/img` supports `&mw=` (see worker.js) to downscale at the edge when available. */
function withManualModalMaxWidth(url, maxPx) {
  if (!maxPx || !url || typeof url !== "string" || !IMG_PROXY) return url;
  if (!url.startsWith(IMG_PROXY)) return url;
  if (/[&?]mw=\d+/i.test(url)) return url;
  const n = Math.max(64, Math.min(768, Math.round(maxPx)));
  return `${url}&mw=${n}`;
}

/** Max long-edge hint for manual picker proxy fetches (iOS gets the smallest). */
function manualModalThumbMaxPx() {
  if (isIOS()) return 200;
  if (typeof window.innerWidth === "number" && window.innerWidth < 520) return 260;
  return 360;
}

/** Hard cap on mounted picker tiles (memory). Tightens further when `_manualLoadPaused`. */
function manualModalMaxDomCells() {
  if (manualModal._manualLoadPaused) return 14;
  if (isIOS()) return 28;
  return 44;
}

function imageCandidateDeps() {
  return {
    normalizeImageUrl,
    toProxyUrl,
    getIpfsPath,
    isFastCdnImageUrl,
  };
}

/** Proxy first when available, then direct gateways as fallback. CDN hosts try direct before proxy. */
function buildImageCandidates(rawUrl, extraUrls = []) {
  return buildImageCandidatesCore(rawUrl, extraUrls, imageCandidateDeps());
}

/** Merge candidate chains from multiple seed URLs (NFT mirrors + gateways). */
function buildImageCandidatesFromSeeds(urls, max = 10) {
  return buildImageCandidatesFromSeedsCore(urls, max, imageCandidateDeps());
}

/**
 * Client-side img onerror chain (simple list). Grid tiles use `loadTileImage` instead (multi-gateway + cache).
 * @param {HTMLImageElement} imgElement
 * @param {string[]} fallbackUrls
 * @param {string} [finalFallback]
 */
function handleImageError(imgElement, fallbackUrls, finalFallback = TILE_PLACEHOLDER_SRC) {
  if (!imgElement || typeof imgElement.addEventListener !== "function") return;
  const list = [...new Set((fallbackUrls || []).filter((u) => typeof u === "string" && u.trim()))];
  if (!list.length) {
    imgElement.src = finalFallback;
    return;
  }
  let index = 0;
  imgElement.onerror = () => {
    index++;
    if (index < list.length) imgElement.src = list[index];
    else imgElement.src = finalFallback;
  };
}

/** Map candidate / raw art keys → the URL that actually rendered for this NFT (manual + grid). */
function rememberResolvedImageForKey(nft, winningUrl, opts = {}) {
  if (!nft) return;
  const selKey = getNFTSelectionKey(nft);
  const win = String(winningUrl || "").trim();
  if (!win || win === TILE_PLACEHOLDER_SRC || win === GRID_LOADING_PLACEHOLDER_SRC) return;

  if (selKey) resolvedImageBySelectionKey.set(selKey, win);

  const rawStr =
    (typeof opts.rawArt === "string" && opts.rawArt.trim()) ||
    String(getImage(nft) || "").trim() ||
    String(opts.rawArt || "").trim();
  const identity = nftImageCacheIdentity(nft);
  const loaderId = rawStr ? cacheKeyFromRawArt(rawStr, identity) : "";
  if (loaderId) primeResolvedRawArt(loaderId, win);

  imageCache.set(win, win);

  const seeds = Array.isArray(opts.extraSeeds) && opts.extraSeeds.length ? opts.extraSeeds : collectNftImageUrlVariants(nft);
  const normalized = rawStr ? normalizeImageUrl(rawStr) || rawStr : "";
  const built = buildImageCandidatesFromSeeds(seeds.length ? seeds : normalized ? [normalized] : [], 16);
  const keys = new Set([win, rawStr, normalized, ...built, ...(Array.isArray(opts.candidateUrls) ? opts.candidateUrls : [])]);
  for (const k of keys) {
    const s = String(k || "").trim();
    if (s) imageCache.set(s, win);
  }
}

/** Register URLs the manual picker already loaded so Build Grid reuses imageCache (instant assign, no re-fetch). */
function primeImageCacheFromManualPreview(nft, imgEl) {
  if (!nft || !imgEl) return;
  if (!isManualModalImageRenderable(imgEl)) return;
  const shown = (imgEl.currentSrc || imgEl.src || "").trim();
  if (!shown || shown === TILE_PLACEHOLDER_SRC || shown === GRID_LOADING_PLACEHOLDER_SRC) return;
  const raw = getImage(nft);
  rememberResolvedImageForKey(nft, shown, { rawArt: raw });
}

function selectionKeyFromImageIdentity(identity) {
  if (!identity || typeof identity !== "object") return "";
  const contract = String(identity.contract || "").trim().toLowerCase();
  const tokenId = String(identity.tokenId ?? "").trim();
  return contract && tokenId ? `${contract}:${tokenId}` : "";
}

function rememberedWinningUrlForIdentity(identity) {
  const selKey = selectionKeyFromImageIdentity(identity);
  if (!selKey) return "";
  const hit = resolvedImageBySelectionKey.get(selKey);
  return typeof hit === "string" && hit.trim() ? hit.trim() : "";
}

/** Invalidate stale `imageCache` entries that pointed at a URL that did not render on the real `<img>`. */
function invalidateFailedImageCacheSource(badUrl, loaderId) {
  const bad = String(badUrl || "").trim();
  if (!bad) return;
  for (const [k, v] of imageCache.entries()) {
    if (v === bad) imageCache.delete(k);
  }
  imageCache.delete(bad);
  if (loaderId) clearImageLoaderFailure(loaderId);
}

async function applyCachedWinningUrlToImg(img, hit, { verify = true, timeoutMs = 5000 } = {}) {
  const url = String(hit || "").trim();
  if (!url || !img) return { ok: false, badUrl: url };
  setImgCORS(img, true);
  try {
    img.src = url;
  } catch (_) {
    return { ok: false, badUrl: url };
  }
  if (!verify) return { ok: true, winningUrl: url };
  if (gridImageHasRenderableDimensions(img)) return { ok: true, winningUrl: url };
  const dimOk = await waitForGridImageDimensions(img, timeoutMs);
  return dimOk ? { ok: true, winningUrl: url } : { ok: false, badUrl: url };
}

function loadImageWithTimeout(img, src, timeout = 4000) {
  return new Promise((resolve, reject) => {
    const testImg = new Image();
    setImgCORS(testImg, true);
    const t = setTimeout(() => {
      testImg.onload = null;
      testImg.onerror = null;
      testImg.src = "";
      reject(new Error("timeout"));
    }, timeout);
    testImg.onload = () => {
      clearTimeout(t);
      img.src = src;
      resolve();
    };
    testImg.onerror = () => {
      clearTimeout(t);
      reject(new Error("error"));
    };
    testImg.src = src;
  });
}

function exportProxyUrl(src) {
  return safeProxyUrl(src);
}

// ---------- Watermark helpers (DOM + Export) ----------
/**
 * How much each exported tile is expanded beyond its layout rect (fraction of width/height per side).
 * Smaller = less neighbor overlap; too small can show hairline gaps in JPEG. 0.25% total is a good balance.
 */
const EXPORT_TILE_BLEED = 0.0025;

/**
 * pblo sits flush to the first cell’s top-left and is exactly as wide as that cell (export/DOM share the same math).
 * Height follows the image aspect ratio at that width.
 */
function flexGridPbloLayoutInTileRect(dx, dy, dtw, _dth, naturalW, naturalH) {
  const nw = Math.max(1, naturalW);
  const nh = Math.max(1, naturalH);
  const drawW = Math.max(1, Math.round(dtw));
  const drawH = Math.max(1, Math.round((drawW * nh) / nw));
  return {
    px: Math.round(dx),
    py: Math.round(dy),
    drawW,
    drawH,
  };
}

function syncWatermarkDOMToOneTile() {
  const wm = document.getElementById("wmGrid");
  const banner = document.getElementById("fgGridPoweredBanner");
  const grid = document.getElementById("grid");
  const overflow = document.getElementById("gridOverflow");
  if (!grid) return;

  const hideBranding = () => {
    if (wm) wm.style.display = "none";
    if (banner) {
      banner.hidden = true;
      banner.setAttribute("aria-hidden", "true");
    }
  };

  if (!state.settingsShowPbloBranding) {
    hideBranding();
    return;
  }

  const primaryTiles = [...grid.querySelectorAll(".tile")];
  const firstTile =
    flexGridFirstTileForPbloAnchor(primaryTiles) ||
    primaryTiles[0] ||
    overflow?.querySelector(".tile");
  if (!firstTile || !banner) {
    hideBranding();
    return;
  }

  const gridStack = grid.closest(".gridStack");
  if (!gridStack) return;
  if (wm) wm.style.display = "none";
  if (banner.parentElement !== gridStack) gridStack.appendChild(banner);

  banner.textContent = GRID_POWERED_BY_BANNER_TEXT;
  banner.hidden = false;
  banner.setAttribute("aria-hidden", "true");

  const stackRect = gridStack.getBoundingClientRect();
  const fr = firstTile.getBoundingClientRect();
  const lx = fr.left - stackRect.left;
  const ly = fr.top - stackRect.top;
  const { x: px, y: py, w: dtw } = exportTileDrawRect(lx, ly, fr.width, fr.height);

  const bw = Math.max(1, Math.round(dtw));
  banner.style.left = `${Math.round(px)}px`;
  banner.style.top = `${Math.round(py)}px`;
  banner.style.width = `${bw}px`;
  const fitPx = poweredBannerFontSizeForTileWidth(bw, GRID_POWERED_BY_BANNER_TEXT);
  banner.style.fontSize = `${fitPx}px`;
}

// ---------- Wallet list ----------
function getWalletParseChain() {
  const sel = $("chainSelect");
  const fromDom = sel ? String(sel.value || "").trim().toLowerCase() : "";
  if (fromDom) return fromDom;
  return String(state.chain || "eth").trim().toLowerCase();
}

/** Placeholder names from APIs/UI — never show these as the saved card title. */
function isGenericPolygonCollectionName(name) {
  const s = String(name || "").trim().toLowerCase();
  return !s || s === "unknown collection" || s === "polygon collection" || s === "collection";
}

function formatPolygonContractShort(contract) {
  const c = normalizePolygonContract(String(contract || "").trim());
  if (!c) return "Saved collection";
  return `${c.slice(0, 6)}…${c.slice(-4)}`;
}

/** Which saved Polygon card is highlighted (yellow outline) on the wallet step. */
let polygonSavedCardSelectedId = "";

function clearPolygonSavedCardSelection() {
  polygonSavedCardSelectedId = "";
}

function polygonSavedDisplayLabel(rec) {
  const nick = rec.nickname && String(rec.nickname).trim();
  if (nick) return nick;
  const rawName = String(rec.collectionName || "").trim();
  if (rawName && !isGenericPolygonCollectionName(rawName)) return rawName;
  return formatPolygonContractShort(rec.contract);
}

/** Clear yellow outline when the contract field no longer matches the selected saved card. */
function syncPolygonSavedSelectionFromContractInput() {
  if (!polygonSavedCardSelectedId) return;
  const list = readPolygonSavedCollections();
  const rec = list.find((r) => r.id === polygonSavedCardSelectedId);
  const inpEl = $("polygonContractInput");
  const inp = inpEl ? normalizePolygonContract(String(inpEl.value || "").trim()) : "";
  if (!rec || !inp || normalizePolygonContract(rec.contract) !== inp) {
    clearPolygonSavedCardSelection();
    renderPolygonSavedStrip();
  }
}

function renderPolygonSavedStrip() {
  const strip = $("polygonSavedStrip");
  const polySavedRow = $("polygonSavedRow");
  if (!strip) return;
  const list = readPolygonSavedCollections();
  strip.innerHTML = "";
  for (const rec of list) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "polygonSavedCard";
    btn.setAttribute("role", "listitem");
    btn.dataset.wallet = rec.wallet;
    btn.dataset.contract = rec.contract;
    btn.dataset.savedId = rec.id;
    const label = polygonSavedDisplayLabel(rec);
    const selected = rec.id === polygonSavedCardSelectedId;
    if (selected) btn.classList.add("polygonSavedCard--selected");
    btn.setAttribute("aria-pressed", selected ? "true" : "false");
    btn.setAttribute("aria-label", `Load saved collection ${label}`);
    const img = document.createElement("img");
    img.className = "polygonSavedCardImg";
    img.alt = "";
    if (rec.logo) {
      img.loading = "lazy";
      img.decoding = "async";
      img.src = rec.logo;
    } else {
      img.removeAttribute("src");
      img.classList.add("polygonSavedCardImg--placeholder");
    }
    const cap = document.createElement("span");
    cap.className = "polygonSavedCardCap";
    cap.textContent = label;
    const rm = document.createElement("span");
    rm.className = "polygonSavedCardRemove";
    rm.setAttribute("role", "button");
    rm.setAttribute("aria-label", "Remove saved collection");
    rm.setAttribute("data-saved-id-remove", rec.id);
    rm.textContent = "×";
    btn.appendChild(img);
    btn.appendChild(cap);
    btn.appendChild(rm);
    strip.appendChild(btn);
  }
  if (polySavedRow) {
    const ch = getWalletParseChain();
    const showSaved = ch === "polygon" && list.length > 0;
    polySavedRow.classList.toggle("hidden", !showSaved);
    polySavedRow.setAttribute("aria-hidden", showSaved ? "false" : "true");
  }
}

/** Live lookup under Polygon collection contract: logo + name + bookmark hint. */
let polygonContractPreviewTimer = null;
let polygonContractPreviewRequestId = 0;
/** @type {{ phase: "loading" | "ok" | "error", contract: string, displayName?: string, logoUrl?: string | null, error?: string } | null} */
let polygonContractPreviewState = null;

function hidePolygonContractPreview() {
  polygonContractPreviewRequestId++;
  polygonContractPreviewState = null;
  if (polygonContractPreviewTimer) {
    clearTimeout(polygonContractPreviewTimer);
    polygonContractPreviewTimer = null;
  }
  const wrap = $("polygonContractPreview");
  if (wrap) {
    wrap.classList.add("hidden");
    wrap.setAttribute("aria-hidden", "true");
  }
  const errEl = $("polygonContractPreviewError");
  if (errEl) {
    errEl.classList.add("hidden");
    errEl.textContent = "";
  }
}

function getPolygonContractPreviewBookmarkHint(contractNorm) {
  const w0 = state.wallets[0] ? String(state.wallets[0]).trim().toLowerCase() : "";
  const list = readPolygonSavedCollections();
  const same =
    w0 &&
    isValidPolygonEvmAddress(w0) &&
    list.some((r) => r.id === makePolygonSavedId(w0, contractNorm));
  if (same) return "Already in your saved strip — tap Bookmark again to refresh name and logo.";
  if (list.some((r) => normalizePolygonContract(r.contract) === contractNorm)) {
    return "This contract is bookmarked for another wallet in your list. You can still add one for your first wallet below.";
  }
  if (!state.wallets.length) return "Add a wallet above, then tap Bookmark collection to save this for quick reload.";
  if (!w0 || !isValidPolygonEvmAddress(w0)) return "Enter a valid first wallet, then tap Bookmark collection below.";
  return "Want to save this? Tap Bookmark collection below (uses your first wallet + this contract).";
}

function renderPolygonContractPreviewPanel() {
  const wrap = $("polygonContractPreview");
  const img = $("polygonContractPreviewImg");
  const nameEl = $("polygonContractPreviewName");
  const msgEl = $("polygonContractPreviewMsg");
  const errEl = $("polygonContractPreviewError");
  if (!wrap || !img || !nameEl || !msgEl || !errEl) return;

  const inp = $("polygonContractInput");
  const cur = inp ? normalizePolygonContract(String(inp.value || "").trim()) : "";
  if (!polygonContractPreviewState || !cur || polygonContractPreviewState.contract !== cur) {
    wrap.classList.add("hidden");
    wrap.setAttribute("aria-hidden", "true");
    errEl.classList.add("hidden");
    errEl.textContent = "";
    return;
  }

  wrap.classList.remove("hidden");
  wrap.setAttribute("aria-hidden", "false");
  const st = polygonContractPreviewState;

  if (st.phase === "loading") {
    nameEl.textContent = "Looking up collection…";
    msgEl.textContent = "";
    errEl.classList.add("hidden");
    errEl.textContent = "";
    img.removeAttribute("src");
    img.classList.add("polygonContractPreviewImg--placeholder");
    return;
  }

  if (st.phase === "error") {
    nameEl.textContent = formatPolygonContractShort(st.contract);
    msgEl.textContent = "";
    errEl.classList.remove("hidden");
    errEl.textContent = st.error || "Could not load collection details.";
    img.removeAttribute("src");
    img.classList.add("polygonContractPreviewImg--placeholder");
    return;
  }

  errEl.classList.add("hidden");
  errEl.textContent = "";
  nameEl.textContent = st.displayName || formatPolygonContractShort(st.contract);
  msgEl.textContent = getPolygonContractPreviewBookmarkHint(st.contract);
  if (st.logoUrl) {
    img.classList.remove("polygonContractPreviewImg--placeholder");
    img.alt = "";
    img.onerror = () => {
      img.removeAttribute("src");
      img.classList.add("polygonContractPreviewImg--placeholder");
    };
    img.src = st.logoUrl;
  } else {
    img.removeAttribute("src");
    img.classList.add("polygonContractPreviewImg--placeholder");
  }
}

async function fetchPolygonContractPreviewMetadata(contractNorm) {
  const myId = ++polygonContractPreviewRequestId;
  polygonContractPreviewState = { phase: "loading", contract: contractNorm };
  renderPolygonContractPreviewPanel();

  let meta;
  try {
    meta = await fetchContractMetadataFromWorker({ contract: contractNorm, chain: "polygon" });
  } catch (e) {
    if (myId !== polygonContractPreviewRequestId) return;
    polygonContractPreviewState = {
      phase: "error",
      contract: contractNorm,
      error: e?.message || "Request failed",
    };
    renderPolygonContractPreviewPanel();
    return;
  }
  if (myId !== polygonContractPreviewRequestId) return;

  if (meta?.error) {
    polygonContractPreviewState = { phase: "error", contract: contractNorm, error: String(meta.error) };
    renderPolygonContractPreviewPanel();
    return;
  }

  const cn = typeof meta?.contractName === "string" ? meta.contractName.trim() : "";
  const displayName =
    cn && !isGenericPolygonCollectionName(cn) ? cn : formatPolygonContractShort(contractNorm);
  let logoUrl = null;
  if (meta?.rawLogoUrl && String(meta.rawLogoUrl).trim()) {
    const u = repairBrokenImageUrl(String(meta.rawLogoUrl).trim());
    if (u) logoUrl = u;
  }

  polygonContractPreviewState = { phase: "ok", contract: contractNorm, displayName, logoUrl };
  renderPolygonContractPreviewPanel();
}

function schedulePolygonContractPreview() {
  if (polygonContractPreviewTimer) clearTimeout(polygonContractPreviewTimer);
  const ch = getWalletParseChain();
  if (ch !== "polygon") {
    hidePolygonContractPreview();
    return;
  }
  const raw = String($("polygonContractInput")?.value || "").trim();
  const contractNorm = normalizePolygonContract(raw);
  if (!contractNorm || !isValidPolygonEvmAddress(contractNorm)) {
    hidePolygonContractPreview();
    return;
  }

  polygonContractPreviewTimer = setTimeout(() => {
    polygonContractPreviewTimer = null;
    const raw2 = String($("polygonContractInput")?.value || "").trim();
    const c2 = normalizePolygonContract(raw2);
    if (!c2 || !isValidPolygonEvmAddress(c2)) {
      hidePolygonContractPreview();
      return;
    }
    void fetchPolygonContractPreviewMetadata(c2);
  }, 480);
}

/**
 * Alchemy `minimal` list omits contract/collection context; without this, `_contractAddress` becomes
 * "unknown", everything merges into one broken group, and Select All / build fail.
 */
function applyPolygonListEnrichment(nfts, contractLower, contractDisplayName, contractLogoRaw) {
  const c = String(contractLower || "").trim().toLowerCase();
  if (!isValidPolygonEvmAddress(c)) return;
  const display =
    (typeof contractDisplayName === "string" && contractDisplayName.trim() && contractDisplayName.trim()) ||
    `Collection ${c.slice(0, 6)}…${c.slice(-4)}`;
  const logoU =
    typeof contractLogoRaw === "string" && contractLogoRaw.trim() ? repairBrokenImageUrl(contractLogoRaw.trim()) : "";

  for (let i = 0; i < nfts.length; i++) {
    const n = nfts[i];
    if (!n || typeof n !== "object") continue;

    const prevContract = n.contract && typeof n.contract === "object" ? { ...n.contract } : {};
    const curAddr = String(prevContract.address || n.contractAddress || n.collection?.address || "")
      .trim()
      .toLowerCase();
    if (!curAddr || curAddr === "unknown") {
      prevContract.address = c;
    }
    if (!prevContract.name) prevContract.name = display;
    n.contract = prevContract;
    n.contractAddress = String(prevContract.address || c)
      .trim()
      .toLowerCase() || c;

    const prevCol = n.collection && typeof n.collection === "object" ? { ...n.collection } : {};
    if (!prevCol.name) prevCol.name = display;
    if (!prevCol.address) prevCol.address = c;
    n.collection = prevCol;

    const prevCm = n.contractMetadata && typeof n.contractMetadata === "object" ? { ...n.contractMetadata } : {};
    if (!prevCm.name) prevCm.name = display;
    /* So `extractCollectionLogoRawUrlFromNft` + collection row can show the logo above the title. */
    if (logoU && !extractCollectionLogoRawUrlFromNft(n)) {
      const os =
        typeof prevCm.openSeaMetadata === "object" && prevCm.openSeaMetadata ? { ...prevCm.openSeaMetadata } : {};
      if (!os.imageUrl && !os.image_url) os.imageUrl = logoU;
      prevCm.openSeaMetadata = { ...os };
    }
    n.contractMetadata = prevCm;
  }
}

async function bookmarkPolygonCollectionFromUi() {
  const chain = getWalletParseChain();
  if (chain !== "polygon") return;
  const contract = normalizePolygonContract(String($("polygonContractInput")?.value || "").trim());
  if (!contract || !isValidPolygonEvmAddress(contract)) {
    setStatus("Polygon: enter a valid collection contract to bookmark.");
    return;
  }
  if (!state.wallets.length) {
    setStatus("Add at least one wallet first.");
    return;
  }
  const wallet = String(state.wallets[0] || "").trim().toLowerCase();
  if (!isValidPolygonEvmAddress(wallet)) {
    setStatus("Polygon bookmark uses the first wallet in the box.");
    return;
  }
  let collectionName = "";
  let logo = null;
  try {
    const meta = await fetchContractMetadataFromWorker({ contract, chain: "polygon" });
    logo = meta?.rawLogoUrl && String(meta.rawLogoUrl).trim() ? String(meta.rawLogoUrl).trim() : null;
    const cn = typeof meta?.contractName === "string" ? meta.contractName.trim() : "";
    if (cn && !isGenericPolygonCollectionName(cn)) collectionName = cn;
  } catch (_) {}
  if (!collectionName && Array.isArray(state.collections) && state.collections.length > 0) {
    const n0 = state.collections[0]?.name;
    if (typeof n0 === "string" && n0.trim() && !isGenericPolygonCollectionName(n0.trim())) collectionName = n0.trim();
  }
  if (!collectionName) collectionName = formatPolygonContractShort(contract);
  upsertPolygonSavedCollection({
    wallet,
    contract,
    collectionName,
    logo,
    nickname: null,
  });
  renderPolygonSavedStrip();
  const polySavedRow = $("polygonSavedRow");
  if (polySavedRow) {
    polySavedRow.classList.remove("hidden");
    polySavedRow.setAttribute("aria-hidden", "false");
  }
  setStatus("Saved Polygon collection — tap a card above to reload anytime.");
  const displayLabel =
    collectionName && !isGenericPolygonCollectionName(collectionName)
      ? collectionName
      : formatPolygonContractShort(contract);
  const logoUrl = logo && String(logo).trim() ? repairBrokenImageUrl(String(logo).trim()) : null;
  polygonContractPreviewState = { phase: "ok", contract, displayName: displayLabel, logoUrl };
  renderPolygonContractPreviewPanel();
}

function syncWalletEntryUiForSelectedChain() {
  const input = $("walletInput");
  const hintP = document.querySelector("#walletSection .walletFlowSubHint");
  const onWalletStep = currentStep === 0;
  const chain = getWalletParseChain();

  if (chain !== "polygon") hidePolygonContractPreview();

  if (input) {
    input.placeholder = onWalletStep
      ? "Wallet address — comma, space, or new line for multiple"
      : chain === "solana"
        ? "Solana wallet (base58)…\nMultiple: comma, space, or new line (max 12)"
        : "0xabc…\nMultiple: comma, space, or new line (max 12)";
  }

  if (hintP) {
    hintP.textContent = onWalletStep
      ? "Add wallet/s below."
      : chain === "solana"
        ? "Add multiple Solana wallets with a comma, space, or new line (max 12)."
        : "One wallet is enough — add more below if you need to.";
  }

  const polyRow = $("polygonContractRow");
  const polySavedRow = $("polygonSavedRow");
  if (polyRow) {
    polyRow.classList.add("hidden");
    polyRow.setAttribute("aria-hidden", "true");
  }
  if (polySavedRow) {
    polySavedRow.classList.add("hidden");
    polySavedRow.setAttribute("aria-hidden", "true");
  }

  if (!onWalletStep) syncWalletScopeForChain(chain);

  if (chain !== "polygon") clearPolygonSavedCardSelection();

  // Re-parse + refresh hints/overlays when switching chains mid-input.
  syncWalletsFromInput();
  renderSavedWalletsPanel();
  renderPolygonSavedStrip();
  if (chain === "polygon") schedulePolygonContractPreview();
}

/** Split pasted / typed text into unique valid wallet addresses (capped at MAX_WALLET_ADDRESSES). */
function parseWalletAddressesFromInput(raw) {
  const s = String(raw || "").trim();
  if (!s) return [];
  const chain = getWalletParseChain();
  const parts = s.split(/[\s,;]+/g);
  const out = [];
  const seen = {};
  for (let i = 0; i < parts.length; i++) {
    const pRaw = parts[i].trim();
    if (!pRaw) continue;

    if (chain === "solana") {
      if (!isValidSolanaWalletAddress(pRaw)) continue;
      if (seen[pRaw]) continue;
      seen[pRaw] = true;
      out.push(pRaw);
      if (out.length >= MAX_WALLET_ADDRESSES) break;
      continue;
    }

    const p = pRaw.toLowerCase();
    if (!isValidEvmWalletAddress(p)) continue;
    if (seen[p]) continue;
    seen[p] = true;
    out.push(p);
    if (out.length >= MAX_WALLET_ADDRESSES) break;
  }
  return out;
}

let walletValidationDebounce = null;

function clearWalletValidationHint() {
  const hint = $("walletValidationHint");
  if (hint) {
    hint.textContent = "";
    hint.style.color = "";
  }
}

function updateWalletInputHint() {
  const hint = $("walletValidationHint");
  const input = $("walletInput");
  if (!hint || !input) return;
  const raw = String(input.value || "").trim();
  const n = state.wallets.length;
  const chain = getWalletParseChain();
  if (!raw) {
    clearWalletValidationHint();
    renderWalletInputOverlay();
    return;
  }
  if (n > 0) {
    const polyC = String($("polygonContractInput")?.value || "").trim().toLowerCase();
    if (chain === "polygon" && !isValidPolygonEvmAddress(polyC)) {
      hint.textContent = `✓ ${n} wallet${n === 1 ? "" : "s"} — add valid collection contract (0x…)`;
      hint.style.color = "#ff9800";
    } else {
      hint.textContent = `✓ ${n} wallet${n === 1 ? "" : "s"} ready`;
      hint.style.color = "#4CAF50";
    }
  } else {
    hint.textContent =
      chain === "solana"
        ? "Enter valid Solana addresses (base58, comma / space / new line)"
        : "Enter valid 0x addresses (comma, space, or new line)";
    hint.style.color = "#ff9800";
  }
  renderWalletInputOverlay();
}

function renderWalletInputOverlay() {
  const overlay = $("walletInputOverlay");
  const input = $("walletInput");
  if (!overlay || !input) return;
  const raw = String(input.value || "");
  if (!raw) {
    overlay.innerHTML = "";
    return;
  }

  // Render tokens while preserving user newlines/spaces via `white-space: pre-wrap`.
  // We transform valid addresses into green + add a ✓ at the end of that address.
  const chain = getWalletParseChain();
  const re =
    chain === "solana"
      ? /\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/g
      : /0x[a-fA-F0-9]{40}/g;
  const lower = chain === "solana" ? "" : raw.toLowerCase();
  let lastIndex = 0;
  const seen = new Set();
  const parts = [];

  while (true) {
    const m = re.exec(raw);
    if (!m) break;
    const start = m.index;
    const end = start + m[0].length;

    const before = raw.slice(lastIndex, start);
    if (before) parts.push(escapeHtml(before));

    const token = raw.slice(start, end);
    const addr = chain === "solana" ? token : lower.slice(start, end);
    const display = chain === "solana" ? token : addr;
    const isValid =
      chain === "solana"
        ? isValidSolanaWalletAddress(addr) && !seen.has(addr) && seen.size < MAX_WALLET_ADDRESSES
        : isValidEvmWalletAddress(addr) && !seen.has(addr) && seen.size < MAX_WALLET_ADDRESSES;
    if (isValid) {
      seen.add(addr);
      parts.push(
        `<span class="walletTokenValid">${escapeHtml(display)}<span class="walletTokenTick" aria-hidden="true">✓</span></span>`
      );
    } else {
      parts.push(`<span class="walletTokenInvalid">${escapeHtml(display)}</span>`);
    }

    lastIndex = end;
  }

  const tail = raw.slice(lastIndex);
  if (tail) parts.push(escapeHtml(tail));

  overlay.innerHTML = parts.join("");

  // Keep overlay scroll aligned with the textarea.
  overlay.scrollTop = input.scrollTop || 0;
  overlay.scrollLeft = input.scrollLeft || 0;
}

let _walletAutoNewlineLock = false;
function maybeAutoNewlineWalletInput() {
  const input = $("walletInput");
  if (!input) return;
  if (_walletAutoNewlineLock) return;
  // Only when cursor is at end (so we don't mess with editing a previous line)
  const atEnd = input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
  if (!atEnd) return;

  const v = String(input.value || "");
  if (!v) return;
  if (/[,\s]$/.test(v)) return; // already has a delimiter/newline

  const lastToken = v.split(/[\s,;]+/g).filter(Boolean).slice(-1)[0];
  if (!lastToken) return;
  const chain = getWalletParseChain();
  const wRaw = String(lastToken).trim();
  const ok = chain === "solana" ? isValidSolanaWalletAddress(wRaw) : isValidEvmWalletAddress(wRaw.toLowerCase());
  if (!ok) return;

  _walletAutoNewlineLock = true;
  try {
    input.value = v + "\n";
    input.selectionStart = input.selectionEnd = input.value.length;
    syncWalletsFromInput();
  } finally {
    _walletAutoNewlineLock = false;
  }
}

/** Parse #walletInput into state.wallets (no separate Add step). */
function syncWalletsFromInput() {
  const input = $("walletInput");
  const raw = input ? input.value : "";
  state.wallets = parseWalletAddressesFromInput(raw);
  renderWalletList();
  syncWalletHeader();
  enableButtons();
  updateGuideGlow();
  updateWalletInputHint();
  renderWalletInputOverlay();
  if (polygonContractPreviewState?.contract) renderPolygonContractPreviewPanel();
  return state.wallets.length;
}

function renderWalletList() {
  const wrap = $("walletList");
  if (!wrap) return;
  wrap.style.display = "none";
  wrap.innerHTML = "";
}

// ---------- Saved wallets (localStorage + dropdown UI) ----------
const SAVED_WALLETS_LS_KEY = "flexgrid_saved_wallets_v1";
const MAX_SAVED_WALLET_RECORDS = 48;
const MAX_WALLET_NICKNAME_LEN = 48;

/** Stable compare key — EVM lowercase, Solana case-sensitive exact. */
function savedWalletDedupeKey(chain, addr) {
  const c = String(chain || "").trim().toLowerCase();
  const a = String(addr || "").trim();
  if (!c || !a) return "";
  return `${c}:${c === "solana" ? a : a.toLowerCase()}`;
}

function readSavedWalletRecords() {
  try {
    const raw = localStorage.getItem(SAVED_WALLETS_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r) =>
        r &&
        typeof r === "object" &&
        typeof r.chain === "string" &&
        r.chain.trim() &&
        typeof r.address === "string" &&
        r.address.trim()
    );
  } catch (_) {
    return [];
  }
}

function writeSavedWalletRecords(records) {
  try {
    const arr = Array.isArray(records) ? records.slice(0, MAX_SAVED_WALLET_RECORDS) : [];
    localStorage.setItem(SAVED_WALLETS_LS_KEY, JSON.stringify(arr));
  } catch (_) {
    /* quota / privacy mode */
  }
}

function sanitizeWalletNickname(raw) {
  const s = String(raw || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  return s.slice(0, MAX_WALLET_NICKNAME_LEN);
}

function getSavedWalletDisplayName(record) {
  const n = sanitizeWalletNickname(record?.nickname || record?.label || "");
  return n || "";
}

/** After a successful NFT load: remember wallets for this chain (newest first, capped). */
function persistWalletsFromSuccessfulLoad(chain, wallets) {
  const ch = String(chain || "").trim().toLowerCase();
  if (!ch || !Array.isArray(wallets)) return;

  let prior = readSavedWalletRecords();
  let changed = false;
  for (const w of wallets) {
    const addr = String(w || "").trim();
    if (!addr) continue;
    if (ch === "solana") {
      if (!isValidSolanaWalletAddress(addr)) continue;
    } else {
      if (!isValidEvmWalletAddress(addr.toLowerCase())) continue;
    }
    const dk = savedWalletDedupeKey(ch, addr);
    const existing = prior.find((r) => savedWalletDedupeKey(r.chain, r.address) === dk);
    const preserveNick = getSavedWalletDisplayName(existing || {});
    prior = prior.filter((r) => savedWalletDedupeKey(r.chain, r.address) !== dk);
    prior.unshift({
      chain: ch,
      address: ch === "solana" ? addr : addr.toLowerCase(),
      ts: Date.now(),
      nickname: preserveNick,
    });
    changed = true;
  }
  if (changed) writeSavedWalletRecords(prior.slice(0, MAX_SAVED_WALLET_RECORDS));
}

function savedWalletsChainLabel(chain) {
  switch (String(chain || "").trim().toLowerCase()) {
    case "eth":
      return "Ethereum";
    case "base":
      return "Base";
    case "apechain":
      return "ApeChain";
    case "polygon":
      return "Polygon";
    case "solana":
      return "Solana";
    default:
      return chain || "unknown";
  }
}

function shortenWalletDisplay(addr, max = 10) {
  const s = String(addr || "").trim();
  if (s.length <= max * 2 + 4) return s;
  return `${s.slice(0, max)}…${s.slice(-Math.max(4, max))}`;
}

function forgetSavedWalletRecord(chain, address) {
  const dk = savedWalletDedupeKey(chain, address);
  if (!dk) return;
  const next = readSavedWalletRecords().filter((r) => savedWalletDedupeKey(r.chain, r.address) !== dk);
  writeSavedWalletRecords(next);
  renderSavedWalletsPanel();
}

function setSavedWalletNickname(chain, address, rawName) {
  const dk = savedWalletDedupeKey(chain, address);
  if (!dk) return;
  const nickname = sanitizeWalletNickname(rawName);
  const list = readSavedWalletRecords();
  let found = false;
  const next = list.map((r) => {
    if (savedWalletDedupeKey(r.chain, r.address) !== dk) return r;
    found = true;
    const clean = { ...r, nickname };
    delete clean.label;
    return clean;
  });
  if (!found) return;
  writeSavedWalletRecords(next);
  renderSavedWalletsPanel();
}

function toggleSavedWalletRenameRow(rowEl, entering) {
  if (!rowEl) return;
  const view = rowEl.querySelector(".savedWalletsNameView");
  const edit = rowEl.querySelector(".savedWalletsNameEditWrap");
  if (!view || !edit) return;
  if (entering) {
    view.classList.add("hidden");
    edit.classList.remove("hidden");
    const inp = rowEl.querySelector(".savedWalletsNameInput");
    if (inp) {
      inp.focus();
      try {
        inp.select();
      } catch (_) {}
    }
    rowEl.classList.add("savedWalletsRow--editing");
  } else {
    view.classList.remove("hidden");
    edit.classList.add("hidden");
    rowEl.classList.remove("savedWalletsRow--editing");
  }
}

function updateSavedWalletsActionButtons() {
  const list = $("savedWalletsList");
  const addBtn = $("savedWalletsAddChecked");
  const selBtn = $("savedWalletsSelectAllVisible");
  if (!list || !addBtn || !selBtn) return;
  const anyChecked = !!list.querySelector('input.saved-wallets-cb:checked');
  const rows = !!list.querySelector(".savedWalletsRow");
  addBtn.disabled = !anyChecked;
  selBtn.disabled = !rows;
}

/** Append validated addresses into #walletInput, deduped, capped at MAX_WALLET_ADDRESSES. */
function appendAddressesToWalletTextarea(extra) {
  const input = $("walletInput");
  if (!input || !Array.isArray(extra)) return;

  const chain = getWalletParseChain();
  const existing = parseWalletAddressesFromInput(String(input.value || ""));
  const merged = [...existing];

  function hasAddr(a) {
    if (chain === "solana") return merged.some((x) => x === a);
    const low = String(a || "").trim().toLowerCase();
    return merged.some((x) => String(x).toLowerCase() === low);
  }

  for (const raw of extra) {
    let a = String(raw || "").trim();
    if (!a) continue;
    if (chain === "solana") {
      if (!isValidSolanaWalletAddress(a)) continue;
      if (!hasAddr(a)) merged.push(a);
    } else {
      a = a.toLowerCase();
      if (!isValidEvmWalletAddress(a)) continue;
      if (!hasAddr(a)) merged.push(a);
    }
    if (merged.length >= MAX_WALLET_ADDRESSES) break;
  }

  input.value = merged.join("\n");
  syncWalletsFromInput();
  setStatus(`Added wallets — ${merged.length} total in box (max ${MAX_WALLET_ADDRESSES}).`);
}

function renderSavedWalletsPanel() {
  const listEl = $("savedWalletsList");
  const hintEl = $("savedWalletsHint");
  const dropdown = $("savedWalletsDropdown");
  if (!listEl || !hintEl || !dropdown) return;

  const chain = getWalletParseChain();
  const all = readSavedWalletRecords();
  const filtered = all.filter((r) => String(r.chain || "").trim().toLowerCase() === chain);

  // User requested: no "Saved Ethereum ..." helper line in UI.
  hintEl.textContent = "";

  listEl.innerHTML = "";
  if (filtered.length === 0) {
    const empty = document.createElement("p");
    empty.className = "savedWalletsEmpty";
    empty.textContent = `No saved wallets for ${savedWalletsChainLabel(chain)}. Enter addresses and tap LOAD WALLET once they load successfully — we’ll remember them on this device.`;
    listEl.appendChild(empty);
  } else {
    const frag = document.createDocumentFragment();
    const seenUi = new Set();
    for (const r of filtered) {
      const dk = savedWalletDedupeKey(r.chain, r.address);
      if (seenUi.has(dk)) continue;
      seenUi.add(dk);

      const row = document.createElement("div");
      row.className = "savedWalletsRow";

      const cbWrap = document.createElement("div");
      cbWrap.className = "savedWalletsCbWrap";

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "saved-wallets-cb";
      cb.dataset.address = r.chain === "solana" ? r.address : String(r.address).toLowerCase();
      cb.dataset.chain = String(r.chain).trim().toLowerCase();
      cb.id = `savedWalCb_${savedWalletDedupeKey(r.chain, r.address).replace(/[^a-z0-9:]/gi, "_")}_${seenUi.size}`;
      cbWrap.appendChild(cb);

      const main = document.createElement("div");
      main.className = "savedWalletsMain";

      const nameView = document.createElement("div");
      nameView.className = "savedWalletsNameView";

      const nick = getSavedWalletDisplayName(r);
      const title = document.createElement("div");
      title.className = "savedWalletsNameTitle";
      if (nick) {
        title.textContent = nick;
        title.classList.add("savedWalletsNameTitle--filled");
      } else {
        title.textContent = "No name yet — tap Rename";
        title.classList.add("savedWalletsNameTitle--muted");
      }

      nameView.appendChild(title);

      const addrLine = document.createElement("div");
      addrLine.className = "savedWalletsAddrLine";
      addrLine.textContent = shortenWalletDisplay(r.address, chain === "solana" ? 8 : 6);

      const nameEditWrap = document.createElement("div");
      nameEditWrap.className = "savedWalletsNameEditWrap hidden";

      const nameInp = document.createElement("input");
      nameInp.type = "text";
      nameInp.className = "savedWalletsNameInput input";
      nameInp.maxLength = MAX_WALLET_NICKNAME_LEN;
      nameInp.value = nick;
      nameInp.placeholder = `Name (${MAX_WALLET_NICKNAME_LEN} chars max)`;
      nameInp.setAttribute("aria-label", "Wallet display name");

      const editBtns = document.createElement("div");
      editBtns.className = "savedWalletsEditBtns";

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "btn btnSmall savedWalletsRenameSave";
      saveBtn.textContent = "Save";
      saveBtn.addEventListener("click", (e) => {
        e.preventDefault();
        setSavedWalletNickname(r.chain, r.address, nameInp.value);
      });

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn btnSmall btnGhostSmall savedWalletsRenameCancel";
      cancelBtn.textContent = "Cancel";
      cancelBtn.addEventListener("click", (e) => {
        e.preventDefault();
        nameInp.value = getSavedWalletDisplayName(r);
        toggleSavedWalletRenameRow(row, false);
      });

      nameInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          setSavedWalletNickname(r.chain, r.address, nameInp.value);
        }
        if (e.key === "Escape") {
          e.preventDefault();
          nameInp.value = getSavedWalletDisplayName(r);
          toggleSavedWalletRenameRow(row, false);
        }
      });

      editBtns.appendChild(saveBtn);
      editBtns.appendChild(cancelBtn);
      nameEditWrap.appendChild(nameInp);
      nameEditWrap.appendChild(editBtns);

      main.appendChild(nameView);
      main.appendChild(nameEditWrap);
      main.appendChild(addrLine);

      const btnsCol = document.createElement("div");
      btnsCol.className = "savedWalletsBtnsCol";

      const renameBtn = document.createElement("button");
      renameBtn.type = "button";
      renameBtn.className = "savedWalletsRowRename";
      renameBtn.textContent = "Rename";
      renameBtn.title = "Set a friendly name";
      renameBtn.addEventListener("click", (e) => {
        e.preventDefault();
        if (nameEditWrap.classList.contains("hidden")) {
          nameInp.value = getSavedWalletDisplayName(r);
          toggleSavedWalletRenameRow(row, true);
        }
      });

      const forget = document.createElement("button");
      forget.type = "button";
      forget.className = "savedWalletsRowForget";
      forget.textContent = "Forget";
      forget.title = "Remove from saved wallets on this device";
      forget.addEventListener("click", (e) => {
        e.preventDefault();
        forgetSavedWalletRecord(r.chain, r.address);
      });

      btnsCol.appendChild(renameBtn);
      btnsCol.appendChild(forget);

      const rowLabelForCb = document.createElement("label");
      rowLabelForCb.className = "savedWalletsRowHitLabel";
      rowLabelForCb.htmlFor = cb.id;
      rowLabelForCb.appendChild(cbWrap);

      row.appendChild(rowLabelForCb);
      row.appendChild(main);
      row.appendChild(btnsCol);
      frag.appendChild(row);
    }
    listEl.appendChild(frag);
  }

  updateSavedWalletsActionButtons();
}

function wireSavedWalletsDropdown() {
  const listEl = $("savedWalletsList");
  const addBtn = $("savedWalletsAddChecked");
  const selBtn = $("savedWalletsSelectAllVisible");
  if (!listEl || !addBtn || !selBtn) return;
  if (listEl.dataset.savedWalletsBound === "1") return;
  listEl.dataset.savedWalletsBound = "1";

  listEl.addEventListener("change", (e) => {
    const t = e.target;
    if (t && t.matches && t.matches('input.saved-wallets-cb')) updateSavedWalletsActionButtons();
  });

  selBtn.addEventListener("click", (e) => {
    e.preventDefault();
    listEl.querySelectorAll('input.saved-wallets-cb').forEach((cb) => {
      cb.checked = true;
    });
    updateSavedWalletsActionButtons();
  });

  addBtn.addEventListener("click", (e) => {
    e.preventDefault();
    const chain = getWalletParseChain();
    const pick = [...listEl.querySelectorAll('input.saved-wallets-cb:checked')]
      .map((cb) => String(cb.dataset.address || "").trim())
      .filter(Boolean);
    if (!pick.length) return;
    appendAddressesToWalletTextarea(pick);
  });
}

// ---------- Manual selection modal ----------
function ensureManualSelectionModal() {
  if (manualModal.overlay) return manualModal.overlay;
  const overlay = document.createElement("div");
  overlay.id = "manualSelectionOverlay";
  overlay.className = "manual-selection-overlay hidden";
  overlay.setAttribute("aria-hidden", "true");
  overlay.innerHTML = `
    <div class="manual-selection-modal" role="dialog" aria-modal="true" aria-labelledby="manualSelectionTitle">
      <div class="manual-selection-header">
        <div class="manual-selection-headerTop">
          <button type="button" class="manual-selection-close" id="manualSelectionCloseX" aria-label="Close">×</button>
        </div>
        <div class="manual-selection-headerMain">
          <img
            id="manualSelectionHeaderBanner"
            class="manual-selection-headerBanner"
            src="src/assets/images/little-ollie-labs-logo.png"
            alt=""
            aria-hidden="true"
            decoding="async"
          />
          <h3 id="manualSelectionTitle" class="manual-selection-title"></h3>
        </div>
      </div>
      <div class="manual-selection-toolbar">
        <button type="button" class="btn btnSmall" id="manualSelectionModalSelectAll">Select All</button>
        <button type="button" class="btn btnSmall" id="manualSelectionModalClear">Clear</button>
        <button type="button" class="btn btnSmall manual-selection-retry-failed hidden" id="manualSelectionRetryFailed">↻ Retry failed images</button>
      </div>
      <div class="manual-selection-loading" id="manualSelectionLoadingBar" aria-live="polite">
        <p class="manual-selection-kid-note" id="manualSelectionKidNote">
          <span class="manual-selection-kid-note-line1">Please wait a moment — I’m only a kid doing the best I can :)</span>
          <span class="manual-selection-kid-note-line2">Keep tapping <strong>↻ Retry</strong> on any empty tiles while things load!</span>
        </p>
        <div class="manual-selection-loading-row">
          <span id="manualSelectionLoadLabel" class="manual-selection-load-label">Loading previews…</span>
          <span id="manualSelectionLoadFraction" class="manual-selection-load-fraction"></span>
        </div>
        <div class="manual-selection-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="manualSelectionProgressTrack">
          <div class="manual-selection-progress-fill" id="manualSelectionProgressFill"></div>
        </div>
      </div>
      <div class="manual-selection-scroll">
        <div class="manual-selection-grid" id="manualSelectionGrid"></div>
      </div>
      <div class="manual-selection-footer">
        <span class="manual-selection-count" id="manualSelectionCount"></span>
        <div class="manual-selection-footer-btns">
          <button type="button" class="btn btnSmall" id="manualSelectionCancel">Cancel</button>
          <button type="button" class="btn" id="manualSelectionConfirm">Confirm Selection</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  const stop = (e) => e.stopPropagation();
  overlay.querySelector(".manual-selection-modal").addEventListener("click", stop);
  overlay.addEventListener("click", () => cancelManualSelection());
  document.getElementById("manualSelectionCloseX").addEventListener("click", () => cancelManualSelection());
  document.getElementById("manualSelectionCancel").addEventListener("click", () => cancelManualSelection());
  document.getElementById("manualSelectionConfirm").addEventListener("click", () => confirmManualSelection());
  document.getElementById("manualSelectionModalSelectAll").addEventListener("click", () => {
    const c = state.collections.find((x) => x.key === manualModal.collectionKey);
    if (!c || !manualModal.draftKeys) return;
    manualModal.draftKeys.clear();
    for (const nft of c.nfts || []) {
      const k = getNFTSelectionKey(nft);
      if (k) manualModal.draftKeys.add(k);
    }
    refreshManualSelectionModalTiles();
  });
  document.getElementById("manualSelectionModalClear").addEventListener("click", () => {
    if (manualModal.draftKeys) manualModal.draftKeys.clear();
    refreshManualSelectionModalTiles();
  });
  const retryFailedBtn = document.getElementById("manualSelectionRetryFailed");
  if (retryFailedBtn) {
    retryFailedBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      retryAllFailedManualModalImages();
    });
  }

  manualModal.overlay = overlay;

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const o = manualModal.overlay;
    if (!o || o.classList.contains("hidden")) return;
    cancelManualSelection();
  });

  return overlay;
}

function modalThumbSrcForNFT(nft, candidateIndex = 0) {
  const raw = getImage(nft);
  if (!raw) return TILE_PLACEHOLDER_SRC;
  const list = buildImageCandidates(raw);
  if (!list.length) return TILE_PLACEHOLDER_SRC;
  const ci = Number(candidateIndex);
  const i = Math.min(Math.max(0, Number.isFinite(ci) ? ci : 0), list.length - 1);
  return list[i] || TILE_PLACEHOLDER_SRC;
}

function updateManualModalLoadProgress() {
  const bar = document.getElementById("manualSelectionLoadingBar");
  const fill = document.getElementById("manualSelectionProgressFill");
  const track = document.getElementById("manualSelectionProgressTrack");
  const label = document.getElementById("manualSelectionLoadLabel");
  const frac = document.getElementById("manualSelectionLoadFraction");
  const retryAll = document.getElementById("manualSelectionRetryFailed");
  const grid = document.getElementById("manualSelectionGrid");
  const st = manualModal.imageLoadState;
  if (!bar || !st) return;

  if (manualModal.waitingForNfts) {
    bar.classList.remove("manual-selection-loading--empty", "manual-selection-loading--done");
    bar.classList.add("manual-selection-loading--busy", "manual-selection-loading--waitNfts");
    if (label) label.textContent = "Loading NFT list for this collection…";
    if (frac) frac.textContent = "";
    if (fill) {
      fill.style.width = "12%";
      fill.style.background = "linear-gradient(90deg, hsl(200, 70%, 52%), hsl(210, 72%, 48%))";
      fill.style.boxShadow = "0 0 10px hsla(200, 82%, 55%, 0.45)";
    }
    if (track) {
      track.setAttribute("aria-valuenow", "0");
      track.setAttribute("aria-valuetext", "Waiting for NFTs");
    }
    if (retryAll) retryAll.classList.add("hidden");
    return;
  }

  bar.classList.remove("manual-selection-loading--waitNfts");

  if (st.total === 0) {
    bar.classList.add("manual-selection-loading--empty");
    bar.classList.remove("manual-selection-loading--busy", "manual-selection-loading--done");
    if (retryAll) retryAll.classList.add("hidden");
    return;
  }

  bar.classList.remove("manual-selection-loading--empty");
  const failedCount = manualModal._previewFailedKeys?.size ?? (grid ? grid.querySelectorAll(".manual-nft-tile--error").length : 0);
  const pct = Math.min(100, Math.round((st.settled / st.total) * 100));
  if (fill) {
    fill.style.width = `${pct}%`;
    const t = pct / 100;
    const hue = t * 118;
    const hue2 = Math.min(118, hue + 10);
    fill.style.background = `linear-gradient(90deg, hsl(${hue}, 78%, 52%), hsl(${hue2}, 72%, 46%))`;
    fill.style.boxShadow = `0 0 12px hsla(${hue}, 82%, 55%, 0.5)`;
  }
  if (frac) frac.textContent = `${st.settled} / ${st.total}`;
  if (track) {
    track.setAttribute("aria-valuenow", String(pct));
    track.setAttribute("aria-valuetext", `${st.settled} of ${st.total} previews`);
  }
  const busy = st.settled < st.total;
  if (label) {
    if (busy) label.textContent = "Loading previews…";
    else if (failedCount > 0) {
      label.textContent = "Some didn’t load — tap ↻ on a tile or use Retry failed";
    } else label.textContent = "All previews loaded";
  }
  bar.classList.toggle("manual-selection-loading--busy", busy);
  bar.classList.toggle("manual-selection-loading--done", !busy);
  if (retryAll) {
    if (failedCount > 0 && !busy) retryAll.classList.remove("hidden");
    else retryAll.classList.add("hidden");
  }
}

/** Reject broken responses, 1×1 tracking pixels, and “empty” proxy junk that still fires `load`. */
function isManualModalImageRenderable(img) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const MIN = 4;
  return w >= MIN && h >= MIN;
}

/** Grid image load: tolerate slow workers / GIF / AVIF progressive decode (timer alone used to falsely fail). */
const GRID_IMG_MIN_DIMENSION = 4;

function gridImageHasRenderableDimensions(img) {
  try {
    const nw = img.naturalWidth || 0;
    const nh = img.naturalHeight || 0;
    return (
      nw >= GRID_IMG_MIN_DIMENSION &&
      nh >= GRID_IMG_MIN_DIMENSION &&
      nw <= 8192 &&
      nh <= 8192
    );
  } catch (_) {
    return false;
  }
}

/**
 * `resolveRawUrlOntoImage` often returns immediately after setting `img.src` (memory cache, session peek).
 * Decoded width/height can still be 0 for a tick — that falsely triggered `markMissing` and "need attention"
 * until Retry, when the browser cache made dimensions appear synchronously.
 */
async function waitForGridImageDimensions(img, timeoutMs = 12000) {
  if (gridImageHasRenderableDimensions(img)) return true;

  try {
    if (typeof img.decode === "function") await img.decode();
  } catch (_) {
    /* Broken or undecodable; fall through to load/poll/error. */
  }
  if (gridImageHasRenderableDimensions(img)) return true;

  const ms = Math.max(400, Math.min(25000, Number(timeoutMs) || 12000));
  return await new Promise((resolve) => {
    const t0 = Date.now();
    let done = false;
    let pollTid = null;

    const cleanup = () => {
      if (pollTid != null) {
        clearInterval(pollTid);
        pollTid = null;
      }
      try {
        img.removeEventListener("load", onLoad);
        img.removeEventListener("error", onErr);
      } catch (_) {}
    };

    const finish = (v) => {
      if (done) return;
      done = true;
      cleanup();
      resolve(v);
    };

    const onLoad = () => {
      if (gridImageHasRenderableDimensions(img)) finish(true);
    };
    const onErr = () => finish(false);

    img.addEventListener("load", onLoad);
    img.addEventListener("error", onErr);

    pollTid = setInterval(() => {
      if (gridImageHasRenderableDimensions(img)) finish(true);
      else if (Date.now() - t0 >= ms) finish(gridImageHasRenderableDimensions(img));
    }, 80);

    try {
      if (img.complete && gridImageHasRenderableDimensions(img)) finish(true);
    } catch (_) {}
  });
}

/**
 * Try candidate URLs directly on the real grid `<img>` (single active fetch per candidate).
 * Avoids hidden `Image()` probes AND avoids starving slow loads with naive timers.
 */
async function tryAttachOneImageUrl(img, url, hardMs, useCors) {
  setImgCORS(img, useCors);
  const pollMs = 180;
  const winner = await new Promise((resolve) => {
    let settled = false;
    let hardTid = null;
    let pollTid = null;

    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (hardTid != null) clearTimeout(hardTid);
      if (pollTid != null) clearInterval(pollTid);
      hardTid = null;
      pollTid = null;
      try {
        img.onload = null;
        img.onerror = null;
      } catch (_) {}
      resolve(value);
    };

    const dimsOk = () => {
      try {
        const nw = img.naturalWidth || 0;
        const nh = img.naturalHeight || 0;
        return (
          img.complete &&
          nw >= GRID_IMG_MIN_DIMENSION &&
          nh >= GRID_IMG_MIN_DIMENSION &&
          nw < 8192 &&
          nh < 8192
        );
      } catch (_) {
        return false;
      }
    };

    hardTid = setTimeout(() => finish(dimsOk() ? url : null), hardMs);

    pollTid = setInterval(() => {
      if (dimsOk()) finish(url);
    }, pollMs);

    img.onload = () => finish(dimsOk() ? url : null);
    img.onerror = () => finish(null);

    try {
      try {
        img.removeAttribute("src");
      } catch (_) {
        img.src = "";
      }
      img.src = url;
    } catch (_) {
      finish(null);
    }
  });
  return winner ? String(winner) : null;
}

async function attachWorkingCandidateToImgElement(img, candidateUrls, timeoutMs = 28000) {
  const uniq = [...new Set((candidateUrls || []).map((u) => String(u || "").trim()).filter(Boolean))];
  if (!uniq.length) return null;

  try {
    img.decoding = "async";
  } catch (_) {}

  const hardMs = Math.max(8000, Math.min(55000, Number(timeoutMs) || 28000));

  for (const url of uniq) {
    let hit = await tryAttachOneImageUrl(img, url, hardMs, true);
    if (!hit) hit = await tryAttachOneImageUrl(img, url, hardMs, false);
    if (!hit) {
      await new Promise((r) => setTimeout(r, 350));
      hit = await tryAttachOneImageUrl(img, url, hardMs, true);
      if (!hit) hit = await tryAttachOneImageUrl(img, url, hardMs, false);
    }
    if (hit) return hit;

    try {
      img.src = GRID_LOADING_PLACEHOLDER_SRC;
    } catch (_) {}
    try {
      await new Promise((r) => setTimeout(r, 0));
    } catch (_) {}
  }

  return null;
}

/**
 * Session image-loader keys must be scoped per token when many NFTs share one pre-reveal image URL;
 * otherwise `peekResolvedForRawArt` / sessionStorage serve the wrong tile's cached resolution on desktop.
 */
function gridTileImageIdentity(tile) {
  if (!tile?.dataset) return null;
  const contract = String(tile.dataset.contract || "").trim().toLowerCase();
  const tokenId = String(tile.dataset.tokenId ?? "").trim();
  if (!contract || !tokenId) return null;
  return { contract, tokenId };
}

function nftImageCacheIdentity(nft) {
  if (!nft || typeof nft !== "object") return null;
  const contract = String(
    nft._contractAddress ||
      nft?.contract?.address ||
      nft?.collection?.address ||
      nft?.contractAddress ||
      ""
  )
    .trim()
    .toLowerCase();
  const tokenId = String(nft?._tokenId ?? nft?.tokenId ?? nft?.token_id ?? nft?.id?.tokenId ?? nft?.id ?? "").trim();
  if (!contract || !tokenId) return null;
  return { contract, tokenId };
}

/**
 * Same resolution path as grid tiles: cache, Worker proxy, gateway fallbacks, queued + timeout loads.
 * Uses `modules/imageLoader.js` for IPFS/Arweave gateway rotation + session cache (no indexer calls).
 * @returns {{ ok: boolean, winningUrl?: string }}
 */
async function resolveRawUrlOntoImage(img, rawUrl, opts = {}) {
  const raw = typeof rawUrl === "string" ? rawUrl.trim() : "";
  if (!raw) return { ok: false };

  const identity = opts.imageIdentity || null;
  const manualMw = typeof opts.manualThumbMax === "number" && opts.manualThumbMax > 0 ? opts.manualThumbMax : 0;
  const gridDirect = !!opts.gridDirect && manualMw <= 0;
  const mapManualTry = (u) => {
    if (!manualMw || !u) return u;
    return withManualModalMaxWidth(gridProxyUrl(u) || u, manualMw);
  };

  // Solana: support explicit candidate list (encoded) so we can try in order without changing the loader.
  // Format: "__CANDS__:<json>"
  let explicitCandidates = null;
  if (raw.startsWith("__CANDS__:")) {
    try {
      const json = raw.slice("__CANDS__:".length);
      const arr = JSON.parse(json);
      if (Array.isArray(arr)) {
        explicitCandidates = arr.map((s) => String(s || "").trim()).filter(Boolean);
      }
    } catch (_) {
      explicitCandidates = null;
    }
  }

  if (raw.startsWith("blob:")) {
    try {
      setImgCORS(img, false);
      try {
        img.removeAttribute("crossorigin");
      } catch (_) {}
      await queueImageLoad(() => loadImageWithTimeout(img, raw, 12000));
      return { ok: true, winningUrl: raw };
    } catch (_) {
      return { ok: false };
    }
  }

  const candidateCap = state?.whaleMode ? 18 : 24;
  let candidates = explicitCandidates?.length
    ? buildImageCandidatesFromSeeds(explicitCandidates, candidateCap)
    : buildImageCandidates(raw, opts.extraCandidates || []).slice(0, candidateCap);
  if (manualMw > 0) {
    candidates = candidates.map((u) => mapManualTry(u));
  }
  if (candidates.length === 0) return { ok: false };

  const remembered = rememberedWinningUrlForIdentity(identity);
  if (remembered) {
    candidates = [remembered, ...candidates.filter((u) => u !== remembered)];
  }

  const loaderId = cacheKeyFromRawArt(raw, identity);
  /** Large assets / cold worker cache need headroom — short timers caused mass false failures + retry. */
  const timeoutMs = state?.whaleMode ? 18000 : 26000;
  const verifyCacheHit = gridDirect || manualMw <= 0;

  for (const url of candidates) {
    if (!imageCache.has(url)) continue;
    const hit = imageCache.get(url);
    if (!hit || typeof hit !== "string") continue;
    const applied = await applyCachedWinningUrlToImg(img, hit, {
      verify: verifyCacheHit,
      timeoutMs: Math.min(9000, timeoutMs),
    });
    if (applied.ok) {
      for (const c of candidates) if (c) imageCache.set(c, applied.winningUrl);
      return { ok: true, winningUrl: applied.winningUrl };
    }
    invalidateFailedImageCacheSource(hit, loaderId);
  }

  if (gridDirect) {
    clearImageLoaderFailure(loaderId);
    const peek = peekResolvedForRawArt(loaderId);
    if (typeof peek === "string" && peek.trim()) {
      const hit = peek.trim();
      const applied = await applyCachedWinningUrlToImg(img, hit, {
        verify: true,
        timeoutMs: Math.min(9000, timeoutMs),
      });
      if (applied.ok) {
        for (const c of candidates) if (c) imageCache.set(c, applied.winningUrl);
        return { ok: true, winningUrl: applied.winningUrl };
      }
      invalidateFailedImageCacheSource(hit, loaderId);
    }

    const applyWin = (win) => {
      primeResolvedRawArt(loaderId, win);
      for (const c of candidates) if (c) imageCache.set(c, win);
      const sk = selectionKeyFromImageIdentity(identity);
      if (sk) resolvedImageBySelectionKey.set(sk, win);
      return { ok: true, winningUrl: win };
    };

    /** Queue limits concurrent grid fetches so CDN/worker/IPFS gateways don't 429/every-image-onerror stamps. */
    let win = await queueImageLoad(() => attachWorkingCandidateToImgElement(img, candidates, timeoutMs));
    if (win) return applyWin(win);

    clearImageLoaderFailure(loaderId);
    const rawArtForLoader =
      raw.startsWith("__CANDS__:") && explicitCandidates?.length ? explicitCandidates[0] : raw.startsWith("__CANDS__:") ? "" : raw;

    const resolved = await queueImageLoad(() =>
      resolveImageUrlWithCandidates(loaderId, candidates, {
        rawArt: rawArtForLoader,
        mapTryUrl: (u) => gridProxyUrl(u) || u,
        timeoutMs: Math.min(45000, timeoutMs + 10_000),
      })
    );
    if (resolved) {
      const applied = await applyCachedWinningUrlToImg(img, resolved, {
        verify: true,
        timeoutMs: Math.min(16_000, timeoutMs + 2000),
      });
      if (applied.ok) return applyWin(applied.winningUrl);
      invalidateFailedImageCacheSource(resolved, loaderId);
    }

    clearImageLoaderFailure(loaderId);
    return { ok: false };
  }

  const resolved = await queueImageLoad(() =>
    resolveImageUrlWithCandidates(loaderId, candidates, {
      rawArt: raw,
      mapTryUrl: (u) => (manualMw > 0 ? mapManualTry(u) : gridProxyUrl(u) || u),
      timeoutMs,
    })
  );

  if (resolved) {
    const applied = await applyCachedWinningUrlToImg(img, resolved, {
      verify: true,
      timeoutMs: Math.min(12000, timeoutMs),
    });
    if (applied.ok) {
      for (const c of candidates) {
        if (c) imageCache.set(c, applied.winningUrl);
      }
      if (opts.nft) rememberResolvedImageForKey(opts.nft, applied.winningUrl, { rawArt: raw, candidateUrls: candidates });
      return { ok: true, winningUrl: applied.winningUrl };
    }
    invalidateFailedImageCacheSource(resolved, loaderId);
    return { ok: false };
  }

  return { ok: false };
}

/** Full thumbnail load for manual picker — mirrors `loadTileImage` (proxy + fallbacks), then decode / size check. */
async function startManualModalThumbnailLoad(img, cell, retryBtn, nft, { isRetry } = {}) {
  const nftKey = getNFTSelectionKey(nft) || "";
  const prior = manualModal.previewKeyOutcome?.get(nftKey);

  cell.classList.remove("manual-nft-tile--error");
  retryBtn.hidden = true;
  delete cell.dataset.thumbCandIdx;

  if (isRetry) {
    try {
      manualModal.previewKeyOutcome?.delete(nftKey);
    } catch (_) {}
    manualModal._previewFailedKeys?.delete(nftKey);
  } else if (prior === "ok") {
    const rawOk = getImage(nft);
    if (!rawOk || !String(rawOk).trim()) {
      img.src = TILE_PLACEHOLDER_SRC;
      return;
    }
    img.src = GRID_LOADING_PLACEHOLDER_SRC;
    clearImageLoaderFailure(cacheKeyFromRawArt(String(rawOk || "").trim(), nftImageCacheIdentity(nft)));
    const resHit = await resolveRawUrlOntoImage(img, rawOk, {
      manualThumbMax: manualModalThumbMaxPx(),
      imageIdentity: nftImageCacheIdentity(nft),
      extraCandidates: collectNftImageUrlVariants(nft),
      nft,
    });
    if (resHit.ok && img.isConnected) {
      try {
        if (typeof img.decode === "function") await img.decode();
      } catch (_) {}
      if (isManualModalImageRenderable(img) && nft) primeImageCacheFromManualPreview(nft, img);
    }
    return;
  } else if (prior === "fail") {
    retryBtn.hidden = false;
    cell.classList.add("manual-nft-tile--error");
    img.src = TILE_PLACEHOLDER_SRC;
    return;
  }

  const raw = getImage(nft);
  if (!raw || !String(raw).trim()) {
    img.src = TILE_PLACEHOLDER_SRC;
    retryBtn.hidden = true;
    return;
  }

  img.src = GRID_LOADING_PLACEHOLDER_SRC;

  clearImageLoaderFailure(cacheKeyFromRawArt(String(raw || "").trim(), nftImageCacheIdentity(nft)));

  const res = await resolveRawUrlOntoImage(img, raw, {
    manualThumbMax: manualModalThumbMaxPx(),
    imageIdentity: nftImageCacheIdentity(nft),
    extraCandidates: collectNftImageUrlVariants(nft),
    nft,
  });
  let ok = res.ok;
  if (ok) {
    try {
      if (typeof img.decode === "function") await img.decode();
    } catch (_) {
      ok = false;
    }
    if (ok && !isManualModalImageRenderable(img)) ok = false;
  }

  const connected = img.isConnected && cell.isConnected;

  if (!ok) {
    if (connected) {
      retryBtn.hidden = false;
      cell.classList.add("manual-nft-tile--error");
      img.src = TILE_PLACEHOLDER_SRC;
    }
    if (isRetry) {
      manualModal.previewKeyOutcome?.set(nftKey, "fail");
      manualModal._previewFailedKeys?.add(nftKey);
    } else {
      finalizeManualPreviewKey(nftKey, "fail");
    }
  } else {
    if (connected) {
      retryBtn.hidden = true;
      cell.classList.remove("manual-nft-tile--error");
    }
    if (nft) {
      try {
        primeImageCacheFromManualPreview(nft, img);
      } catch (_) {}
    }
    if (isRetry) {
      manualModal.previewKeyOutcome?.set(nftKey, "ok");
      manualModal._previewFailedKeys?.delete(nftKey);
    } else {
      finalizeManualPreviewKey(nftKey, "ok");
    }
  }
  updateManualModalLoadProgress();
}

function retryManualModalImage(img, nft, retryBtn, cell) {
  void startManualModalThumbnailLoad(img, cell, retryBtn, nft, { isRetry: true });
}

async function retryAllFailedManualModalImages() {
  const grid = document.getElementById("manualSelectionGrid");
  const c = state.collections.find((x) => x.key === manualModal.collectionKey);
  const bulk = document.getElementById("manualSelectionRetryFailed");
  if (!grid || !c) return;
  const cells = [...grid.querySelectorAll(".manual-nft-tile--error")];
  if (!cells.length) return;
  if (bulk) {
    bulk.disabled = true;
    bulk.dataset.prevLabel = bulk.textContent || "";
    bulk.textContent = "⏳ Retrying…";
  }
  try {
    await Promise.all(
      cells.map(async (cell) => {
        const k = cell.dataset.nftKey;
        const nft = (c.nfts || []).find((n) => getNFTSelectionKey(n) === k);
        if (!nft) return;
        const img = cell.querySelector("img");
        const retryBtn = cell.querySelector(".manual-nft-tile-retry");
        if (img && retryBtn) await startManualModalThumbnailLoad(img, cell, retryBtn, nft, { isRetry: true });
      })
    );
  } finally {
    if (bulk) {
      bulk.disabled = false;
      bulk.textContent = bulk.dataset.prevLabel || "↻ Retry failed images";
      delete bulk.dataset.prevLabel;
    }
  }
}

function refreshManualSelectionModalTiles() {
  const grid = document.getElementById("manualSelectionGrid");
  const countEl = document.getElementById("manualSelectionCount");
  if (!grid || !manualModal.draftKeys) return;
  const draft = manualModal.draftKeys;
  grid.querySelectorAll(".manual-nft-tile").forEach((el) => {
    const k = el.dataset.nftKey;
    if (k && draft.has(k)) el.classList.add("manual-nft-tile--selected");
    else el.classList.remove("manual-nft-tile--selected");
  });
  if (countEl) countEl.textContent = `${draft.size} selected`;
}

/** Light shell so the overlay can paint before heavy grid DOM + image wiring. */
function primeManualModalOpenShell() {
  const grid = document.getElementById("manualSelectionGrid");
  const bar = document.getElementById("manualSelectionLoadingBar");
  const fill = document.getElementById("manualSelectionProgressFill");
  const frac = document.getElementById("manualSelectionLoadFraction");
  const label = document.getElementById("manualSelectionLoadLabel");
  const track = document.getElementById("manualSelectionProgressTrack");
  const retryAll = document.getElementById("manualSelectionRetryFailed");
  if (grid) {
    destroyManualModalVirtualizer();
    grid.innerHTML = "";
  }
  manualModal.imageLoadState = { total: 0, settled: 0 };
  manualModal.waitingForNfts = false;
  if (bar) {
    bar.classList.remove("manual-selection-loading--empty", "manual-selection-loading--done", "manual-selection-loading--waitNfts");
    bar.classList.add("manual-selection-loading--busy");
  }
  if (label) label.textContent = "Opening picker…";
  if (frac) frac.textContent = "";
  if (fill) {
    fill.style.width = "10%";
    fill.style.background = "linear-gradient(90deg, hsl(200, 70%, 52%), hsl(210, 72%, 48%))";
    fill.style.boxShadow = "0 0 10px hsla(200, 82%, 55%, 0.45)";
  }
  if (track) {
    track.setAttribute("aria-valuenow", "0");
    track.setAttribute("aria-valuetext", "Opening");
  }
  if (retryAll) retryAll.classList.add("hidden");
  const countEl = document.getElementById("manualSelectionCount");
  if (countEl) countEl.textContent = `${manualModal.draftKeys?.size ?? 0} selected`;
}

function renderManualSelectionModalGrid(collection) {
  const grid = document.getElementById("manualSelectionGrid");
  if (!grid) return;

  destroyManualModalVirtualizer();
  grid.innerHTML = "";
  grid.classList.remove("manual-selection-grid--virtual");
  grid.style.minHeight = "";
  manualModal.previewKeyOutcome = new Map();
  manualModal._previewFailedKeys = new Set();
  manualModal._manualLoadPaused = false;
  manualModal._sliceRebuildMs = [];
  manualModal._virtualCollection = collection;

  const bar = document.getElementById("manualSelectionLoadingBar");
  if (bar) {
    bar.classList.remove("manual-selection-loading--empty", "manual-selection-loading--done", "manual-selection-loading--waitNfts");
    bar.classList.add("manual-selection-loading--busy");
  }
  const retryAll = document.getElementById("manualSelectionRetryFailed");
  if (retryAll) retryAll.classList.add("hidden");

  const nfts = collection.nfts || [];
  if (nfts.length === 0) {
    manualModal.waitingForNfts = true;
    manualModal.imageLoadState = { total: 0, settled: 0 };
    const hold = document.createElement("div");
    hold.className = "manual-selection-nfts-waiting";
    hold.innerHTML =
      "<p class=\"manual-selection-nfts-waiting-title\">Getting your NFTs ready…</p>" +
      "<p class=\"manual-selection-nfts-waiting-hint\">You only need to tap <strong>Select Manually</strong> once — previews will fill in here when the list is ready (usually a few seconds).</p>";
    grid.appendChild(hold);
    updateManualModalLoadProgress();
    scheduleManualModalNftPoll();
    const countEl = document.getElementById("manualSelectionCount");
    if (countEl) countEl.textContent = `${manualModal.draftKeys?.size ?? 0} selected`;
    return;
  }

  manualModal.waitingForNfts = false;

  const itemIndices = [];
  for (let i = 0; i < nfts.length; i++) {
    if (getNFTSelectionKey(nfts[i])) itemIndices.push(i);
  }

  let loadableN = 0;
  for (const idx of itemIndices) {
    const nft = nfts[idx];
    const src = modalThumbSrcForNFT(nft);
    if (src && src !== TILE_PLACEHOLDER_SRC) loadableN++;
  }
  manualModal.imageLoadState = { total: loadableN, settled: 0 };

  const metrics = computeManualModalGridMetrics(grid);
  const totalRows = Math.max(1, Math.ceil(itemIndices.length / metrics.cols));
  const totalH = totalRows * metrics.rowStride - metrics.gap;
  grid.style.minHeight = `${Math.max(0, totalH)}px`;
  grid.classList.add("manual-selection-grid--virtual");

  const slice = document.createElement("div");
  slice.className = "manual-selection-virtual-slice";
  slice.style.gridTemplateColumns = `repeat(${metrics.cols}, 1fr)`;
  slice.style.gap = `${metrics.gap}px`;
  grid.appendChild(slice);

  manualModal._virtualSliceEl = slice;
  manualModal._virtualLayout = {
    ...metrics,
    itemIndices,
    totalRows,
    collectionKey: collection.key,
  };
  manualModal._virtualLastRange = null;

  wireManualModalVirtualizer(grid, collection);

  updateManualModalLoadProgress();

  const countEl = document.getElementById("manualSelectionCount");
  if (countEl) countEl.textContent = `${manualModal.draftKeys.size} selected`;
}

function toggleManualNFTSelection(nftKey) {
  if (!manualModal.draftKeys || !nftKey) return;
  if (manualModal.draftKeys.has(nftKey)) manualModal.draftKeys.delete(nftKey);
  else manualModal.draftKeys.add(nftKey);
  refreshManualSelectionModalTiles();
}

function openManualSelectionModal(collectionKey) {
  const c = state.collections.find((x) => x.key === collectionKey);
  if (!c) return;

  clearManualModalNftPoll();
  manualModal.waitingForNfts = false;

  const mode = state.selectionModeByCollection[collectionKey] || "none";
  const draft = new Set();
  if (mode === "manual") {
    const committed = state.selectedNFTsByCollection[collectionKey];
    if (committed) committed.forEach((id) => draft.add(id));
  } else if (mode === "all") {
    for (const nft of c.nfts || []) {
      const k = getNFTSelectionKey(nft);
      if (k) draft.add(k);
    }
  }

  manualModal.collectionKey = collectionKey;
  manualModal.draftKeys = draft;

  const overlay = ensureManualSelectionModal();
  syncManualSelectionModalHeader();
  primeManualModalOpenShell();

  overlay.classList.remove("hidden");
  overlay.setAttribute("aria-hidden", "false");
  syncBodyScrollLock();

  const openKey = collectionKey;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (manualModal.collectionKey !== openKey) return;
      const c2 = state.collections.find((x) => x.key === openKey);
      if (!c2) return;
      renderManualSelectionModalGrid(c2);
    });
  });
}

function closeManualSelectionModal() {
  clearManualModalNftPoll();
  manualModal.waitingForNfts = false;
  destroyManualModalVirtualizer();
  const overlay = manualModal.overlay;
  if (overlay) {
    overlay.classList.add("hidden");
    overlay.setAttribute("aria-hidden", "true");
  }
  syncBodyScrollLock();
  manualModal.collectionKey = null;
  manualModal.draftKeys = null;
}

function cancelManualSelection() {
  closeManualSelectionModal();
}

function confirmManualSelection() {
  const key = manualModal.collectionKey;
  const draft = manualModal.draftKeys;
  if (!key || !draft) {
    closeManualSelectionModal();
    return;
  }

  if (draft.size === 0) {
    state.selectionModeByCollection[key] = "none";
    delete state.selectedNFTsByCollection[key];
  } else {
    const c = state.collections.find((x) => x.key === key);
    const total = c?.nfts?.length ?? 0;
    if (total > 0 && draft.size >= total) {
      state.selectionModeByCollection[key] = "all";
      delete state.selectedNFTsByCollection[key];
    } else {
      state.selectionModeByCollection[key] = "manual";
      state.selectedNFTsByCollection[key] = new Set(draft);
    }
  }

  syncSelectedKeysFromSelection();
  renderCollectionsList();
  const buildBtn = $("gridBuildBtn");
  const exportBtn = $("gridExportBtn");
  if (buildBtn) buildBtn.disabled = !hasItemsForBuild();
  if (exportBtn) exportBtn.disabled = true;
  syncGridFooterButtons(!hasItemsForBuild(), true);
  renderTraitFiltersForSelected();
  updateGuideGlow();
  closeManualSelectionModal();
}

// ---------- Collection logos (Worker: Alchemy or Moralis contract metadata, async) ----------
/** Avoid dozens of simultaneous /img requests freezing the collections UI — cap starts per frame. */
const COLLECTION_THUMB_LOADS_PER_FRAME = 2;
let _collectionThumbQueue = [];
let _collectionThumbRaf = null;

function enqueueCollectionListImageLoad(setSrcFn) {
  _collectionThumbQueue.push(setSrcFn);
  if (_collectionThumbRaf != null) return;
  const pump = () => {
    _collectionThumbRaf = null;
    let n = COLLECTION_THUMB_LOADS_PER_FRAME;
    while (n-- > 0 && _collectionThumbQueue.length) {
      const fn = _collectionThumbQueue.shift();
      try {
        fn();
      } catch (_) {}
    }
    if (_collectionThumbQueue.length) {
      _collectionThumbRaf = requestAnimationFrame(pump);
    }
  };
  _collectionThumbRaf = requestAnimationFrame(pump);
}

let _collectionLogoPatchKeys = new Set();
let _collectionLogoPatchRaf = null;

/** When contract metadata returns a logo URL, patch only that row — do not rebuild the whole list. */
function scheduleCollectionLogoPatch(contractKey) {
  const k = String(contractKey || "").trim().toLowerCase();
  if (!k) return;
  _collectionLogoPatchKeys.add(k);
  if (_collectionLogoPatchRaf != null) return;
  _collectionLogoPatchRaf = requestAnimationFrame(() => {
    _collectionLogoPatchRaf = null;
    const keys = [..._collectionLogoPatchKeys];
    _collectionLogoPatchKeys.clear();
    for (const addr of keys) {
      patchCollectionLogoInList(addr);
    }
    syncManualSelectionModalHeader();
  });
}

function patchCollectionLogoInList(contractKey) {
  const list = $("collectionsList");
  if (!list) return;
  const k = String(contractKey || "").trim().toLowerCase();
  const row = list.querySelector(`[data-collection-key="${k}"]`);
  if (!row) return;
  const oldWrap = row.querySelector(".collectionLogoWrap");
  if (!oldWrap) return;
  const c = state.collections.find((x) => String(x.key || "").trim().toLowerCase() === k);
  if (!c) return;
  const newWrap = buildCollectionLogoThumb(c);
  oldWrap.replaceWith(newWrap);
}

function syncLogoFromCacheToCollections(contractKey, rawLogoUrl) {
  for (const col of state.collections || []) {
    if (col.key === contractKey) col.logo = rawLogoUrl;
  }
}

async function fetchCollectionLogoForContract(contractKey, chain) {
  const k = `${chain}::${contractKey}`;
  if (Object.prototype.hasOwnProperty.call(state.contractLogoCache, k)) {
    syncLogoFromCacheToCollections(contractKey, state.contractLogoCache[k]);
    scheduleCollectionLogoPatch(contractKey);
    return;
  }

  let p = state.contractLogoInflight.get(k);
  if (!p) {
    p = (async () => {
      const { rawLogoUrl } = await fetchContractMetadataFromWorker({ contract: contractKey, chain });
      const raw = rawLogoUrl && String(rawLogoUrl).trim() ? String(rawLogoUrl).trim() : null;
      state.contractLogoCache[k] = raw;
      state.contractLogoInflight.delete(k);
      syncLogoFromCacheToCollections(contractKey, raw);
      scheduleCollectionLogoPatch(contractKey);
      return raw;
    })().catch(() => {
      state.contractLogoCache[k] = null;
      state.contractLogoInflight.delete(k);
      syncLogoFromCacheToCollections(contractKey, null);
      scheduleCollectionLogoPatch(contractKey);
      return null;
    });
    state.contractLogoInflight.set(k, p);
  }
  await p;
}

/** Non-blocking: fetch contract logos after collections exist; does not require IMG_PROXY (display still proxies when available). */
function queueCollectionLogoFetches() {
  if (!state.collections?.length) return;
  const chain = state.chain || "eth";

  queueMicrotask(() => {
    const list = state.collections.filter((c) => /^0x[a-fA-F0-9]{40}$/.test(String(c.key || "").trim()));
    if (!list.length) return;

    const concurrency = 2;
    let idx = 0;

    async function worker() {
      while (idx < list.length) {
        const i = idx++;
        const c = list[i];
        try {
          await fetchCollectionLogoForContract(c.key, chain);
          await new Promise((r) => setTimeout(r, 75));
        } catch (_) {}
      }
    }

    Promise.all(Array.from({ length: concurrency }, () => worker())).catch(() => {});
  });
}

function makeCollectionLogoPlaceholder() {
  const d = document.createElement("div");
  d.className = "collectionLogoPlaceholder";
  d.setAttribute("aria-hidden", "true");
  return d;
}

/**
 * Collection / contract image from Alchemy NFT payloads (not token art).
 * getNFTsForOwner often includes contractMetadata.openSeaMetadata.imageUrl or contract.openSea.
 */
function extractCollectionLogoRawUrlFromNft(nft) {
  if (!nft || typeof nft !== "object") return null;
  const pick = (obj) => {
    if (!obj || typeof obj !== "object") return null;
    const u = obj.imageUrl || obj.image_url || obj.logo || obj.coverImageUrl;
    return typeof u === "string" && u.trim() ? u.trim() : null;
  };
  const cm = nft.contractMetadata;
  if (cm && typeof cm === "object") {
    const u =
      pick(cm.openSeaMetadata) ||
      pick(cm.openSea) ||
      (typeof cm.logoUrl === "string" && cm.logoUrl.trim() ? cm.logoUrl.trim() : null) ||
      (typeof cm.imageUrl === "string" && cm.imageUrl.trim() ? cm.imageUrl.trim() : null) ||
      (typeof cm.image_url === "string" && cm.image_url.trim() ? cm.image_url.trim() : null);
    if (u) return u;
  }
  const c = nft.contract;
  if (c && typeof c === "object") {
    const u = pick(c.openSeaMetadata) || pick(c.openSea);
    if (u) return u;
  }
  const col = nft.collection;
  if (col && typeof col === "object") {
    const u =
      pick(col.openSeaMetadata) ||
      pick(col.openSea) ||
      (typeof col.imageUrl === "string" && col.imageUrl.trim() ? col.imageUrl.trim() : null) ||
      (typeof col.image_url === "string" && col.image_url.trim() ? col.image_url.trim() : null);
    if (u) return u;
  }
  return null;
}

/** Square thumb: contract/collection logo only (proxied). No token image fallback. */
function buildCollectionLogoThumb(c) {
  const wrap = document.createElement("div");
  wrap.className = "collectionLogoWrap";

  const showPlaceholder = () => {
    wrap.innerHTML = "";
    wrap.appendChild(makeCollectionLogoPlaceholder());
  };

  /** List UI only — omit crossOrigin so more CDNs load; try proxy then direct gateways. */
  const appendImgWaterfall = (urls) => {
    const list = [...new Set((urls || []).filter(Boolean))];
    if (!list.length) {
      showPlaceholder();
      return;
    }
    const img = document.createElement("img");
    img.className = "collectionLogoThumb";
    img.alt = "";
    img.draggable = false;
    img.loading = "lazy";
    img.decoding = "async";
    try {
      if ("fetchPriority" in img) img.fetchPriority = "low";
    } catch (_) {}
    img.referrerPolicy = "no-referrer";
    let i = 0;
    img.onerror = () => {
      i++;
      if (i >= list.length) {
        showPlaceholder();
        return;
      }
      img.src = list[i];
    };
    wrap.appendChild(img);
    enqueueCollectionListImageLoad(() => {
      i = 0;
      img.src = list[0];
    });
  };

  const logoRaw = getCollectionLogoUrlForRow(c);
  if (logoRaw) {
    const raw = String(logoRaw).trim();
    const urls = buildImageCandidates(raw);
    if (urls.length) {
      appendImgWaterfall(urls);
      return wrap;
    }
    const nu = normalizeImageUrl(raw);
    if (nu) appendImgWaterfall([nu]);
    else showPlaceholder();
    return wrap;
  }

  wrap.appendChild(makeCollectionLogoPlaceholder());
  return wrap;
}

// ---------- Collections ----------
// ---------- Collection-first UX state (drives UI; core build logic stays in `state.*`) ----------
// Source of truth remains:
// - `state.selectionModeByCollection`
// - `state.selectedNFTsByCollection`
// - `state.includeCollectionLogoInBuild`
// This block exists so the UX can talk in terms of "selected collections / settings"
// without rewriting the grid builder.
const collectionFirstState = {
  /** Set of collection keys the user has interacted with (mode !== "none" or includeLogo). */
  selectedCollections: new Set(),
  /** { [collectionKey]: Set<nftSelectionKey> } (mirrors `state.selectedNFTsByCollection`) */
  selectedNFTs: Object.create(null),
  /** { [collectionKey]: { selectAll:boolean, manualSelection:string[], includeLogo:boolean } } */
  collectionSettings: Object.create(null),
};

function syncCollectionFirstFromCoreFor(collectionKey) {
  const key = String(collectionKey || "");
  if (!key) return;
  const mode = state.selectionModeByCollection[key] || "none";
  const manualSet = state.selectedNFTsByCollection[key];
  const includeLogo = state.includeCollectionLogoInBuild.has(key);

  collectionFirstState.collectionSettings[key] = {
    selectAll: mode === "all",
    manualSelection: Array.from(manualSet || []),
    includeLogo,
  };
  if (manualSet && manualSet.size) collectionFirstState.selectedNFTs[key] = new Set(manualSet);
  else delete collectionFirstState.selectedNFTs[key];

  const interacted = mode !== "none" || includeLogo;
  if (interacted) collectionFirstState.selectedCollections.add(key);
  else collectionFirstState.selectedCollections.delete(key);
}

function syncCollectionFirstFromCoreAll() {
  for (const c of state.collections || []) {
    if (!c?.key) continue;
    syncCollectionFirstFromCoreFor(c.key);
  }
}

// ---------- Collection actions modal ----------
let collectionActionsModal = {
  overlay: null,
  collectionKey: null,
};

function ensureCollectionActionsModal() {
  if (collectionActionsModal.overlay) return collectionActionsModal.overlay;

  const overlay = document.createElement("div");
  overlay.id = "collectionActionsOverlay";
  overlay.className = "collection-actions-overlay hidden";
  overlay.setAttribute("aria-hidden", "true");
  overlay.innerHTML = `
    <div class="collection-actions-modal" role="dialog" aria-modal="true" aria-labelledby="collectionActionsTitle">
      <div class="collection-actions-header">
        <div class="collection-actions-headerRow">
          <button type="button" class="collection-actions-back" id="collectionActionsBack">← SELECT MORE COLLECTIONS</button>
          <button type="button" class="collection-actions-close" id="collectionActionsCloseX" aria-label="Close">×</button>
        </div>
        <img class="collection-actions-topBanner" src="src/assets/images/little-ollie-labs-logo.png" alt="" aria-hidden="true" />
        <h3 class="collection-actions-title" id="collectionActionsTitle"></h3>
      </div>

      <div class="collection-actions-body">
        <p class="collection-actions-summary" id="collectionActionsSummary"></p>

        <div class="collection-actions-btns">
          <button type="button" class="btn collection-actions-choice" id="collectionActionsLogo">Add collection logo</button>
          <button type="button" class="btn collection-actions-choice" id="collectionActionsSelectAll">Select all NFTs</button>
          <button type="button" class="btn collection-actions-choice" id="collectionActionsSelectManual">Select manually</button>
        </div>

        <button type="button" class="btn btnPrimary collection-actions-build" id="collectionActionsBuild">🧩 BUILD GRID NOW</button>
      </div>
    </div>
  `;

  const stop = (e) => e.stopPropagation();
  overlay.querySelector(".collection-actions-modal").addEventListener("click", stop);
  overlay.addEventListener("click", () => closeCollectionActionsModal());

  document.body.appendChild(overlay);
  collectionActionsModal.overlay = overlay;

  const back = document.getElementById("collectionActionsBack");
  const closeX = document.getElementById("collectionActionsCloseX");
  const btnAll = document.getElementById("collectionActionsSelectAll");
  const btnManual = document.getElementById("collectionActionsSelectManual");
  const btnLogo = document.getElementById("collectionActionsLogo");
  const btnBuild = document.getElementById("collectionActionsBuild");

  if (back) back.addEventListener("click", () => closeCollectionActionsModal());
  if (closeX) closeX.addEventListener("click", () => closeCollectionActionsModal());

  if (btnAll)
    btnAll.addEventListener("click", () => {
      const key = collectionActionsModal.collectionKey;
      const c = state.collections.find((x) => x.key === key);
      if (!key || !c || !(c.nfts || []).length) return;
      state.selectionModeByCollection[key] = "all";
      delete state.selectedNFTsByCollection[key];
      syncSelectedKeysFromSelection();
      syncCollectionFirstFromCoreFor(key);
      renderCollectionsList();
      syncCollectionActionsModalUi();
      const exportBtn = $("gridExportBtn");
      if (exportBtn) exportBtn.disabled = true;
      syncGridFooterButtons(!hasItemsForBuild(), true);
      renderTraitFiltersForSelected();
      updateGuideGlow();
    });

  if (btnManual)
    btnManual.addEventListener("click", () => {
      const key = collectionActionsModal.collectionKey;
      const c = state.collections.find((x) => x.key === key);
      if (!key || !c || !(c.nfts || []).length) return;
      // Reuse existing manual selection modal; close this one so focus/scroll-lock stays simple.
      closeCollectionActionsModal();
      openManualSelectionModal(key);
    });

  if (btnLogo)
    btnLogo.addEventListener("click", () => {
      const key = collectionActionsModal.collectionKey;
      const c = state.collections.find((x) => x.key === key);
      if (!key || !c) return;
      const canAddLogo = !!(c.logo && toProxyUrl(c.logo));
      if (!canAddLogo) return;
      if (state.includeCollectionLogoInBuild.has(key)) state.includeCollectionLogoInBuild.delete(key);
      else state.includeCollectionLogoInBuild.add(key);
      syncCollectionFirstFromCoreFor(key);
      renderCollectionsList();
      syncCollectionActionsModalUi();
      const exportBtn = $("gridExportBtn");
      if (exportBtn) exportBtn.disabled = true;
      syncGridFooterButtons(!hasItemsForBuild(), true);
      renderTraitFiltersForSelected();
      notifyBuildAffectedByLogoOrCollectionChange();
      updateGuideGlow();
    });

  if (btnBuild)
    btnBuild.addEventListener("click", () => {
      if (!hasItemsForBuild()) return;
      closeCollectionActionsModal();
      buildGrid(); // existing builder merges selected collections + logo + customs
    });

  return overlay;
}

function openCollectionActionsModal(collectionKey) {
  const c = state.collections.find((x) => x.key === collectionKey);
  if (!c) return;
  ensureCollectionActionsModal();
  collectionActionsModal.collectionKey = c.key;
  syncCollectionActionsModalUi();
  const overlay = collectionActionsModal.overlay;
  overlay.classList.remove("hidden");
  overlay.classList.add("visible");
  overlay.setAttribute("aria-hidden", "false");
  syncBodyScrollLock();
}

function closeCollectionActionsModal() {
  const overlay = collectionActionsModal.overlay;
  if (!overlay) return;
  // Let the scale/opacity transition play, then fully hide.
  overlay.classList.remove("visible");
  overlay.setAttribute("aria-hidden", "true");
  collectionActionsModal.collectionKey = null;
  setTimeout(() => {
    // If it was reopened quickly, don't force-hide.
    if (overlay.classList.contains("visible")) return;
    overlay.classList.add("hidden");
    syncBodyScrollLock();
  }, 190);
}

function syncCollectionActionsModalUi() {
  const key = collectionActionsModal.collectionKey;
  const c = state.collections.find((x) => x.key === key);
  const title = document.getElementById("collectionActionsTitle");
  const summary = document.getElementById("collectionActionsSummary");
  const btnAll = document.getElementById("collectionActionsSelectAll");
  const btnManual = document.getElementById("collectionActionsSelectManual");
  const btnLogo = document.getElementById("collectionActionsLogo");
  const btnBuild = document.getElementById("collectionActionsBuild");

  if (!c) {
    if (title) title.textContent = "";
    if (summary) summary.textContent = "";
    if (btnBuild) btnBuild.disabled = true;
    return;
  }

  const displayName = shortenForDisplay(c.name) || "Collection";
  if (title) title.textContent = displayName;

  const total = c.count ?? c.nfts?.length ?? 0;
  const mode = state.selectionModeByCollection[c.key] || "none";
  const manualN = state.selectedNFTsByCollection[c.key]?.size ?? 0;
  const logoOn = state.includeCollectionLogoInBuild.has(c.key);
  const canAddLogo = !!(c.logo && toProxyUrl(c.logo));
  const hasNfts = (c.nfts || []).length > 0;

  const selText =
    mode === "all" ? "All NFTs selected" : mode === "manual" ? `${manualN} NFT${manualN === 1 ? "" : "s"} selected` : "No NFTs selected yet";
  const logoText = canAddLogo ? (logoOn ? "Logo will be included" : "Logo not included") : "No collection logo available";
  if (summary) summary.textContent = `${total} owned · ${selText} · ${logoText}`;

  if (btnAll) {
    btnAll.disabled = !hasNfts;
    btnAll.classList.toggle("collection-actions-choice--active", mode === "all");
  }
  if (btnManual) {
    btnManual.disabled = !hasNfts;
    btnManual.classList.toggle("collection-actions-choice--active", mode === "manual");
  }
  if (btnLogo) {
    btnLogo.disabled = !canAddLogo;
    btnLogo.setAttribute("aria-pressed", logoOn ? "true" : "false");
    btnLogo.classList.toggle("collection-actions-choice--active", logoOn && canAddLogo);
    btnLogo.textContent = logoOn ? "Collection logo in grid" : "Add collection logo";
  }

  // Global build button reflects multi-collection selection.
  if (btnBuild) btnBuild.disabled = !hasItemsForBuild();
}

function renderProductOptionsNftPanel() {
  const wrap = $("fgOptionsNftList");
  if (!wrap || !isAppV3()) return;
  wrap.innerHTML = "";
  syncSelectedKeysFromSelection();
  const cols = (state.collections || []).filter((c) => state.selectionModeByCollection[c.key] !== "none");
  if (!cols.length) {
    const p = document.createElement("p");
    p.className = "fg-editor-hint";
    p.textContent = "No NFTs selected. Include a collection from the Collections tab.";
    wrap.appendChild(p);
    return;
  }
  for (const c of cols) {
    const block = document.createElement("div");
    block.className = "fg-options-nft-col";
    const head = document.createElement("div");
    head.className = "fg-options-nft-col-head";
    const title = document.createElement("span");
    title.className = "fg-options-nft-col-title";
    title.textContent = shortenForDisplay(c.name) || c.key;
    const mode = state.selectionModeByCollection[c.key] || "none";
    const total = (c.nfts || []).length;
    const selectedN =
      mode === "all" ? total : state.selectedNFTsByCollection[c.key]?.size ?? 0;
    const meta = document.createElement("span");
    meta.className = "fg-options-nft-meta";
    meta.textContent = `${selectedN} of ${total} NFTs`;
    const manage = document.createElement("button");
    manage.type = "button";
    manage.className = "fg-text-btn";
    manage.textContent = "Choose NFTs";
    manage.addEventListener("click", () => {
      openManualSelectionModal(c.key);
      const obs = new MutationObserver(() => {
        if (!manualModal.overlay || manualModal.overlay.classList.contains("hidden")) {
          obs.disconnect();
          renderProductOptionsNftPanel();
          if (hasItemsForBuild()) buildGrid();
          syncFlexCounts();
          syncProductGridExportState();
        }
      });
      if (manualModal.overlay) obs.observe(manualModal.overlay, { attributes: true, attributeFilter: ["class"] });
    });
    head.appendChild(title);
    head.appendChild(meta);
    head.appendChild(manage);
    block.appendChild(head);
    const row = document.createElement("div");
    row.className = "fg-options-nft-thumbs";
    const manualSet = state.selectedNFTsByCollection[c.key];
    for (const nft of (c.nfts || []).slice(0, 32)) {
      const k = nftKey(nft);
      const included = mode === "all" || (manualSet && manualSet.has(k));
      const thumb = document.createElement("button");
      thumb.type = "button";
      thumb.className = "fg-options-nft-thumb" + (included ? "" : " fg-options-nft-thumb--out");
      thumb.title = included ? "Tap to exclude" : "Tap to include";
      const url = primaryRawArtUrlForNft(nft);
      if (url) {
        const img = document.createElement("img");
        img.src = url.startsWith("data:") ? url : `${getWorkerBase()}/img?url=${encodeURIComponent(url)}`;
        img.alt = "";
        img.loading = "lazy";
        img.decoding = "async";
        thumb.appendChild(img);
      }
      thumb.addEventListener("click", () => {
        if (mode === "all") {
          state.selectionModeByCollection[c.key] = "manual";
          const all = new Set((c.nfts || []).map((n) => nftKey(n)));
          all.delete(k);
          state.selectedNFTsByCollection[c.key] = all;
        } else {
          const set = state.selectedNFTsByCollection[c.key] || new Set();
          if (set.has(k)) set.delete(k);
          else set.add(k);
          state.selectedNFTsByCollection[c.key] = set;
          if (set.size === 0) state.selectionModeByCollection[c.key] = "none";
          else if (set.size === (c.nfts || []).length) {
            state.selectionModeByCollection[c.key] = "all";
            delete state.selectedNFTsByCollection[c.key];
          }
        }
        syncSelectedKeysFromSelection();
        renderProductOptionsNftPanel();
        if (hasItemsForBuild()) {
          buildGrid();
          syncFlexCounts();
          syncProductGridExportState();
        } else {
          setStatus("Include at least one NFT to export.");
          syncProductGridExportState();
        }
      });
      row.appendChild(thumb);
    }
    block.appendChild(row);
    wrap.appendChild(block);
  }
}

function renderCollectionsList() {
  const wrap = collectionsListMount();
  if (!wrap) return;

  wrap.innerHTML = "";
  syncSelectedKeysFromSelection();
  syncCollectionFirstFromCoreAll();

  // Collection-first: render cards; clicking a card opens a modal with actions.
  const grid = document.createElement("div");
  grid.className = "collection-grid";

  const items = (state.collections || []).slice();
  const totalCollections = items.length;
  const whaleMode = totalCollections > 120;
  const RENDER_BATCH = whaleMode ? 30 : 120;

  let i = 0;
  function renderNextChunk() {
    const end = Math.min(totalCollections, i + RENDER_BATCH);
    for (; i < end; i++) {
      const c = items[i];
      const card = document.createElement("button");
      card.type = "button";
      card.className = "collection-card";
      card.dataset.collectionKey = String(c.key || "").trim().toLowerCase();

    const count = c.count ?? c.nfts?.length ?? 0;
    const displayName = shortenForDisplay(c.name) || "Unknown Collection";
    const hasNfts = (c.nfts || []).length > 0;
    const mode = state.selectionModeByCollection[c.key] || "none";
    const selectedManualN = state.selectedNFTsByCollection[c.key]?.size ?? 0;
    const logoOn = state.includeCollectionLogoInBuild.has(c.key);
    const isSelected = mode !== "none" || logoOn;

    // Edge-case: collections with no NFTs can't be selected.
    if (!hasNfts) {
      card.disabled = true;
      card.title = "No NFTs found for this collection";
      card.classList.add("collection-card--disabled");
    }

    if (state.selectedKeys.has(c.key)) card.classList.add("selected");
    if (mode === "manual" && selectedManualN > 0) card.classList.add("collection-card--manualPicks");

    // Quick "Remove" so users can unselect without opening the modal.
    if (isSelected) {
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "collection-card-remove";
      removeBtn.textContent = "✖ Remove";
      removeBtn.title = "Remove this collection from selection";
      removeBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const k = c.key;
        state.selectionModeByCollection[k] = "none";
        delete state.selectedNFTsByCollection[k];
        state.includeCollectionLogoInBuild.delete(k);
        syncSelectedKeysFromSelection();
        syncCollectionFirstFromCoreFor(k);
        renderCollectionsList();
        const exportBtn = $("gridExportBtn");
        if (exportBtn) exportBtn.disabled = true;
        syncGridFooterButtons(!hasItemsForBuild(), true);
        renderTraitFiltersForSelected();
        notifyBuildAffectedByLogoOrCollectionChange();
        updateGuideGlow();
        if (isAppV3() && getFlowPane() === "flex") {
          if (hasItemsForBuild()) {
            buildGrid();
            syncFlexCounts();
            refreshProductOptionsPanels();
            syncProductGridExportState();
          } else {
            setStatus("Select at least one NFT to keep on your grid.");
            syncProductGridExportState();
          }
        }
      });
      card.appendChild(removeBtn);
      card.classList.add("collection-card--hasRemove");
    }

    const logoWrap = buildCollectionLogoThumb(c);
    logoWrap.classList.add("collection-card-logo");

    const name = document.createElement("div");
    name.className = "collection-card-name";
    name.textContent = displayName;

    const meta = document.createElement("div");
    meta.className = "collection-card-meta";

    const countEl = document.createElement("span");
    countEl.className = "collection-card-count";
    countEl.textContent = `${count}`;

    const suffix = getCollectionSelectionInlineSuffix(c);
    const selEl = document.createElement("span");
    selEl.className = "collection-card-selection";
    selEl.textContent =
      suffix ||
      (mode === "none"
        ? "Tap to choose"
        : mode === "all"
          ? "All selected"
          : `${selectedManualN} selected`);

    meta.appendChild(countEl);
    meta.appendChild(selEl);

    card.appendChild(logoWrap);
    card.appendChild(name);
    card.appendChild(meta);

    card.addEventListener("click", () => {
      if (!hasNfts) return;
      if (isAppV3()) {
        openManualSelectionModal(c.key);
        return;
      }
      openCollectionActionsModal(c.key);
    });

      grid.appendChild(card);
    }
    if (i < totalCollections) {
      requestAnimationFrame(renderNextChunk);
    } else {
      maybeRefreshManualModalGrid();
      syncManualSelectionModalHeader();
      renderTraitFiltersForSelected();
    }
  }

  wrap.appendChild(grid);
  renderNextChunk();
}

function setAllCollections(checked) {
  if (checked) {
    for (const c of state.collections) {
      if ((c.nfts || []).length === 0) continue;
      state.selectionModeByCollection[c.key] = "all";
      delete state.selectedNFTsByCollection[c.key];
    }
  } else {
    resetCollectionSelectionState();
  }
  syncSelectedKeysFromSelection();
  renderCollectionsList();

  const buildBtn = $("gridBuildBtn");
  const exportBtn = $("gridExportBtn");
  if (buildBtn) buildBtn.disabled = !hasItemsForBuild();
  if (exportBtn) exportBtn.disabled = true;
  syncGridFooterButtons(!hasItemsForBuild(), true);

  updateGuideGlow();
}

/** Build traitsByCollection: { [key]: { "Hat": { "Crown": 5, "Beanie": 3 }, ... } } */
function buildTraitsByCollection(collection) {
  const traits = {};
  const nfts = collection.nfts || [];
  for (const nft of nfts) {
    const attrs = getNFTAttributes(nft);
    for (const a of attrs) {
      const tt = (a?.trait_type || a?.traitType || a?.type || "").toString().trim();
      const val = String(a?.value ?? a?.trait_value ?? a?.display_value ?? "").trim();
      if (!tt) continue;
      if (!traits[tt]) traits[tt] = {};
      traits[tt][val] = (traits[tt][val] || 0) + 1;
    }
  }
  return traits;
}

/** Update trait sort state when dropdown changes. Instantly reorders grid. */
function onTraitChange(collectionKey, trait) {
  state.selectedSortByCollection[collectionKey] = trait;
  updateGrid();
  setBuildGridNeedsRebuild(false);
}

function setBuildGridNeedsRebuild(needs) {
  state.buildGridNeedsRebuild = !!needs;
  const btn = $("gridBuildBtn");
  if (!btn) return;
  if (needs) btn.classList.add("buildGridGlow");
  else btn.classList.remove("buildGridGlow");
}

/** Re-render grid using already-loaded NFTs. Instantly reorders when trait changes. */
function updateGrid() {
  const nftTileCount = queryAllGridTiles().filter(
    (c) => c.classList.contains("tile") && (c.dataset.kind === "nft" || c.dataset.kind === "missing")
  ).length;
  if (!hasItemsForBuild()) return;
  if (nftTileCount > 0) {
    reorderGrid();
  } else {
    buildGrid();
  }
}

/** Render per-collection trait sort dropdown (one per collection, trait type only). */
function renderTraitFiltersForSelected() {
  const container = document.getElementById("collectionTraitControls");
  if (!container) return;

  const chosen = getSelectedCollections();
  container.innerHTML = "";

  if (!chosen.length) return;

  syncGridCollectionOrderFromSelection();
  const ordered = orderCollectionsForGrid(chosen);

  ordered.forEach((c) => {
    const traitsByType = buildTraitsByCollection(c);
    const traitTypes = Object.keys(traitsByType).sort();

    const block = document.createElement("div");
    block.className = "collection-trait-control";
    block.dataset.collectionKey = c.key;

    const dragRow = document.createElement("div");
    dragRow.className = "collection-trait-dragRow";
    dragRow.draggable = true;
    dragRow.dataset.collectionKey = c.key;
    dragRow.title = "Drag to reorder this collection’s block in the grid";

    const handle = document.createElement("span");
    handle.className = "collection-trait-dragHandle";
    handle.textContent = "⋮⋮";
    handle.setAttribute("aria-hidden", "true");

    const nameEl = document.createElement("div");
    nameEl.className = "collection-name";
    nameEl.textContent = shortenForDisplay(c.name) || "Collection";

    dragRow.appendChild(handle);
    dragRow.appendChild(nameEl);

    const select = document.createElement("select");
    select.className = "input trait-type";
    select.dataset.key = c.key;
    select.draggable = false;

    const toTitleCase = (s) =>
      !s ? s : s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
    const options = [
      { value: "", label: "Original" },
      { value: "__random__", label: "Random" },
      ...traitTypes.map((t) => ({ value: t, label: toTitleCase(t) })),
    ];
    options.forEach((opt) => {
      const o = document.createElement("option");
      o.value = opt.value;
      o.textContent = opt.label;
      select.appendChild(o);
    });

    const selectedTrait = state.selectedSortByCollection[c.key] || "";
    select.value = selectedTrait;

    block.appendChild(dragRow);
    block.appendChild(select);
    container.appendChild(block);
  });
}

const TRAIT_ORDER_DRAG_MIME = "application/x-flexgrid-collection-key";

function installTraitOrderDragHandlers() {
  const el = document.getElementById("collectionTraitControls");
  if (!el || el._traitOrderDragInstalled) return;
  el._traitOrderDragInstalled = true;

  el.addEventListener("dragstart", (e) => {
    const row = e.target.closest(".collection-trait-dragRow");
    if (!row || !el.contains(row)) return;
    const key = row.dataset.collectionKey;
    if (!key) return;
    try {
      e.dataTransfer.setData(TRAIT_ORDER_DRAG_MIME, key);
      e.dataTransfer.setData("text/plain", key);
      e.dataTransfer.effectAllowed = "move";
    } catch (_) {}
    row.closest(".collection-trait-control")?.classList.add("collection-trait-control--dragging");
  });

  el.addEventListener("dragend", () => {
    el.querySelectorAll(".collection-trait-control--dragging, .collection-trait-control--dropTarget").forEach((node) => {
      node.classList.remove("collection-trait-control--dragging", "collection-trait-control--dropTarget");
    });
  });

  el.addEventListener("dragover", (e) => {
    const block = e.target.closest(".collection-trait-control");
    if (!block || !el.contains(block)) return;
    e.preventDefault();
    try {
      e.dataTransfer.dropEffect = "move";
    } catch (_) {}
    el.querySelectorAll(".collection-trait-control--dropTarget").forEach((n) => n.classList.remove("collection-trait-control--dropTarget"));
    block.classList.add("collection-trait-control--dropTarget");
  });

  el.addEventListener("drop", (e) => {
    const block = e.target.closest(".collection-trait-control");
    if (!block || !el.contains(block)) return;
    e.preventDefault();
    el.querySelectorAll(".collection-trait-control--dropTarget").forEach((n) => n.classList.remove("collection-trait-control--dropTarget"));
    let fromKey = "";
    try {
      fromKey = e.dataTransfer.getData(TRAIT_ORDER_DRAG_MIME) || e.dataTransfer.getData("text/plain");
    } catch (_) {}
    const toKey = block.dataset.collectionKey;
    if (!fromKey || !toKey) return;
    reorderGridCollectionKeys(fromKey, toKey);
    renderTraitFiltersForSelected();
    setBuildGridNeedsRebuild(false);
    updateGrid();
    setStatus("↕️ Collection blocks reordered in the grid");
  });
}

/** Get attributes array from NFT (handles multiple metadata structures). */
function getNFTAttributes(nft) {
  const attrs =
    nft?.rawMetadata?.attributes ||
    nft?.rawMetadata?.metadata?.attributes ||
    nft?.metadata?.attributes ||
    nft?.contractMetadata?.openSea?.traits ||
    [];
  if (Array.isArray(attrs)) return attrs;
  if (attrs && typeof attrs === "object" && !Array.isArray(attrs)) {
    return Object.entries(attrs).map(([k, v]) => ({ trait_type: k, value: v }));
  }
  return [];
}

/** Trait name variants for fuzzy matching (e.g. BG → Background). */
const TRAIT_VARIANTS = {
  bg: ["bg", "background", "backgrounds", "back", "background color", "base"],
  background: ["background", "backgrounds", "bg", "back", "background color", "base"],
  backgrounds: ["backgrounds", "background", "bg", "back", "background color", "base"],
  "background color": ["background color", "background", "backgrounds", "bg"],
  base: ["base", "background", "backgrounds", "bg"],
};

const BACKGROUND_TRAIT_PRIORITY = ["background", "backgrounds", "bg", "background color", "base", "back"];

/** Find the background trait type for a collection (for default sort on first build). */
function getDefaultBackgroundTrait(traitTypes) {
  const lower = (traitTypes || []).map((t) => String(t).trim().toLowerCase());
  for (const want of BACKGROUND_TRAIT_PRIORITY) {
    const idx = lower.findIndex((t) => t === want || t.includes(want));
    if (idx >= 0) return traitTypes[idx];
  }
  return "";
}

function getTraitMatchNames(selectedTrait) {
  const norm = String(selectedTrait || "").trim().toLowerCase();
  if (!norm) return [];
  if (TRAIT_VARIANTS[norm]) return TRAIT_VARIANTS[norm];
  return [norm];
}

const RANDOM_TRAIT_VALUE = "__random__";

function sortCollection(nfts, trait) {
  if (!nfts?.length) return nfts || [];
  if (!trait) return nfts;

  if (trait === RANDOM_TRAIT_VALUE) {
    const arr = [...nfts];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  const matchNames = getTraitMatchNames(trait);
  return [...nfts].sort((a, b) => {
    const getVal = (nft) => {
      const list = getNFTAttributes(nft);
      for (const x of list) {
        const tt = (x?.trait_type || x?.traitType || x?.type || "").toString().trim().toLowerCase();
        if (matchNames.includes(tt)) {
          const val = x?.value ?? x?.trait_value ?? x?.display_value ?? "";
          return String(val).trim();
        }
      }
      return "";
    };
    const aVal = getVal(a);
    const bVal = getVal(b);
    return aVal.toLowerCase().localeCompare(bVal.toLowerCase(), undefined, { sensitivity: "base" });
  });
}

function collectionLogoGridItemId(contractKey) {
  return `logo_${String(contractKey || "").trim().toLowerCase()}`;
}

/** One grid item for a collection’s proxied OpenSea/contract logo (not token art). */
function makeCollectionLogoGridItem(collection) {
  if (!collection?.logo || !collection.key) return null;
  const proxied = toProxyUrl(collection.logo);
  if (!proxied) return null;
  const addr = String(collection.key).trim().toLowerCase();
  return {
    id: collectionLogoGridItemId(addr),
    image: proxied,
    isCustom: true,
    isLogo: true,
    collectionKey: addr,
    sourceKey: addr,
    name: `${shortenForDisplay(collection.name) || "Collection"} logo`,
    contract: addr,
    tokenId: "",
  };
}

/** Apply per-collection trait sorting. Returns flat array of grid items.
 *  IMPORTANT: Each collection stays in its own block — never interleaved.
 *  When “Add logo” is on for a collection, that logo is the first tile in that block. */
function getSortedItemsForGrid(selectedCollections) {
  const all = [];
  for (const collection of selectedCollections) {
    const ck = collection.key;
    if (state.includeCollectionLogoInBuild.has(ck)) {
      const logoItem = makeCollectionLogoGridItem(collection);
      if (logoItem) all.push(logoItem);
    }
    const trait = state.selectedSortByCollection[ck] || "";
    const sorted = sortCollection(collection.nfts || [], trait);
    for (const nft of sorted) {
      const item = nftToGridItem(nft, ck);
      all.push(item);
    }
  }
  return all;
}

/** Add a collection by contract address (for collections Alchemy's discovery misses, e.g. OGenie) */
async function addCollectionByContract(contractInput) {
  const addr = (contractInput || "").trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
    const statusEl = $("addContractStatus");
    if (statusEl) statusEl.textContent = "Enter a valid contract address (0x + 40 hex chars)";
    return;
  }

  const normAddr = addr.toLowerCase();
  const statusEl = $("addContractStatus");
  const setAddStatus = (msg) => { if (statusEl) statusEl.textContent = msg || ""; };

  if (!state.wallets?.length) {
    setAddStatus("Load wallets first, then add a collection.");
    return;
  }
  if (!configLoaded) {
    setAddStatus("Configuration not loaded.");
    return;
  }

  try {
    setAddStatus("Fetching…");
    let allNfts = [];
    const chain = state.chain || "eth";
    for (const wallet of state.wallets) {
      const nfts = await fetchNFTsFromWorker({
        wallet,
        chain,
        contractAddresses: normAddr,
      }).catch(() => []);
      allNfts.push(...(nfts || []));
    }

    if (allNfts.length === 0) {
      setAddStatus("No NFTs found for this contract in your wallet(s). Try another chain or contract.");
      return;
    }

    const validNfts = allNfts.filter((n) => n && typeof n === "object");
    const normalized = validNfts.map((n) => normalizeNFT(n, chain));
    const deduped = dedupeNFTs(normalized);
    const expanded = expandNFTs(deduped);
    const newGrouped = groupByCollection(expanded);
    const newCol = newGrouped.find((c) => c.key === normAddr) || newGrouped[0];

    if (!newCol) {
      setAddStatus("Could not parse collection.");
      return;
    }

    state.collections = state.collections || [];
    const existing = state.collections.find((c) => c.key === normAddr);
    if (existing) {
      const nftKey = (n) =>
        n?._instanceId ||
        `${(n?.contract?.address || n?.collection?.address || n?.contractAddress || "").toString().toLowerCase()}:${(n?.tokenId ?? n?.token_id ?? n?.id ?? "").toString()}`;
      const seen = new Set(existing.nfts.map(nftKey));
      for (const nft of newCol.nfts) {
        const k = nftKey(nft);
        if (!seen.has(k)) {
          seen.add(k);
          existing.nfts.push(nft);
        }
      }
      existing.count = existing.nfts.length;
      if (!existing.logo && newCol.logo) existing.logo = newCol.logo;
      if (!existing.logo) {
        for (const nft of existing.nfts) {
          const u = extractCollectionLogoRawUrlFromNft(nft);
          if (u) {
            existing.logo = u;
            break;
          }
        }
      }
    } else {
      state.collections.push(newCol);
      state.collections.sort((a, b) => (b.nfts?.length ?? 0) - (a.nfts?.length ?? 0));
    }

    renderCollectionsList();
    queueCollectionLogoFetches();
    setAddStatus(`Added ${newCol.name}: ${newCol.count} NFT(s) ✅`);
    const inputEl = $("addContractInput");
    if (inputEl) inputEl.value = "";
  } catch (err) {
    setAddStatus("Error: " + (err?.message || "Could not add collection."));
    addError(err, "Add Collection by Contract");
  }
}

// ---------- Grid helpers ----------
function syncGridCollectionOrderFromSelection() {
  const chosen = getSelectedCollections();
  const keys = chosen.map((c) => c.key);
  const prev = state.gridCollectionOrder || [];
  const next = prev.filter((k) => keys.includes(k));
  for (const k of keys) {
    if (!next.includes(k)) next.push(k);
  }
  state.gridCollectionOrder = next;
}

function orderCollectionsForGrid(collections) {
  if (!collections?.length) return collections;
  const order = state.gridCollectionOrder || [];
  const keySet = new Set(collections.map((c) => c.key));
  const rank = new Map();
  order.forEach((k, i) => {
    if (keySet.has(k)) rank.set(k, i);
  });
  let max = order.length;
  for (const c of collections) {
    if (!rank.has(c.key)) {
      rank.set(c.key, max);
      max++;
    }
  }
  return [...collections].sort((a, b) => rank.get(a.key) - rank.get(b.key));
}

function reorderGridCollectionKeys(fromKey, toKey) {
  if (!fromKey || !toKey || fromKey === toKey) return;
  const arr = [...(state.gridCollectionOrder || [])];
  const fi = arr.indexOf(fromKey);
  const ti = arr.indexOf(toKey);
  if (fi === -1 || ti === -1) return;
  arr.splice(fi, 1);
  const ti2 = arr.indexOf(toKey);
  arr.splice(ti2, 0, fromKey);
  state.gridCollectionOrder = arr;
}

function flattenItems(chosen) {
  return getSortedItemsForGrid(orderCollectionsForGrid(chosen));
}

function clampInt(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

// ==========================
// Trait Group Sort (instant reorder)
// ==========================
state.currentGridItems = [];
syncOrderedItemsFromGrid();

function getGridChoice() {
  const v = $("gridSize")?.value || "auto";

  if (v === "custom") {
    const cols = clampInt($("customCols")?.value, 2, 50, 6);
    const rows = clampInt($("customRows")?.value, 2, 50, 6);
    const side = Math.max(cols, rows);
    const cap = side * side;
    return { mode: "fixed", cap, rows: side, cols: side };
  }

  if (v === "auto") return { mode: "auto" };

  const capHint = Math.max(1, Number(v));
  const side = Math.ceil(Math.sqrt(capHint));
  const cap = side * side;
  return { mode: "fixed", cap, rows: side, cols: side };
}

/** Registry of collage layouts. Add entries with type "template" + slots, or type "grid" for classic. */
const LAYOUTS = {
  classic: {
    name: "Classic Grid",
    type: "grid",
  },
  /** All template slots use square spans only: w === h (1, 2, or 3). */
  hero: {
    name: "Hero",
    comingSoon: true,
    type: "template",
    columns: 3,
    rows: 3,
    slots: [
      { x: 0, y: 0, w: 2, h: 2 },
      { x: 2, y: 0, w: 1, h: 1 },
      { x: 2, y: 1, w: 1, h: 1 },
      { x: 0, y: 2, w: 1, h: 1 },
      { x: 1, y: 2, w: 1, h: 1 },
      { x: 2, y: 2, w: 1, h: 1 },
    ],
  },
  /** Two medium (2×2) squares side by side on a 4×2 track grid. */
  split: {
    name: "Split",
    comingSoon: true,
    type: "template",
    columns: 4,
    rows: 2,
    slots: [
      { x: 0, y: 0, w: 2, h: 2 },
      { x: 2, y: 0, w: 2, h: 2 },
    ],
  },
  /** Four medium (2×2) tiles in a 4×4 mosaic. */
  mixed: {
    name: "Mixed",
    comingSoon: true,
    type: "template",
    columns: 4,
    rows: 4,
    slots: [
      { x: 0, y: 0, w: 2, h: 2 },
      { x: 2, y: 0, w: 2, h: 2 },
      { x: 0, y: 2, w: 2, h: 2 },
      { x: 2, y: 2, w: 2, h: 2 },
    ],
  },
};

function assertSquareTemplateSlots() {
  for (const id of Object.keys(LAYOUTS)) {
    const L = LAYOUTS[id];
    if (L.type !== "template" || !L.slots) continue;
    for (const s of L.slots) {
      if (s.w !== s.h) {
        console.error(`[LAYOUTS] "${id}" has non-square slot (w must equal h):`, s);
      }
    }
  }
}
assertSquareTemplateSlots();

function getSquareSlotsForLayout(layout) {
  if (layout.type !== "template" || !layout.slots) return [];
  return layout.slots.filter((s) => s && s.w === s.h && s.w > 0);
}

function getLayoutDefinition(layoutId) {
  const id = layoutId && LAYOUTS[layoutId] ? layoutId : "classic";
  return LAYOUTS[id];
}

/** Prefer classic when very few NFTs and user picked a rich template (optional auto-fit). */
function resolveBuildLayoutId(itemCount, requestedId) {
  const def = getLayoutDefinition(requestedId);
  if (def.comingSoon) return "classic";
  if (def.type === "grid") return "classic";
  const slotCount = getSquareSlotsForLayout(def).length;
  if (itemCount === 0) return "classic";
  if (itemCount > 0 && itemCount <= 2 && requestedId !== "classic") return "classic";
  if (itemCount < 3 && slotCount > 4 && requestedId !== "classic") return "classic";
  return requestedId;
}

function applySlotToTile(tile, slot) {
  if (!slot || slot.w !== slot.h) return;
  tile.style.gridColumn = `${slot.x + 1} / span ${slot.w}`;
  tile.style.gridRow = `${slot.y + 1} / span ${slot.h}`;
}

function clearTileGridPlacement(tile) {
  tile.style.gridColumn = "";
  tile.style.gridRow = "";
}

function prepareGridForTemplate(grid, layout) {
  grid.style.display = "grid";
  grid.style.gridTemplateColumns = `repeat(${layout.columns}, 1fr)`;
  grid.style.gridTemplateRows = `repeat(${layout.rows}, minmax(0, 1fr))`;
  grid.style.gap = "0";
  grid.style.aspectRatio = `${layout.columns} / ${layout.rows}`;
  grid.style.width = "100%";
  grid.dataset.layoutMode = "template";
}

function prepareGridForClassic(grid, cols, rows) {
  grid.style.display = "grid";
  grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  const r = rows != null && rows > 0 ? rows : cols;
  grid.style.gridTemplateRows = `repeat(${r}, minmax(0, 1fr))`;
  grid.style.gap = "0";
  grid.style.aspectRatio = `${cols} / ${r}`;
  grid.style.width = "100%";
  grid.dataset.layoutMode = "classic";
}

function clearAllGrids() {
  const wm = document.getElementById("wmGrid");
  const p = getGridPrimary();
  const o = getGridOverflow();
  if (wm && p) {
    const stack = p.closest(".gridStack");
    const wrap = p.closest(".gridWrap");
    if (stack) stack.appendChild(wm);
    else if (wrap) wrap.appendChild(wm);
  }
  if (p) p.innerHTML = "";
  if (o) o.innerHTML = "";
}

function showGridOverflow(show) {
  const o = getGridOverflow();
  if (!o) return;
  o.style.display = show ? "grid" : "none";
  o.setAttribute("aria-hidden", show ? "false" : "true");
}

/**
 * Classic grid dimensions.
 * When settingsAutoFillEmpty: square ⌈√n⌉ × ⌈√n⌉ (extra filler tiles).
 * Otherwise: minimum rectangle ⌈√n⌉ columns × ⌈n/cols⌉ rows.
 */
function computeGridDimensionsForCount(count) {
  const n = Math.max(1, count);
  const autoFill = state.settingsAutoFillEmpty !== false;
  const cols = Math.ceil(Math.sqrt(n));
  if (!autoFill) {
    const rows = Math.ceil(n / cols);
    return { cols, rows, totalSlots: cols * rows };
  }
  const side = Math.ceil(Math.sqrt(n));
  return { cols: side, rows: side, totalSlots: side * side };
}

function setTileDraggableForLayout(tile) {
  try {
    tile.draggable = false;
    tile.removeAttribute("draggable");
  } catch (_) {}
}

function syncLayoutPickerActiveStates() {
  for (const wrapId of ["stageLayoutPickerBtns", "settingsLayoutPicker"]) {
    const wrap = $(wrapId);
    if (!wrap) continue;
    wrap.querySelectorAll(".layoutPickerBtn, .settings-layout-btn").forEach((b) => {
      b.classList.toggle("layoutPickerBtn--active", b.dataset.layoutId === state.selectedLayout);
    });
  }
}

/** Shared by collections bar, stage bar, and settings drawer */
function onUserSelectLayout(id) {
  if (!LAYOUTS[id] || LAYOUTS[id].comingSoon) return;
  state.selectedLayout = id;
  if (LAYOUTS[state.selectedLayout]?.comingSoon) state.selectedLayout = "classic";
  syncLayoutPickerActiveStates();
  if (state.currentGridItems?.length && currentStep === 3) {
    BUILD_ID = Date.now();
    renderFullLayoutFromItems(state.currentGridItems.slice(), state.selectedLayout, BUILD_ID);
    enableDragDrop();
    if (state.imageLoadState.total > 0) updateImageProgress();
    requestAnimationFrame(syncWatermarkDOMToOneTile);
  } else {
    setBuildGridNeedsRebuild(true);
  }
  renderSettingsPanel();
}

function syncBodyScrollLock() {
  const manualOpen = manualModal.overlay && !manualModal.overlay.classList.contains("hidden");
  if (manualOpen || state.isSettingsOpen) document.body.style.overflow = "hidden";
  else document.body.style.overflow = "";
}

function applySettingsToLiveGrids() {
  const gapMap = { none: "0px", small: "4px", medium: "10px", large: "18px" };
  const g = gapMap[state.settingsGridSpacing] || "0px";
  const gridWrap = document.querySelector(".gridWrap");
  if (gridWrap) gridWrap.style.setProperty("--flexGridGap", g);

  const primary = getGridPrimary();
  const overflow = getGridOverflow();

  const stack = $("gridStack");
  if (stack) {
    stack.classList.toggle("gridStack--tileBorders", !!state.settingsTileBorder);
  }

  const meta = state.gridLayoutMeta;
  const keepSq = state.settingsKeepGridSquare !== false;
  if (primary && meta?.mode === "classic" && meta.columns && meta.rows) {
    primary.style.aspectRatio = keepSq ? `${meta.columns} / ${meta.rows}` : "auto";
  }
  if (overflow && overflow.style.display !== "none" && meta?.overflowCols && meta.overflowRows) {
    overflow.style.aspectRatio = keepSq ? `${meta.overflowCols} / ${meta.overflowRows}` : "auto";
  }
  if (primary && meta?.mode === "template") {
    const L = LAYOUTS[meta.layoutId];
    if (L && L.columns && L.rows) {
      primary.style.aspectRatio = keepSq ? `${L.columns} / ${L.rows}` : "auto";
    }
  }

  const stage = $("stage");
  if (stage) {
    stage.classList.toggle("settings-canvas--light", state.settingsCanvasBg === "light");
    stage.classList.toggle("settings-canvas--dark", state.settingsCanvasBg === "dark");
  }
}

function syncStageCaptionOverlay() {
  const el = $("stageCaptionOverlay");
  if (!el) return;
  const text = state.settingsStageCaption || "";
  el.textContent = text;
  el.hidden = !text;
  el.classList.toggle("stageCaptionOverlay--shadow", !!state.settingsTextShadow && !!text);
}

function promptAddStageCaption() {
  const cur = state.settingsStageCaption || "";
  const next = window.prompt("Caption text (shown on your collage preview):", cur);
  if (next === null) return;
  state.settingsStageCaption = next.trim();
  syncStageCaptionOverlay();
  renderSettingsPanel();
}

function clearAllCustomImages() {
  for (const item of state.customImages || []) {
    if (typeof item.image === "string" && item.image.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(item.image);
      } catch (_) {}
    }
  }
  state.customImages = [];
  state.selectedCustomImageIds.clear();
  setCustomImageRemoveMode(false);
  refreshGridAfterCustomImagesCleared();
  renderCustomImagesPanel();
  updateBuildButtonAvailability();
  updateGuideGlow();
  setStatus("Custom images cleared");
  renderSettingsPanel();
}

/**
 * File-upload grid tiles only. Collection logo tiles also set `isCustom` for tile keys — they must
 * not be removed when clearing imports.
 */
function isUserImportedCustomGridItem(it) {
  return !!(it && it.isCustom === true && it.sourceKey === "custom");
}

function setCustomImageRemoveMode(on) {
  state.customImageRemoveMode = !!on;
  const btn = $("gridRemoveImportedBtn");
  if (btn) {
    btn.textContent = on ? "✓ Done removing" : "🗑️ Remove images";
    btn.classList.toggle("btn--removeModeActive", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  }
  const stack = $("gridStack");
  if (stack) stack.classList.toggle("gridStack--customRemoveMode", on);
  syncCustomImageRemoveButtons();
  if (on) setStatus("Tap × on an image to remove it");
}

function toggleCustomImageRemoveMode() {
  if (!state.customImages?.length) {
    setStatus("No uploaded images to remove");
    return;
  }
  setCustomImageRemoveMode(!state.customImageRemoveMode);
}

function syncCustomImageRemoveButtons() {
  const stack = $("gridStack");
  if (!stack) return;

  stack.querySelectorAll(".tile-removeBtn").forEach((btn) => btn.remove());

  if (!state.customImageRemoveMode) return;

  for (const tile of stack.querySelectorAll(".tile")) {
    if (tile.dataset.kind === "empty") continue;
    const orderIdx = parseInt(tile.dataset.orderIndex, 10);
    if (!Number.isFinite(orderIdx)) continue;
    const item = state.currentGridItems?.[orderIdx];
    if (!isUserImportedCustomGridItem(item)) continue;

    const customId = getGridItemKey(item);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tile-removeBtn";
    btn.setAttribute("aria-label", "Remove image");
    btn.textContent = "×";
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      removeCustomImageFromGrid(customId);
    });
    tile.appendChild(btn);
  }
}

function removeCustomImageFromGrid(customId) {
  const id = String(customId || "").trim();
  if (!id) return;

  const item = (state.customImages || []).find((c) => c.id === id);
  if (item && typeof item.image === "string" && item.image.startsWith("blob:")) {
    try {
      URL.revokeObjectURL(item.image);
    } catch (_) {}
  }

  state.customImages = (state.customImages || []).filter((c) => c.id !== id);
  state.selectedCustomImageIds.delete(id);

  if (Array.isArray(state.currentGridItems) && state.currentGridItems.length) {
    const idx = state.currentGridItems.findIndex(
      (it) => isUserImportedCustomGridItem(it) && getGridItemKey(it) === id,
    );
    if (idx >= 0) {
      state.currentGridItems[idx] = GRID_EMPTY_SENTINEL;
      syncOrderedItemsFromGrid();
      reapplyLayoutAfterOrderChange();
    }
  }

  renderCustomImagesPanel();
  updateBuildButtonAvailability();
  updateGuideGlow();
  syncGridRemoveImportedBtnVisibility();

  if (!state.customImages.length) {
    setCustomImageRemoveMode(false);
    setStatus("All uploaded images removed");
    return;
  }

  syncCustomImageRemoveButtons();
  setStatus("Image removed — tap × on another or press Done removing");
}

/** Show “Remove images” on the grid toolbar only when there are uploaded custom images. */
function syncGridRemoveImportedBtnVisibility() {
  const btn = $("gridRemoveImportedBtn");
  if (!btn) return;
  const show = (state.customImages || []).length > 0;
  btn.hidden = !show;
  btn.setAttribute("aria-hidden", show ? "false" : "true");
}

/** If the live grid still shows imported tiles, drop them and re-render (classic / template). */
function refreshGridAfterCustomImagesCleared() {
  if (currentStep !== 3 || !Array.isArray(state.currentGridItems) || !state.currentGridItems.length) return;
  if (!state.currentGridItems.some((it) => isUserImportedCustomGridItem(it))) return;

  const meta = state.gridLayoutMeta;
  const filtered = state.currentGridItems.filter((it) => !isUserImportedCustomGridItem(it));
  const dense = filtered.filter((it) => !isGridSlotEmpty(it));
  BUILD_ID = Date.now();

  if (meta?.mode === "template" && meta.layoutId) {
    renderFullLayoutFromItems(dense, meta.layoutId, BUILD_ID);
  } else if (meta?.mode === "classic" && meta.columns != null && meta.totalSlots != null) {
    const padded = buildClassicPaddedItems(dense, meta.totalSlots);
    state.currentGridItems = padded;
    syncOrderedItemsFromGrid();
    reapplyLayoutAfterOrderChange();
  } else {
    renderFullLayoutFromItems(dense, "classic", BUILD_ID);
  }
  enableDragDrop();
  if (state.imageLoadState.total > 0) updateImageProgress();
  requestAnimationFrame(syncWatermarkDOMToOneTile);
}

function rebuildClassicFromDenseForSettings() {
  if (currentStep !== 3 || !state.currentGridItems?.length) return;
  if (state.gridLayoutMeta?.mode !== "classic") return;
  const dense = state.currentGridItems.filter((it) => !isGridSlotEmpty(it));
  BUILD_ID = Date.now();
  renderFullLayoutFromItems(dense, "classic", BUILD_ID);
  enableDragDrop();
  if (state.imageLoadState.total > 0) updateImageProgress();
  requestAnimationFrame(syncWatermarkDOMToOneTile);
}

let settingsPanelBound = false;

function ensureSettingsPanel() {
  if (document.getElementById("settingsPanel")) return;

  const overlay = document.createElement("div");
  overlay.id = "settingsOverlay";
  overlay.className = "settings-overlay";
  overlay.setAttribute("aria-hidden", "true");

  const panel = document.createElement("aside");
  panel.id = "settingsPanel";
  panel.className = "settings-panel";
  panel.setAttribute("aria-hidden", "true");
  panel.innerHTML = `
    <div class="settings-panel-header">
      <h2 class="settings-panel-title">Settings</h2>
      <button type="button" class="settings-panel-close" id="settingsPanelClose" aria-label="Close settings">×</button>
    </div>
    <div class="settings-panel-scroll">
      <section class="settings-section">
        <h3 class="settings-section-title">About</h3>
        <p class="settings-about-line">FlexGrid ${APP_SETTINGS_VERSION}</p>
        <p class="settings-about-sub">Built in real time 👊</p>
        <a class="settings-linkbtn" href="https://x.com/littleollienft" target="_blank" rel="noopener noreferrer">𝕏 Follow us on Twitter / X</a>
      </section>
      <section class="settings-section">
        <h3 class="settings-section-title">Canvas</h3>
        <p class="settings-hint">Background (stage behind grid)</p>
        <div class="settings-segment" role="group" aria-label="Stage background">
          <button type="button" class="settings-seg-btn" data-settings-canvas="theme">Theme</button>
          <button type="button" class="settings-seg-btn" data-settings-canvas="light">White</button>
          <button type="button" class="settings-seg-btn" data-settings-canvas="dark">Black</button>
        </div>
        <p class="settings-hint">Spacing between tiles</p>
        <div class="settings-segment" role="group" aria-label="Grid spacing">
          <button type="button" class="settings-seg-btn" data-settings-spacing="none">None</button>
          <button type="button" class="settings-seg-btn" data-settings-spacing="small">S</button>
          <button type="button" class="settings-seg-btn" data-settings-spacing="medium">M</button>
          <button type="button" class="settings-seg-btn" data-settings-spacing="large">L</button>
        </div>
        <label class="settings-toggle"><input type="checkbox" id="settingsTileBorder" /> Tile borders</label>
      </section>
      <section class="settings-section">
        <h3 class="settings-section-title">Grid / layout</h3>
        <p class="settings-hint">Layout</p>
        <div class="settings-layout-picker" id="settingsLayoutPicker" role="group" aria-label="Layout from settings"></div>
        <label class="settings-toggle"><input type="checkbox" id="settingsKeepSquare" checked /> Keep grid square</label>
        <label class="settings-toggle"><input type="checkbox" id="settingsAutoFill" checked /> Auto-fill empty spaces (classic)</label>
      </section>
      <section class="settings-section">
        <h3 class="settings-section-title">Import</h3>
        <button type="button" class="btn btnSmall settings-fullbtn" id="settingsImportBtn">Add more images</button>
        <button type="button" class="btn btnSmall settings-fullbtn settings-btn-muted" id="settingsClearCustomBtn">Clear Custom Images</button>
      </section>
      <section class="settings-section settings-section--comingSoon" aria-label="Text (coming soon)">
        <h3 class="settings-section-title">Text</h3>
        <p class="settings-coming-soon">Coming soon</p>
        <p class="settings-hint settings-hint--muted">Caption and text styling will land here in a future update.</p>
      </section>
      <section class="settings-section">
        <h3 class="settings-section-title">Feedback</h3>
        <p class="settings-about-line">FlexGrid ${APP_SETTINGS_VERSION}</p>
        <p class="settings-about-sub">We’re building this in real time 🙌</p>
        <a class="settings-linkbtn" href="mailto:Littleollienft@gmail.com?subject=FlexGrid%20feature%20idea">💡 Suggest Feature</a>
        <a class="settings-linkbtn" href="mailto:Littleollienft@gmail.com?subject=FlexGrid%20bug%20report">🐛 Report Issue</a>
      </section>
    </div>`;

  document.body.appendChild(overlay);
  document.body.appendChild(panel);

  overlay.addEventListener("click", () => closeSettings());
  panel.addEventListener("click", (e) => e.stopPropagation());

  const fillLayoutPicker = () => {
    const wrap = $("settingsLayoutPicker");
    if (!wrap) return;
    wrap.innerHTML = "";
    for (const id of Object.keys(LAYOUTS)) {
      const def = LAYOUTS[id];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btnSmall layoutPickerBtn settings-layout-btn";
      btn.dataset.layoutId = id;
      if (def.comingSoon) {
        btn.textContent = `${def.name} · soon`;
        btn.disabled = true;
        btn.classList.add("layoutPickerBtn--soon");
      } else {
        btn.textContent = def.name;
        btn.addEventListener("click", () => onUserSelectLayout(id));
      }
      wrap.appendChild(btn);
    }
  };
  fillLayoutPicker();

  if (!settingsPanelBound) {
    settingsPanelBound = true;
    panel.addEventListener("change", (e) => {
      const t = e.target;
      if (!(t instanceof HTMLInputElement)) return;
      if (t.id === "settingsTileBorder") {
        state.settingsTileBorder = t.checked;
        applySettingsToLiveGrids();
      }
      if (t.id === "settingsKeepSquare") {
        state.settingsKeepGridSquare = t.checked;
        applySettingsToLiveGrids();
      }
      if (t.id === "settingsAutoFill") {
        state.settingsAutoFillEmpty = t.checked;
        rebuildClassicFromDenseForSettings();
      }
    });

    panel.addEventListener("click", (e) => {
      const t = e.target;
      if (!(t instanceof HTMLElement)) return;
      if (t.dataset.settingsCanvas) {
        state.settingsCanvasBg = t.dataset.settingsCanvas;
        applySettingsToLiveGrids();
        renderSettingsPanel();
      }
      if (t.dataset.settingsSpacing) {
        state.settingsGridSpacing = t.dataset.settingsSpacing;
        applySettingsToLiveGrids();
        renderSettingsPanel();
      }
    });

    const closeBtn = $("settingsPanelClose");
    if (closeBtn) closeBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      closeSettings();
    });

    const imp = $("settingsImportBtn");
    const fileInput = $("importImageInput");
    if (imp && fileInput) imp.addEventListener("click", () => fileInput.click());

    const clr = $("settingsClearCustomBtn");
    if (clr) clr.addEventListener("click", () => clearAllCustomImages());

  }
}

function renderSettingsPanel() {
  const panel = $("settingsPanel");
  const overlay = $("settingsOverlay");
  const btn = $("settingsBtn");
  if (!panel || !overlay) return;

  if (state.isSettingsOpen) {
    panel.classList.add("open");
    overlay.classList.add("visible");
    overlay.setAttribute("aria-hidden", "false");
    panel.setAttribute("aria-hidden", "false");
    if (btn) btn.setAttribute("aria-expanded", "true");
  } else {
    panel.classList.remove("open");
    overlay.classList.remove("visible");
    overlay.setAttribute("aria-hidden", "true");
    panel.setAttribute("aria-hidden", "true");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }
  syncBodyScrollLock();

  panel.querySelectorAll("[data-settings-canvas]").forEach((el) => {
    if (!(el instanceof HTMLElement)) return;
    el.classList.toggle("settings-seg-btn--on", el.dataset.settingsCanvas === state.settingsCanvasBg);
  });
  panel.querySelectorAll("[data-settings-spacing]").forEach((el) => {
    if (!(el instanceof HTMLElement)) return;
    el.classList.toggle("settings-seg-btn--on", el.dataset.settingsSpacing === state.settingsGridSpacing);
  });

  const tb = $("settingsTileBorder");
  if (tb) tb.checked = !!state.settingsTileBorder;
  const ks = $("settingsKeepSquare");
  if (ks) ks.checked = state.settingsKeepGridSquare !== false;
  const af = $("settingsAutoFill");
  if (af) af.checked = state.settingsAutoFillEmpty !== false;
  syncLayoutPickerActiveStates();
}

function toggleSettings() {
  ensureSettingsPanel();
  state.isSettingsOpen = !state.isSettingsOpen;
  renderSettingsPanel();
}

function closeSettings() {
  state.isSettingsOpen = false;
  renderSettingsPanel();
}

/** Live layout switch on grid screen — no re-fetch, uses current item order. */
function renderStageLayoutPicker() {
  const wrap = $("stageLayoutPickerBtns");
  if (!wrap) return;
  wrap.innerHTML = "";
  for (const id of Object.keys(LAYOUTS)) {
    const def = LAYOUTS[id];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btnSmall layoutPickerBtn";
    btn.dataset.layoutId = id;
    if (def.comingSoon) {
      btn.textContent = `${def.name} · coming soon`;
      btn.disabled = true;
      btn.setAttribute("aria-disabled", "true");
      btn.title = "Coming soon";
      btn.classList.add("layoutPickerBtn--soon");
    } else {
      btn.textContent = def.name;
      btn.addEventListener("click", () => onUserSelectLayout(id));
    }
    wrap.appendChild(btn);
  }
  if (LAYOUTS[state.selectedLayout]?.comingSoon) state.selectedLayout = "classic";
  syncLayoutPickerActiveStates();
}

function updateBuildButtonAvailability() {
  const ok = hasItemsForBuild();
  const buildBtn = $("gridBuildBtn");
  if (buildBtn) buildBtn.disabled = !ok;
  updateCustomGridBuildBtn();
  const exp = $("gridExportBtn");
  syncGridFooterButtons(!ok, exp ? exp.disabled : true);
}

function renderCustomImagesPanel() {
  const list = $("customImagesList");
  if (!list) {
    syncGridRemoveImportedBtnVisibility();
    return;
  }
  list.innerHTML = "";
  for (const item of state.customImages || []) {
    const card = document.createElement("div");
    const selected = state.selectedCustomImageIds.has(item.id);
    card.className =
      "customImageCard customImageCard--import" + (selected ? " customImageCard--selected" : "");
    card.setAttribute("role", "button");
    card.tabIndex = 0;
    card.setAttribute("aria-pressed", selected ? "true" : "false");

    const removeX = document.createElement("button");
    removeX.type = "button";
    removeX.className = "customImageCardRemove";
    removeX.setAttribute("aria-label", "Remove image");
    removeX.textContent = "×";
    removeX.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (typeof item.image === "string" && item.image.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(item.image);
        } catch (_) {}
      }
      state.customImages = (state.customImages || []).filter((x) => x.id !== item.id);
      state.selectedCustomImageIds.delete(item.id);
      renderCustomImagesPanel();
      updateBuildButtonAvailability();
      updateGuideGlow();
    });
    card.appendChild(removeX);

    const thumbWrap = document.createElement("div");
    thumbWrap.className = "customImageCardThumb";
    const thumb = document.createElement("img");
    thumb.src = item.image;
    thumb.alt = item.name || "";
    thumb.draggable = false;
    thumbWrap.appendChild(thumb);
    if (item.isLogo) {
      const badge = document.createElement("span");
      badge.className = "customImageCardBadgeLogo";
      badge.textContent = "Logo";
      thumbWrap.appendChild(badge);
    }
    card.appendChild(thumbWrap);

    const hint = document.createElement("div");
    hint.className = "customImageCardHint";
    hint.textContent = selected ? "Selected" : "Tap to select";
    card.appendChild(hint);

    const toggleSelect = () => {
      if (state.selectedCustomImageIds.has(item.id)) state.selectedCustomImageIds.delete(item.id);
      else state.selectedCustomImageIds.add(item.id);
      renderCustomImagesPanel();
      updateBuildButtonAvailability();
      updateGuideGlow();
    };
    card.addEventListener("click", (e) => {
      if (e.target.closest(".customImageCardRemove")) return;
      toggleSelect();
    });
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggleSelect();
      }
    });

    list.appendChild(card);
  }
  syncGridRemoveImportedBtnVisibility();
}

function addCustomImagesFromFileList(fileList) {
  const files = Array.from(fileList || []).filter((f) => f && f.type && f.type.startsWith("image/"));
  if (!files.length) return 0;
  for (const f of files) {
    const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const url = URL.createObjectURL(f);
    state.customImages.push({
      id,
      image: url,
      isCustom: true,
      name: f.name || "Image",
      sourceKey: "custom",
    });
    state.selectedCustomImageIds.add(id);
  }
  renderCustomImagesPanel();
  updateBuildButtonAvailability();
  updateGuideGlow();
  return files.length;
}

/** Append items from merged selection that are not already on the grid (e.g. new imports). */
function appendNewItemsToCurrentGridFromSelection() {
  let current = state.currentGridItems;
  let merged = getMergedSortedGridItems();
  if (merged.length > FLEX_GRID_MAX_NFTS) {
    merged = merged.slice(0, FLEX_GRID_MAX_NFTS);
  }
  if (!merged.length) return false;

  if (!Array.isArray(current) || current.length === 0) {
    const dim = computeGridDimensionsForCount(merged.length);
    const padded = buildClassicPaddedItems(merged, dim.totalSlots);
    state.currentGridItems = padded;
    syncOrderedItemsFromGrid();
    return true;
  }

  const keys = new Set(
    current
      .filter((it) => !isGridSlotEmpty(it))
      .map((it) => getGridItemKey(it))
      .filter(Boolean)
  );
  const additions = merged.filter((it) => !keys.has(getGridItemKey(it)));
  if (!additions.length) return false;
  // Preserve explicit empty slots: fill the first currently-empty cells, then append overflow.
  const next = current.slice();
  let ai = 0;
  for (let i = 0; i < next.length && ai < additions.length; i++) {
    if (isGridSlotEmpty(next[i])) {
      next[i] = additions[ai++];
    }
  }
  while (ai < additions.length) {
    next.push(additions[ai++]);
  }
  state.currentGridItems = next;
  syncOrderedItemsFromGrid();
  return true;
}

/** Classic grid: grow columns/rows when a new import does not fit the current slot count (e.g. full 3×3 + import). */
function expandClassicGridAfterImportOverflow() {
  const meta = state.gridLayoutMeta;
  if (meta?.mode !== "classic" || meta.totalSlots == null) return false;
  const arr = state.currentGridItems;
  if (!Array.isArray(arr)) return false;
  const dense = arr.filter((it) => !isGridSlotEmpty(it));
  if (dense.length <= meta.totalSlots && arr.length <= meta.totalSlots) return false;

  const dim = computeGridDimensionsForCount(dense.length);
  const padded = buildClassicPaddedItems(dense, dim.totalSlots);
  state.currentGridItems = padded;
  syncOrderedItemsFromGrid();
  BUILD_ID = Date.now();
  renderFullLayoutFromItems(padded, "classic", BUILD_ID, {
    cols: dim.cols,
    rows: dim.rows,
    totalSlots: dim.totalSlots,
  });
  return true;
}

function finalizeCustomImageImport(addedCount) {
  if (!addedCount) return;
  if (currentStep === 3) {
    if (appendNewItemsToCurrentGridFromSelection()) {
      if (!expandClassicGridAfterImportOverflow()) {
        reapplyLayoutAfterOrderChange();
      } else {
        enableDragDrop();
        if (state.imageLoadState.total > 0) updateImageProgress();
        requestAnimationFrame(syncWatermarkDOMToOneTile);
      }
      setStatus(`✅ Added ${addedCount} image(s) to your grid`);
      return;
    }
  }
  setStatus(`✅ Added ${addedCount} image(s) — selected for build`);
}

function gridItemExpectsArtLoad(item) {
  if (!item || isGridSlotEmpty(item)) return false;
  if (item?.image && !isFlexGridNonArtImageUrl(item.image)) return true;
  if (typeof item?._rawImageUrl === "string" && item._rawImageUrl.trim() && !isFlexGridNonArtImageUrl(item._rawImageUrl)) {
    return true;
  }
  if (Array.isArray(item?._imageCandidates) && item._imageCandidates.length) return true;
  if (Array.isArray(item?.imageCandidates) && item.imageCandidates.length) return true;
  return false;
}

function updateImageTotalsAfterGridBuild(usedItems) {
  state.imageLoadState.total = usedItems.filter((item) => gridItemExpectsArtLoad(item)).length;
}

// ---------- Progressive grid rendering ----------
const INITIAL_TILE_COUNT = 96;
const PROGRESSIVE_BATCH_SIZE = 64;
const PROGRESSIVE_BATCH_DELAY_MS = 0;

// ---------- Solana image load throttling ----------
const SOLANA_EAGER_IMAGE_BUDGET = 60;
let solanaTileSeq = 0;
let solanaLazyObserver = null;

function resetSolanaLazyStateForBuild() {
  solanaTileSeq = 0;
  if (solanaLazyObserver) {
    try {
      solanaLazyObserver.disconnect();
    } catch (_) {}
  }
  solanaLazyObserver = null;
}

function ensureSolanaLazyObserver() {
  if (solanaLazyObserver) return solanaLazyObserver;
  solanaLazyObserver = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const tile = e.target;
        try {
          solanaLazyObserver.unobserve(tile);
        } catch (_) {}
        if (!tile || tile.dataset.kind !== "nft") continue;
        const raw = String(tile.dataset.rawUrl || "").trim();
        if (!raw) continue;
        let img = tile.querySelector("img");
        if (!img) continue;
        if (img.dataset.didStartLoad === "1") continue;
        img.dataset.didStartLoad = "1";
        loadTileImage(tile, img, raw).catch(() => {});
      }
    },
    { root: null, rootMargin: "500px", threshold: 0.01 }
  );
  return solanaLazyObserver;
}

function shouldLazyLoadTileImage() {
  const ch = String(state.chain || "").trim().toLowerCase();
  if (ch !== "solana") return false;
  // UX: small collections must show immediately (avoid “looks broken”).
  // Also avoids cases where IntersectionObserver fails to fire promptly on some iOS WebKit builds.
  const total = Number(state?.imageLoadState?.total || 0);
  if (Number.isFinite(total) && total > 0 && total <= 80) return false;
  return solanaTileSeq >= SOLANA_EAGER_IMAGE_BUDGET;
}

function kickstartVisibleTileLoads(maxTiles = 40) {
  const cap = Math.max(1, Math.min(160, Math.round(Number(maxTiles) || 40)));
  const roots = [];
  const p = getGridPrimary();
  const o = getGridOverflow();
  if (p) roots.push(p);
  if (o && o.style.display !== "none") roots.push(o);
  let started = 0;
  for (const root of roots) {
    const tiles = root.querySelectorAll(".tile[data-kind='nft']");
    for (let i = 0; i < tiles.length && started < cap; i++) {
      const tile = tiles[i];
      const raw = String(tile?.dataset?.rawUrl || "").trim();
      if (!raw) continue;
      const img = tile.querySelector("img");
      if (!img) continue;
      if (img.dataset.didStartLoad === "1") continue;
      img.dataset.didStartLoad = "1";
      started++;
      loadTileImage(tile, img, raw).catch(() => {});
    }
    if (started >= cap) break;
  }
}

/** Classic grid: padded slot list (NFTs + GRID_EMPTY_SENTINEL), length === totalSlots — no trailing filler pass. */
function scheduleProgressiveClassicPaddedGrid(grid, padded, buildId, orderIndexOffset = 0) {
  let visibleCount = Math.min(INITIAL_TILE_COUNT, padded.length);

  function addBatch() {
    if (BUILD_ID !== buildId) return;
    const end = Math.min(visibleCount + PROGRESSIVE_BATCH_SIZE, padded.length);
    for (let i = visibleCount; i < end; i++) {
      const tile = makeGridTileForClassicSlot(padded[i], String(orderIndexOffset + i));
      clearTileGridPlacement(tile);
      setTileDraggableForLayout(tile);
      grid.appendChild(tile);
    }
    visibleCount = end;
    requestAnimationFrame(syncWatermarkDOMToOneTile);
    if (visibleCount < padded.length) {
      setTimeout(addBatch, PROGRESSIVE_BATCH_DELAY_MS);
    } else {
      kickstartVisibleTileLoads(900);
      scheduleAutomaticMissingImageRetry(buildId);
    }
  }

  if (visibleCount < padded.length) {
    setTimeout(addBatch, PROGRESSIVE_BATCH_DELAY_MS);
  } else {
    kickstartVisibleTileLoads(900);
    scheduleAutomaticMissingImageRetry(buildId);
  }
}

function scheduleProgressiveTiles(grid, usedItems, totalSlots, buildId, orderIndexOffset = 0) {
  let visibleCount = Math.min(INITIAL_TILE_COUNT, usedItems.length);

  function addBatch() {
    if (BUILD_ID !== buildId) return;
    const end = Math.min(visibleCount + PROGRESSIVE_BATCH_SIZE, usedItems.length);
    for (let i = visibleCount; i < end; i++) {
      const tile = makeNFTTile(usedItems[i]);
      tile.dataset.orderIndex = String(orderIndexOffset + i);
      clearTileGridPlacement(tile);
      setTileDraggableForLayout(tile);
      grid.appendChild(tile);
    }
    visibleCount = end;
    requestAnimationFrame(syncWatermarkDOMToOneTile);
    if (visibleCount < usedItems.length) {
      setTimeout(addBatch, PROGRESSIVE_BATCH_DELAY_MS);
    } else {
      const remaining = totalSlots - usedItems.length;
      for (let j = 0; j < remaining; j++) {
        const filler = makeFillerTile();
        delete filler.dataset.orderIndex;
        clearTileGridPlacement(filler);
        setTileDraggableForLayout(filler);
        grid.appendChild(filler);
      }
      requestAnimationFrame(syncWatermarkDOMToOneTile);
    }
  }

  if (visibleCount < usedItems.length) {
    setTimeout(addBatch, PROGRESSIVE_BATCH_DELAY_MS);
  } else {
    const remaining = totalSlots - usedItems.length;
    for (let j = 0; j < remaining; j++) {
      const filler = makeFillerTile();
      delete filler.dataset.orderIndex;
      clearTileGridPlacement(filler);
      setTileDraggableForLayout(filler);
      grid.appendChild(filler);
    }
  }
}

/**
 * Single renderer: classic grid, or template primary + optional overflow grid for remaining items.
 * @param classicOverride — preserve column/slot count when shuffling classic layout
 */
function renderFullLayoutFromItems(items, layoutId, buildId, classicOverride = null) {
  const grid = getGridPrimary();
  const overflowEl = getGridOverflow();
  if (!grid) return;

  try {
  state.imageLoadState = {
    total: 0,
    loaded: 0,
    failed: 0,
    retrying: 0,
  };

  const layoutDef = getLayoutDefinition(layoutId);
  clearAllGrids();
  showGridOverflow(false);

  const templateSlots = layoutDef.type === "template" ? getSquareSlotsForLayout(layoutDef) : [];

  if (layoutDef.type !== "template" || !templateSlots.length) {
    const choice = getGridChoice();
    let rows;
    let cols;
    let totalSlots;
    let usedItems;
    if (classicOverride && classicOverride.cols != null && classicOverride.totalSlots != null) {
      cols = classicOverride.cols;
      totalSlots = classicOverride.totalSlots;
      rows = classicOverride.rows ?? Math.ceil(totalSlots / Math.max(1, cols));
      usedItems = items.slice(0, totalSlots);
    } else if (choice.mode === "fixed") {
      rows = choice.rows;
      cols = choice.cols;
      totalSlots = choice.cap;
      usedItems = items.slice(0, totalSlots);
    } else {
      const dim = computeGridDimensionsForCount(items.length);
      cols = dim.cols;
      rows = dim.rows;
      totalSlots = dim.totalSlots;
      usedItems = items;
    }

    const paddedClassic = buildClassicPaddedItems(usedItems, totalSlots);
    // Remove trailing fully-empty rows (pure padding) so the grid doesn't render
    // a bottom "free line" when the last tiles are empty.
    let lastNonEmptyIndex = -1;
    for (let i = paddedClassic.length - 1; i >= 0; i--) {
      if (!isGridSlotEmpty(paddedClassic[i])) {
        lastNonEmptyIndex = i;
        break;
      }
    }
    const neededRows = Math.max(1, Math.ceil((lastNonEmptyIndex + 1) / Math.max(1, cols)));
    const desiredTotalSlots = neededRows * cols;
    let trimmedPaddedClassic = paddedClassic;
    if (desiredTotalSlots < totalSlots) {
      rows = neededRows;
      totalSlots = desiredTotalSlots;
      trimmedPaddedClassic = paddedClassic.slice(0, totalSlots);
    }

    state.currentGridItems = trimmedPaddedClassic;
    state.gridLayoutMeta = {
      mode: "classic",
      layoutId: "classic",
      columns: cols,
      rows,
      totalSlots,
      primarySlotCount: null,
      overflowCols: null,
      overflowTotalSlots: null,
    };

    prepareGridForClassic(grid, cols, rows);
    const denseForLog = trimmedPaddedClassic.filter((it) => !isGridSlotEmpty(it));
    const noImageCount = denseForLog.filter((it) => !it?.image).length;
    if (DEV && noImageCount > 0) {
      console.log(`buildGrid: ${noImageCount} tile(s) have no image (using placeholder)`);
    }

    const initialCount = Math.min(INITIAL_TILE_COUNT, trimmedPaddedClassic.length);
    for (let i = 0; i < initialCount; i++) {
      const tile = makeGridTileForClassicSlot(trimmedPaddedClassic[i], String(i));
      clearTileGridPlacement(tile);
      setTileDraggableForLayout(tile);
      grid.appendChild(tile);
    }
    scheduleProgressiveClassicPaddedGrid(grid, trimmedPaddedClassic, buildId, 0);
    updateImageTotalsAfterGridBuild(denseForLog);
    kickstartVisibleTileLoads(Math.min(900, trimmedPaddedClassic.length));
    syncOrderedItemsFromGrid();
    requestAnimationFrame(syncWatermarkDOMToOneTile);
    scheduleAutomaticMissingImageRetry(buildId);
    return;
  }

  const slots = templateSlots;
  const primaryItems = items.slice(0, slots.length);
  const remainingItems = items.slice(slots.length);

  state.currentGridItems = items.slice();
  state.gridLayoutMeta = {
    mode: "template",
    layoutId,
    columns: layoutDef.columns,
    rows: layoutDef.rows,
    totalSlots: slots.length,
    primarySlotCount: slots.length,
    overflowCols: null,
    overflowTotalSlots: null,
  };

  prepareGridForTemplate(grid, layoutDef);
  const noImageCountP = primaryItems.filter((it) => !it?.image).length;
  if (DEV && noImageCountP > 0) {
    console.log(`buildGrid: ${noImageCountP} primary tile(s) have no image (using placeholder)`);
  }

  for (let i = 0; i < slots.length; i++) {
    const tile = i < primaryItems.length ? makeNFTTile(primaryItems[i]) : makeFillerTile();
    if (i < primaryItems.length) tile.dataset.orderIndex = String(i);
    else delete tile.dataset.orderIndex;
    applySlotToTile(tile, slots[i]);
    setTileDraggableForLayout(tile);
    grid.appendChild(tile);
  }

  updateImageTotalsAfterGridBuild(items.filter((it) => !isGridSlotEmpty(it)));
  if ((state?.imageLoadState?.total || 0) > 0 && (state.imageLoadState.total || 0) <= 80) {
    kickstartVisibleTileLoads(60);
  }

  if (remainingItems.length > 0 && overflowEl) {
    showGridOverflow(true);
    const oDim = computeGridDimensionsForCount(remainingItems.length);
    const oCols = oDim.cols;
    const oRows = oDim.rows;
    const oTotalSlots = oDim.totalSlots;
    prepareGridForClassic(overflowEl, oCols, oRows);
    state.gridLayoutMeta.overflowCols = oCols;
    state.gridLayoutMeta.overflowRows = oRows;
    state.gridLayoutMeta.overflowTotalSlots = oTotalSlots;

    const slotBase = slots.length;
    const initialO = Math.min(INITIAL_TILE_COUNT, remainingItems.length);
    for (let i = 0; i < initialO; i++) {
      const t = makeNFTTile(remainingItems[i]);
      t.dataset.orderIndex = String(slotBase + i);
      clearTileGridPlacement(t);
      setTileDraggableForLayout(t);
      overflowEl.appendChild(t);
    }
    scheduleProgressiveTiles(overflowEl, remainingItems, oTotalSlots, buildId, slotBase);
  }

  syncOrderedItemsFromGrid();
  requestAnimationFrame(syncWatermarkDOMToOneTile);
  scheduleAutomaticMissingImageRetry(buildId);
  } finally {
    applySettingsToLiveGrids();
    syncStageCaptionOverlay();
  }
}

function rebuildTemplateGridFromItems(items, layoutId) {
  const layout = getLayoutDefinition(layoutId);
  if (layout.type !== "template" || !getSquareSlotsForLayout(layout).length) return;
  BUILD_ID = Date.now();
  renderFullLayoutFromItems(items, layoutId, BUILD_ID);
}

function rebuildClassicGridFromItems(items, cols, rows, totalSlots) {
  BUILD_ID = Date.now();
  renderFullLayoutFromItems(items, "classic", BUILD_ID, { cols, rows, totalSlots });
}

/** Index of first non-empty collection-logo tile in grid order (for shuffle pinning). */
function findFirstCollectionLogoIndex(items) {
  const arr = items || [];
  return arr.findIndex((it) => !isGridSlotEmpty(it) && it.isLogo);
}

function shuffleCurrentGridOrder() {
  const items = state.currentGridItems;
  if (!items?.length) return;
  const meta = state.gridLayoutMeta;
  let nextItems;
  if (meta?.mode === "classic" && meta.totalSlots != null) {
    const dense = items.filter((it) => !isGridSlotEmpty(it));
    const li = findFirstCollectionLogoIndex(dense);
    const headLogo = li >= 0 ? dense[li] : null;
    const pool =
      li >= 0 ? dense.slice(0, li).concat(dense.slice(li + 1)) : dense.slice();
    if (!headLogo && pool.length < 2) return;
    if (headLogo && pool.length < 1) return;
    const arr = pool.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    const denseNext = headLogo ? [headLogo, ...arr] : arr;
    nextItems = buildClassicPaddedItems(denseNext, meta.totalSlots);
  } else {
    const arr0 = items.slice();
    const li = findFirstCollectionLogoIndex(arr0);
    const headLogo = li >= 0 ? arr0[li] : null;
    const pool =
      li >= 0 ? arr0.slice(0, li).concat(arr0.slice(li + 1)) : arr0.slice();
    if (!headLogo && pool.length < 2) return;
    if (headLogo && pool.length < 1) return;
    const arr = pool.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    nextItems = headLogo ? [headLogo, ...arr] : arr;
  }
  state.currentGridItems = nextItems;
  syncOrderedItemsFromGrid();
  BUILD_ID = Date.now();
  if (meta?.mode === "template" && meta.layoutId) {
    renderFullLayoutFromItems(nextItems, meta.layoutId, BUILD_ID);
  } else if (meta?.mode === "classic" && meta.columns != null && meta.totalSlots != null) {
    renderFullLayoutFromItems(nextItems, "classic", BUILD_ID, {
      cols: meta.columns,
      rows: meta.rows,
      totalSlots: meta.totalSlots,
    });
  }
  if (state.imageLoadState.total > 0) updateImageProgress();
  setStatus("🔀 Order shuffled");
}

// ---------- Build grid ----------
function buildGrid() {
  if (isCustomGridMode()) {
    buildCustomGrid();
    return;
  }

  BUILD_ID = Date.now();
  const buildId = BUILD_ID;
  const exportBtn = $("gridExportBtn");

  state.imageLoadState = {
    total: 0,
    loaded: 0,
    failed: 0,
    retrying: 0,
  };
  errorLog.imageErrorCount = 0;

  if (!hasItemsForBuild()) {
    setStatus("🎯 Pick collections or custom images to build your grid!");
    if (exportBtn) exportBtn.disabled = true;
    syncGridFooterButtons(true, true);
    return;
  }

  syncSelectedKeysFromSelection();
  if (state.selectedKeys.size > 0) {
    state.selectedCustomImageIds.clear();
    renderCustomImagesPanel();
    updateBuildButtonAvailability();
    updateGuideGlow();
  }

  const chosen = getSelectedCollections();

  const gridInputNfts = chosen.flatMap((c) => c.nfts || []);
  const customsDbg = getSelectedCustomsForBuild();
  if (DEV) console.log("GRID INPUT NFT COUNT", gridInputNfts.length, "custom", customsDbg.length);

  for (const c of chosen) {
    if (!state.selectedSortByCollection[c.key]) {
      const traitsByType = buildTraitsByCollection(c);
      const traitTypes = Object.keys(traitsByType);
      const bgTrait = getDefaultBackgroundTrait(traitTypes);
      if (bgTrait) state.selectedSortByCollection[c.key] = bgTrait;
    }
  }

  let items = getMergedSortedGridItems();

  if (items.length > FLEX_GRID_MAX_NFTS) {
    items = items.slice(0, FLEX_GRID_MAX_NFTS);
  }

  const requestedLayout = state.selectedLayout || "classic";
  const layoutId = resolveBuildLayoutId(items.length, requestedLayout);
  const layoutDef = getLayoutDefinition(layoutId);
  state.whaleMode = items.length > 300;
  if (state.whaleMode) {
    setStatus("🐋 Large collection detected — Performance Mode enabled");
  }
  if (
    layoutId !== requestedLayout &&
    LAYOUTS[requestedLayout]?.type === "template" &&
    !LAYOUTS[requestedLayout]?.comingSoon
  ) {
    setStatus(
      `📐 Using Classic Grid — add more NFTs to use "${LAYOUTS[requestedLayout].name}" (${items.length} in selection).`
    );
  }

  const grid = getGridPrimary();
  if (!grid) return;
  const oldBar = document.getElementById("traitBar");
  if (oldBar) oldBar.remove();
  renderTraitFiltersForSelected();

  const stageMeta = $("stageMeta");
  if (stageMeta) stageMeta.textContent = "";

  const shuffleBtn = $("gridShuffleBtn");
  if (shuffleBtn) shuffleBtn.style.display = "";

  if (!confirmLargeImageLoadIfNeeded(items.length)) {
    setStatus("⏸️ Cancelled — try fewer collections or export as MP4 for large sets.");
    if (exportBtn) exportBtn.disabled = true;
    syncGridFooterButtons(!hasItemsForBuild(), true);
    return;
  }

  if (String(state.chain || "").trim().toLowerCase() === "solana") {
    resetSolanaLazyStateForBuild();
  }

  renderFullLayoutFromItems(items, layoutId, buildId);
  syncLayoutPickerActiveStates();

  const wm = $("wmGrid");
  if (wm) wm.style.display = "block";

  requestAnimationFrame(syncWatermarkDOMToOneTile);

  if (exportBtn) exportBtn.disabled = false;
  syncGridFooterButtons(false, false);

  if (state.imageLoadState.total > 0) updateImageProgress();
  else setStatus("🔥 Your grid is ready! (drag tiles to reorder on desktop)");

  enableDragDrop();
  updateGuideGlow();
  setBuildGridNeedsRebuild(false);
  goToStep(3);
}

/** Compute canonical key for item/tile matching. Must match makeNFTTile's dataset.key logic. */
function getGridItemKey(it) {
  if (!it) return "";
  if (it.isCustom && it.id) return String(it.id);
  if (it._instanceId) return String(it._instanceId);
  const contract = String(it?.contract || it?.contractAddress || "").trim().toLowerCase();
  const tokenId = String(it?.tokenId ?? "").trim();
  return contract && tokenId ? `${contract}:${tokenId}` : "";
}

/** Reorder grid tiles to match sorted items. Classic: preserve DOM. Template: rebuild slots. */
function reorderGrid() {
  if (!hasItemsForBuild()) return;

  let items = getMergedSortedGridItems();
  if (items.length > FLEX_GRID_MAX_NFTS) {
    items = items.slice(0, FLEX_GRID_MAX_NFTS);
  }

  const meta = state.gridLayoutMeta;
  if (meta?.mode === "template" && meta.layoutId) {
    rebuildTemplateGridFromItems(items, meta.layoutId);
    if (state.imageLoadState.total > 0) updateImageProgress();
    return;
  }

  const choice = getGridChoice();
  let usedItems;
  if (choice.mode === "fixed") {
    usedItems = items.slice(0, choice.cap);
  } else {
    usedItems = items;
  }

  if (meta.columns == null || meta.totalSlots == null) {
    state.currentGridItems = buildClassicPaddedItems(usedItems, usedItems.length);
    syncOrderedItemsFromGrid();
    return;
  }
  const padded = buildClassicPaddedItems(usedItems, meta.totalSlots);
  state.currentGridItems = padded;
  syncOrderedItemsFromGrid();

  BUILD_ID = Date.now();
  rebuildClassicGridFromItems(padded, meta.columns, meta.rows, meta.totalSlots);
  if (state.imageLoadState.total > 0) updateImageProgress();
  requestAnimationFrame(syncWatermarkDOMToOneTile);
}

/** Remove failed tiles and reshuffle loaded NFTs into a fresh grid. */
function removeUnloadedAndReshuffle() {
  const missing = queryAllGridTiles().filter((t) => t.classList.contains("isMissing"));
  if (missing.length === 0) {
    setStatus("✅ No unloaded tiles to remove!");
    return;
  }

  const tiles = queryAllGridTiles();
  const loadedTiles = tiles.filter((t) => t.classList.contains("isLoaded"));
  if (loadedTiles.length === 0) {
    setStatus(`😕 No loaded images to keep — ${RETRY_MISSING_BUTTON_HINT}`);
    return;
  }

  const collKeyNorm = (s) => String(s || "").trim().toLowerCase();
  const keyToItem = new Map();
  for (const it of state.currentGridItems || []) {
    if (isGridSlotEmpty(it)) continue;
    const k = getGridItemKey(it);
    const collKey = collKeyNorm(it?.sourceKey);
    keyToItem.set(`${collKey}::${k}`, it);
    keyToItem.set(k, it);
  }

  const newItems = [];
  for (const t of loadedTiles) {
    const k = (t.dataset.key || "").trim();
    const collKey = collKeyNorm(t.dataset.collectionKey);
    let it = keyToItem.get(`${collKey}::${k}`);
    if (!it) it = keyToItem.get(k);
    if (it) newItems.push(it);
  }

  if (newItems.length === 0) {
    setStatus("😕 Couldn't map loaded tiles to items");
    return;
  }

  const meta = state.gridLayoutMeta;
  BUILD_ID = Date.now();
  if (meta?.mode === "template" && meta.layoutId) {
    renderFullLayoutFromItems(newItems, meta.layoutId, BUILD_ID);
  } else if (meta?.mode === "classic" && meta.columns != null && meta.totalSlots != null) {
    renderFullLayoutFromItems(newItems, "classic", BUILD_ID, {
      cols: meta.columns,
      rows: meta.rows,
      totalSlots: meta.totalSlots,
    });
  } else {
    renderFullLayoutFromItems(newItems, "classic", BUILD_ID);
  }

  enableDragDrop();

  const stageMeta = $("stageMeta");
  if (stageMeta) stageMeta.textContent = "";

  requestAnimationFrame(syncWatermarkDOMToOneTile);
  updateImageProgress();
  syncGridFooterButtons(false, false);
  setStatus(`✨ Removed ${missing.length} unloaded • ${newItems.length} item(s) reshuffled`);
  updateGuideGlow();
}

// ---------- Image loading + fallbacks ----------
const MISSING_GRACE_MS = 8000;  // shorter grace before marking missing

/** Prefer `dataset.rawUrl`; fall back to `currentGridItems` so Retry missing still works if DOM attrs were cleared. */
function getRawArtUrlForGridTile(tile) {
  const fromDom = (tile?.dataset?.rawUrl || "").trim();
  if (fromDom) return fromDom;
  const key = (tile?.dataset?.key || "").trim();
  if (!key) return "";
  const collKeyNorm = (s) => String(s || "").trim().toLowerCase();
  const wantColl = collKeyNorm(tile?.dataset?.collectionKey);
  const items = state.currentGridItems || [];
  const tryMatch = (requireCollMatch) => {
    for (const it of items) {
      if (isGridSlotEmpty(it)) continue;
      if (getGridItemKey(it) !== key) continue;
      if (requireCollMatch && wantColl && collKeyNorm(it?.sourceKey) !== wantColl) continue;
      let raw = "";
      try {
        if (typeof it?._rawImageUrl === "string" && it._rawImageUrl.trim()) raw = it._rawImageUrl.trim();
        if (!raw && typeof it?.image === "string" && it.image.trim()) raw = it.image.trim();
        if (!raw) raw = primaryRawArtUrlForNft(it).trim();
      } catch (_) {
        raw = "";
      }
      if (raw) return raw;
    }
    return "";
  };
  let r = tryMatch(true);
  if (!r && wantColl) r = tryMatch(false);
  if (r && !isFlexGridNonArtImageUrl(r)) return r;
  for (const it of items) {
    if (isGridSlotEmpty(it)) continue;
    if (getGridItemKey(it) !== key) continue;
    if (wantColl && collKeyNorm(it?.sourceKey) !== wantColl) continue;
    const cands = it._imageCandidates || it.imageCandidates;
    if (Array.isArray(cands) && cands.length) {
      const clean = cands.map((u) => String(u || "").trim()).filter((u) => u && !isFlexGridNonArtImageUrl(u));
      if (clean.length) return `__CANDS__:${JSON.stringify(clean.slice(0, 10))}`;
    }
  }
  return "";
}

function rawLoadTargetForGridItem(it) {
  if (!it || isGridSlotEmpty(it)) return "";
  const pick = (u) => {
    const s = String(u || "").trim();
    return s && !isFlexGridNonArtImageUrl(s) ? s : "";
  };
  try {
    if (Array.isArray(it?._imageCandidates) && it._imageCandidates.length) {
      const clean = it._imageCandidates.map((u) => pick(u)).filter(Boolean);
      if (clean.length) return `__CANDS__:${JSON.stringify(clean.slice(0, 10))}`;
    }
    if (Array.isArray(it?.imageCandidates) && it.imageCandidates.length) {
      const clean = it.imageCandidates.map((u) => pick(u)).filter(Boolean);
      if (clean.length) return `__CANDS__:${JSON.stringify(clean.slice(0, 10))}`;
    }
    let raw = pick(it?._rawImageUrl);
    if (!raw) raw = pick(it?.image);
    if (!raw) raw = pick(primaryRawArtUrlForNft(it));
    return raw;
  } catch (_) {
    return "";
  }
}

function makeFillerInner() {
  const d = document.createElement("div");
  d.className = "fillerText";
  d.textContent = ""; // ✅ no LO text
  d.setAttribute("aria-hidden", "true");
  return d;
}

function resolveCollectionLogoUrlForKey(collectionKey) {
  const ck = String(collectionKey || "").trim().toLowerCase();
  if (!ck) return null;
  const col = (state.collections || []).find((c) => c.key === ck);
  if (col?.logo) {
    const proxied = toProxyUrl(col.logo);
    return proxied || col.logo;
  }
  const hit = KNOWN_COLLECTIONS.find((k) => k.contract.toLowerCase() === ck);
  if (hit) {
    const local = logoForKnownCollection(hit.id);
    if (local) return local.startsWith("/") ? local : `/${local.replace(/^\//, "")}`;
  }
  return null;
}

function decorateMissingTile(tile) {
  if (!tile?.classList?.contains("isMissing")) return;
  let fallback = tile.querySelector(".tile-missing-fallback");
  if (!fallback) {
    fallback = document.createElement("div");
    fallback.className = "tile-missing-fallback";
    tile.insertBefore(fallback, tile.firstChild);
  }
  if (!fallback.querySelector(".tile-missing-logo")) {
    const logoUrl = resolveCollectionLogoUrlForKey(tile.dataset.collectionKey);
    if (logoUrl) {
      const logo = document.createElement("img");
      logo.className = "tile-missing-logo";
      logo.alt = "";
      logo.decoding = "async";
      logo.src = logoUrl;
      fallback.appendChild(logo);
    }
  }
  if (!tile.querySelector(".tile-missing-actions")) {
    const actions = document.createElement("div");
    actions.className = "tile-missing-actions";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "tile-missing-btn";
    retry.textContent = "↻";
    retry.title = "Retry loading this NFT";
    retry.setAttribute("aria-label", "Retry loading this NFT");
    retry.addEventListener("click", (ev) => {
      ev.stopPropagation();
      void retrySingleGridTile(tile);
    });
    const rem = document.createElement("button");
    rem.type = "button";
    rem.className = "tile-missing-btn tile-missing-btn--remove";
    rem.textContent = "×";
    rem.title = "Remove from grid";
    rem.setAttribute("aria-label", "Remove from grid");
    rem.addEventListener("click", (ev) => {
      ev.stopPropagation();
      removeSingleMissingGridTile(tile);
    });
    actions.appendChild(retry);
    actions.appendChild(rem);
    tile.appendChild(actions);
  }
}

function markMissing(tile, img, rawUrl) {
  try {
    if (img && img.parentNode) img.remove();
  } catch (e) {}

  tile.dataset.kind = "missing";
  tile.classList.remove("isLoaded");
  tile.classList.add("isMissing");
  tile.dataset.rawUrl = rawUrl || tile.dataset.rawUrl || "";
  try {
    tile.title = RETRY_MISSING_BUTTON_HINT;
  } catch (_) {}
  decorateMissingTile(tile);

  if (DEV) {
    console.warn("❌ Tile missing", {
      contract: tile.dataset.contract,
      tokenId: tile.dataset.tokenId,
      src: tile.dataset.src || "",
      rawUrl,
      ipfsPath: tile.dataset.ipfsPath,
    });
  }
}

function rebuildGridFromCurrentItems(items) {
  const solid = (items || []).filter((it) => !isGridSlotEmpty(it));
  const meta = state.gridLayoutMeta;
  BUILD_ID = Date.now();
  if (meta?.mode === "template" && meta.layoutId) {
    renderFullLayoutFromItems(solid, meta.layoutId, BUILD_ID);
  } else if (meta?.mode === "classic" && meta.columns != null && meta.totalSlots != null) {
    renderFullLayoutFromItems(solid, "classic", BUILD_ID, {
      cols: meta.columns,
      rows: meta.rows,
      totalSlots: meta.totalSlots,
    });
  } else {
    renderFullLayoutFromItems(solid, "classic", BUILD_ID);
  }
  enableDragDrop();
  requestAnimationFrame(syncWatermarkDOMToOneTile);
  syncProductGridExportState();
  syncFlexCounts();
  updateImageProgress();
}

function removeSingleMissingGridTile(tile) {
  const k = String(tile?.dataset?.key || "").trim();
  if (!k) return;
  const ck = String(tile?.dataset?.collectionKey || "").trim().toLowerCase();
  const collNorm = (s) => String(s || "").trim().toLowerCase();
  const next = (state.currentGridItems || []).filter((it) => {
    if (isGridSlotEmpty(it)) return false;
    if (getGridItemKey(it) !== k) return true;
    if (ck && collNorm(it.sourceKey) !== ck) return true;
    return false;
  });
  if (!next.length) {
    setStatus("Can't remove the last NFT — retry loading or go back to Pick.");
    return;
  }
  if (tile.classList.contains("isMissing")) {
    state.imageLoadState.failed = Math.max(0, (state.imageLoadState.failed || 0) - 1);
    state.imageLoadState.total = Math.max(0, (state.imageLoadState.total || 0) - 1);
  }
  rebuildGridFromCurrentItems(next);
  setStatus("Removed unavailable NFT from your grid.");
}

async function retrySingleGridTile(tile) {
  if (!tile || !tile.classList.contains("isMissing")) return;
  const rawUrl = getRawArtUrlForGridTile(tile);
  if (!rawUrl) {
    setStatus("No artwork URL to retry for this tile.");
    return;
  }
  tile.classList.add("isRetrying");
  tile.classList.remove("isMissing");
  try {
    tile.dataset.rawUrl = rawUrl;
    tile.dataset.retryCount = "0";
    tile.dataset.loadStartedAt = String(Date.now());
    clearImageLoaderFailure(cacheKeyFromRawArt(rawUrl, gridTileImageIdentity(tile)));
    let img = tile.querySelector("img:not(.tile-missing-logo)");
    if (!img) {
      img = document.createElement("img");
      img.alt = "";
      img.referrerPolicy = "no-referrer";
      img.crossOrigin = "anonymous";
      const actions = tile.querySelector(".tile-missing-actions");
      if (actions) tile.insertBefore(img, actions);
      else tile.appendChild(img);
    }
    img.src = GRID_LOADING_PLACEHOLDER_SRC;
    if (tile.classList.contains("isMissing")) {
      state.imageLoadState.failed = Math.max(0, (state.imageLoadState.failed || 0) - 1);
    }
    const ok = await loadTileImage(tile, img, rawUrl);
    if (!ok) decorateMissingTile(tile);
  } finally {
    tile.classList.remove("isRetrying");
    updateProductFlexMissingActions();
  }
}

const gridAutoRetryTimers = new Set();

function clearGridAutoRetryTimers() {
  for (const id of gridAutoRetryTimers) {
    try {
      clearTimeout(id);
    } catch (_) {}
  }
  gridAutoRetryTimers.clear();
}

function scheduleAutomaticMissingImageRetry(buildId) {
  clearGridAutoRetryTimers();
  const delaysMs = [5500, 12_000, 24_000, 42_000];
  for (const delay of delaysMs) {
    const tid = setTimeout(() => {
      gridAutoRetryTimers.delete(tid);
      if (buildId !== BUILD_ID) return;
      void retryMissingTiles({ auto: true });
      reloadTilesShowingPlaceholderArt();
    }, delay);
    gridAutoRetryTimers.add(tid);
  }
}

/** Tiles that “loaded” the grey + placeholder SVG — treat as failed and re-resolve art. */
function reloadTilesShowingPlaceholderArt() {
  for (const tile of queryAllGridTiles()) {
    if (tile?.dataset?.kind !== "nft") continue;
    if (tile.classList.contains("isMissing") || tile.classList.contains("isRetrying")) continue;
    const img = tile.querySelector("img:not(.tile-missing-logo)");
    if (!img) continue;
    const shown = String(img.currentSrc || img.src || "").trim();
    if (!isFlexGridNonArtImageUrl(shown)) continue;
    void retrySingleGridTile(tile);
  }
}

async function retryMissingTiles(opts = {}) {
  const primary = getGridPrimary();
  const retryBtn = $("retryBtn");
  if (!primary) return;
  const missing = queryAllGridTiles().filter((t) => t.classList.contains("isMissing"));
  if (missing.length === 0) {
    if (!opts.auto) setStatus("✅ All good — no missing tiles to retry!");
    return;
  }

  /* Show retry-in-progress UI */
  state.imageLoadState.retrying = missing.length;
  state.imageLoadState.failed = Math.max(0, state.imageLoadState.failed - missing.length);
  if (retryBtn) {
    retryBtn.disabled = true;
    retryBtn.dataset.originalText = retryBtn.textContent;
    retryBtn.textContent = "⏳ Retrying…";
    retryBtn.classList.add("retryLoading");
  }
  missing.forEach((t) => t.classList.add("isRetrying"));
  updateImageProgress();

  const tasks = missing.map((tile) => {
    const rawUrl = getRawArtUrlForGridTile(tile);
    if (!rawUrl) return Promise.resolve();
    try {
      tile.dataset.rawUrl = rawUrl;
    } catch (_) {}
    tile.classList.remove("isMissing");
    try {
      tile.removeAttribute("title");
    } catch (_) {}
    tile.dataset.retryCount = "0";
    tile.dataset.loadStartedAt = String(Date.now());
    clearImageLoaderFailure(cacheKeyFromRawArt(rawUrl, gridTileImageIdentity(tile)));
    let img = tile.querySelector("img");
    if (!img) {
      img = document.createElement("img");
      img.alt = "";
      img.referrerPolicy = "no-referrer";
      img.crossOrigin = "anonymous";
      tile.appendChild(img);
    }
    img.src = GRID_LOADING_PLACEHOLDER_SRC;
    return loadTileImage(tile, img, rawUrl).catch(() => {});
  });
  await Promise.all(tasks);

  missing.forEach((t) => t.classList.remove("isRetrying"));
  state.imageLoadState.retrying = 0;
  if (retryBtn) {
    retryBtn.disabled = false;
    retryBtn.textContent = retryBtn.dataset.originalText || "🔄 Retry missing";
    retryBtn.classList.remove("retryLoading");
  }
  const exportRoot = $("gridStack") || primary;
  const stillMissing = exportRoot ? exportRoot.querySelectorAll(".tile.isMissing").length : 0;
  if (!opts.auto) {
    setStatus(
      stillMissing > 0
        ? `😕 ${stillMissing} still failed — ${RETRY_MISSING_BUTTON_HINT}`
        : "✅ Retry complete!"
    );
  }
  updateImageProgress();
}

async function loadTileImage(tile, img, rawUrl) {
  const buildId = BUILD_ID;
  const raw = typeof rawUrl === "string" ? rawUrl.trim() : "";
  if (!raw) {
    if (buildId !== BUILD_ID) return false;
    markMissing(tile, img, rawUrl);
    state.imageLoadState.failed++;
    updateImageProgress();
    return false;
  }

  clearImageLoaderFailure(cacheKeyFromRawArt(raw, gridTileImageIdentity(tile)));

  if (raw.startsWith("blob:")) {
    tile.dataset.ipfsPath = "";
  } else {
    tile.dataset.ipfsPath = getIpfsPath(raw) || "";
  }

  const res = await resolveRawUrlOntoImage(img, raw, { gridDirect: true, imageIdentity: gridTileImageIdentity(tile) });
  if (buildId !== BUILD_ID) return false;
  if (res.ok) {
    const decodeMs = state?.whaleMode ? 11000 : 16000;
    const dimOk = await waitForGridImageDimensions(img, decodeMs);
    if (buildId !== BUILD_ID) return false;
    if (!dimOk) {
      markMissing(tile, img, rawUrl);
      state.imageLoadState.failed++;
      updateImageProgress();
      return false;
    }
    const win = (res.winningUrl || (img.currentSrc || img.src || "")).trim();
    if (isFlexGridNonArtImageUrl(win)) {
      markMissing(tile, img, rawUrl);
      state.imageLoadState.failed++;
      updateImageProgress();
      return false;
    }
    const sk = selectionKeyFromImageIdentity(gridTileImageIdentity(tile));
    if (sk && win) resolvedImageBySelectionKey.set(sk, win);
    tile.dataset.src = win;
    tile.classList.remove("isMissing");
    try {
      tile.removeAttribute("title");
    } catch (_) {}
    tile.classList.add("isLoaded");
    tile.querySelector(".tile-missing-fallback")?.remove();
    tile.querySelector(".tile-missing-actions")?.remove();
    state.imageLoadState.loaded++;
    updateImageProgress();
    return true;
  }

  if (buildId !== BUILD_ID) return false;
  markMissing(tile, img, rawUrl);
  state.imageLoadState.failed++;
  updateImageProgress();
  if (!raw.startsWith("blob:")) {
    errorLog.imageErrorCount = (errorLog.imageErrorCount || 0) + 1;
    if (errorLog.imageErrorCount <= (errorLog.imageErrorThrottleMax ?? 3)) {
      addError(new Error("Image failed after fallback: " + raw), "Image Loading");
    }
  }
  return false;
}

function preloadCollection(_nfts) {
  /* Disabled: burst prefetch to /img was freezing the collections UI (main thread + connection cap). */
}

function makeNFTTile(it) {
  const tile = document.createElement("div");
  tile.className = "tile";
  tile.classList.remove("isLoaded", "isMissing");
  tile.draggable = false;

  // Used for Solana-only image throttling (keeps mobile smooth).
  const localSeq = solanaTileSeq++;

  const contract = (it?.contract || it?.contractAddress || it?.sourceKey || "").toString().trim().toLowerCase();
  const tokenId = (it?.tokenId ?? "").toString().trim();
  tile.dataset.contract = contract;
  tile.dataset.tokenId = tokenId;
  tile.dataset.collectionKey = (it?.sourceKey || "").toString().trim().toLowerCase();
  tile.dataset.key = getGridItemKey(it);

  let raw = "";
  try {
    raw = rawLoadTargetForGridItem(it);
  } catch (_) {
    raw = "";
  }
  tile.dataset.kind = raw ? "nft" : "empty";

  const img = document.createElement("img");
  const lazy = shouldLazyLoadTileImage();
  img.loading = lazy ? "lazy" : "eager";
  img.alt = ""; // ✅ prevents filename/name text showing
  img.referrerPolicy = "no-referrer";
  img.crossOrigin = "anonymous";
  if (it?.isCustom && typeof raw === "string" && raw.startsWith("blob:")) {
    try {
      img.removeAttribute("crossorigin");
    } catch (_) {}
  }
  img.src = GRID_LOADING_PLACEHOLDER_SRC;

  if (raw) {
    tile.appendChild(img);
    tile.dataset.rawUrl = raw;
    tile.dataset.retryCount = "0";
    tile.dataset.loadStartedAt = String(Date.now());
    if (lazy) {
      // Defer to viewport (plus generous rootMargin) to avoid a huge burst of fetch/decode on mobile.
      img.dataset.didStartLoad = "0";
      try {
        ensureSolanaLazyObserver().observe(tile);
      } catch (_) {
        // If observer fails, fall back to immediate load.
        img.dataset.didStartLoad = "1";
        loadTileImage(tile, img, raw).catch(() => {});
      }
    } else {
      img.dataset.didStartLoad = "1";
      loadTileImage(tile, img, raw).catch(() => {});
    }
  } else {
    tile.dataset.src = "";
    tile.dataset.kind = "empty";
    tile.appendChild(makeFillerInner());
  }

  return tile;
}

function makeFillerTile() {
  const tile = document.createElement("div");
  tile.className = "tile";
  tile.draggable = false;
  tile.dataset.src = "";
  tile.dataset.kind = "empty";
  tile.appendChild(makeFillerInner());
  return tile;
}

// ---------- Pointer drag: swap two tiles + sync ordered array (desktop + touch) ----------
const _ptrDrag = {
  active: false,
  pointerId: null,
  sourceEl: null,
  sourceIndex: -1,
  ghost: null,
  offsetX: 0,
  offsetY: 0,
};

function clearTileDropHighlights() {
  document.querySelectorAll(".tile.tile--dropTarget").forEach((el) => el.classList.remove("tile--dropTarget"));
}

function pickTileUnderPoint(clientX, clientY, ignoreEl) {
  let prev = "";
  if (ignoreEl) {
    prev = ignoreEl.style.pointerEvents || "";
    ignoreEl.style.pointerEvents = "none";
  }
  const el = document.elementFromPoint(clientX, clientY);
  if (ignoreEl) ignoreEl.style.pointerEvents = prev;
  const tile = el && el.closest ? el.closest(".tile") : null;
  const stack = $("gridStack");
  if (!tile || !stack || !stack.contains(tile)) return null;
  return tile;
}

function endPointerReorder() {
  document.removeEventListener("pointermove", onPointerReorderMove, true);
  document.removeEventListener("pointerup", onPointerReorderUp, true);
  document.removeEventListener("pointercancel", onPointerReorderUp, true);
  document.body.classList.remove("gridPointerDragActive");
  clearTileDropHighlights();
  if (_ptrDrag.sourceEl) {
    _ptrDrag.sourceEl.classList.remove("tile--dragSource");
    _ptrDrag.sourceEl = null;
  }
  if (_ptrDrag.ghost) {
    try {
      _ptrDrag.ghost.remove();
    } catch (_) {}
    _ptrDrag.ghost = null;
  }
  _ptrDrag.active = false;
  _ptrDrag.pointerId = null;
  _ptrDrag.sourceIndex = -1;
}

function reapplyLayoutAfterOrderChange() {
  const arr = state.currentGridItems;
  if (!arr?.length) return;
  BUILD_ID = Date.now();
  const meta = state.gridLayoutMeta;
  if (meta?.mode === "template" && meta.layoutId) {
    renderFullLayoutFromItems(arr.slice(), meta.layoutId, BUILD_ID);
  } else if (meta?.mode === "classic" && meta.columns != null && meta.totalSlots != null) {
    renderFullLayoutFromItems(arr.slice(), "classic", BUILD_ID, {
      cols: meta.columns,
      rows: meta.rows,
      totalSlots: meta.totalSlots,
    });
  } else {
    renderFullLayoutFromItems(arr.slice(), "classic", BUILD_ID);
  }
  enableDragDrop();
  if (state.imageLoadState.total > 0) updateImageProgress();
  requestAnimationFrame(syncWatermarkDOMToOneTile);
}

function onPointerReorderMove(e) {
  if (!_ptrDrag.active || e.pointerId !== _ptrDrag.pointerId) return;
  e.preventDefault();
  const g = _ptrDrag.ghost;
  if (g) {
    g.style.left = `${e.clientX - _ptrDrag.offsetX}px`;
    g.style.top = `${e.clientY - _ptrDrag.offsetY}px`;
  }
  clearTileDropHighlights();
  const under = pickTileUnderPoint(e.clientX, e.clientY, g);
  const meta = state.gridLayoutMeta;
  const classic = meta?.mode === "classic";
  const validTarget =
    under &&
    under !== _ptrDrag.sourceEl &&
    under.dataset.orderIndex != null &&
    under.dataset.orderIndex !== "" &&
    (classic || under.dataset.kind !== "empty");
  if (validTarget) {
    under.classList.add("tile--dropTarget");
  }
}

function onPointerReorderUp(e) {
  if (!_ptrDrag.active || e.pointerId !== _ptrDrag.pointerId) return;
  e.preventDefault();
  const ghost = _ptrDrag.ghost;
  const si = _ptrDrag.sourceIndex;
  const under = pickTileUnderPoint(e.clientX, e.clientY, ghost);
  const ti =
    under?.dataset?.orderIndex != null && under.dataset.orderIndex !== ""
      ? parseInt(under.dataset.orderIndex, 10)
      : -1;
  endPointerReorder();

  const arr = state.currentGridItems;
  const meta = state.gridLayoutMeta;
  const classic = meta?.mode === "classic";
  if (
    classic &&
    under &&
    under.dataset.kind === "empty" &&
    Array.isArray(arr) &&
    ti >= 0 &&
    si >= 0 &&
    si < arr.length &&
    ti < arr.length &&
    isGridSlotEmpty(arr[ti]) &&
    !isGridSlotEmpty(arr[si])
  ) {
    arr[ti] = arr[si];
    arr[si] = GRID_EMPTY_SENTINEL;
    syncOrderedItemsFromGrid();
    reapplyLayoutAfterOrderChange();
    setStatus("↔️ Moved — left an empty spot (drag another tile to fill it)");
    return;
  }
  if (
    under &&
    ti >= 0 &&
    si >= 0 &&
    si !== ti &&
    Array.isArray(arr) &&
    si < arr.length &&
    ti < arr.length
  ) {
    const tmp = arr[si];
    arr[si] = arr[ti];
    arr[ti] = tmp;
    syncOrderedItemsFromGrid();
    reapplyLayoutAfterOrderChange();
    setStatus("↔️ Swapped tile order");
  }
}

function onGridStackPointerDown(e) {
  if (state.customImageRemoveMode) return;
  if (_ptrDrag.active) return;
  if (e.button !== 0) return;
  const tile = e.target.closest(".tile");
  const stack = $("gridStack");
  if (!tile || !stack || !stack.contains(tile)) return;
  if (tile.dataset.kind === "empty") return;
  if (tile.dataset.orderIndex == null || tile.dataset.orderIndex === "") return;

  e.preventDefault();
  const idx = parseInt(tile.dataset.orderIndex, 10);
  if (!Number.isFinite(idx) || idx < 0 || idx >= (state.currentGridItems?.length ?? 0)) return;

  const rect = tile.getBoundingClientRect();
  const ghost = tile.cloneNode(true);
  ghost.classList.add("tile--dragGhost");
  ghost.setAttribute("aria-hidden", "true");
  ghost.style.boxSizing = "border-box";
  ghost.style.width = `${rect.width}px`;
  ghost.style.height = `${rect.height}px`;
  ghost.style.position = "fixed";
  ghost.style.left = `${rect.left}px`;
  ghost.style.top = `${rect.top}px`;
  ghost.style.margin = "0";
  ghost.style.zIndex = "2147483000";
  ghost.style.pointerEvents = "none";
  document.body.appendChild(ghost);

  _ptrDrag.active = true;
  _ptrDrag.pointerId = e.pointerId;
  _ptrDrag.sourceEl = tile;
  _ptrDrag.sourceIndex = idx;
  _ptrDrag.ghost = ghost;
  _ptrDrag.offsetX = e.clientX - rect.left;
  _ptrDrag.offsetY = e.clientY - rect.top;

  tile.classList.add("tile--dragSource");
  document.body.classList.add("gridPointerDragActive");

  document.addEventListener("pointermove", onPointerReorderMove, { capture: true, passive: false });
  document.addEventListener("pointerup", onPointerReorderUp, { capture: true, passive: false });
  document.addEventListener("pointercancel", onPointerReorderUp, { capture: true, passive: false });
}

function installGridPointerReorder() {
  const stack = $("gridStack");
  if (!stack || stack._pointerReorderInstalled) return;
  stack._pointerReorderInstalled = true;
  stack.addEventListener("pointerdown", onGridStackPointerDown, true);
}

function enableDragDrop() {
  installGridPointerReorder();
  syncCustomImageRemoveButtons();
}

// ---------- Entry wrapper bridge (/flexgrid/app.html → /flexgrid/site/) ----------
function loadWallet({ wallet, chain, contract: polygonContractOpt } = {}) {
  const input = $("walletInput");
  const sel = $("chainSelect");
  const w = String(wallet || "").trim();
  const cRaw = String(chain || "").trim().toLowerCase();
  const c = cRaw === "ape" ? "apechain" : cRaw; // wrapper uses "ape", app uses "apechain"
  if (!input || !sel) return;
  if (!w) {
    setStatus("👋 Enter at least one valid wallet address.");
    return;
  }
  // Ensure we're on the Wallets step.
  goToStep(1);
  if (c === "eth" || c === "base" || c === "apechain" || c === "solana" || c === "polygon") {
    sel.value = c;
    try {
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    } catch (_) {
      applyChainSelectionFromDom();
    }
  } else {
    console.warn("[FlexGrid] Unsupported chain from wrapper:", cRaw);
  }
  input.value = w;
  const pci = $("polygonContractInput");
  if (c === "polygon" && pci && typeof polygonContractOpt === "string" && polygonContractOpt.trim()) {
    pci.value = polygonContractOpt.trim();
  }
  // Kick off the existing load flow (overlap guard; show spinner immediately).
  beginWalletLookupUi("Starting lookup…");
  triggerLoadWallets({ immediate: true });
}

// ---------- Large load guard (UX + crash prevention) ----------
let didConfirmLargeImageLoadThisSession = false;
function confirmLargeImageLoadIfNeeded(nftTileCount) {
  const n = Math.max(0, Math.round(Number(nftTileCount) || 0));
  if (n <= 200) return true;
  if (didConfirmLargeImageLoadThisSession) return true;
  const msg =
    `⚠️ Large grid detected (${n} tiles).\n\n` +
    `This is going to take a while to load and may have many failed image loads.\n\n` +
    `Continue?`;
  const ok = window.confirm(msg);
  if (ok) didConfirmLargeImageLoadThisSession = true;
  return ok;
}

// ---------- Wallet load ----------
let loadWalletsInFlight = false;
let loadWalletsDebounceTimer = null;

function reportProductWalletScan(message, progress) {
  if (!productDiscoveryOnly) return;
  setWalletScanProgress({
    message: message || "Scanning your wallet…",
    progress: progress === undefined ? undefined : progress,
  });
}

function setLoadBtnLoading(loading) {
  const btn = $("loadBtn");
  if (!btn) return;
  btn.classList.toggle("is-loading", loading);
  if (loading) btn.setAttribute("aria-busy", "true");
  else btn.removeAttribute("aria-busy");
}

function beginWalletLookupUi(subtitle = "Looking up wallet…") {
  if (productDiscoveryOnly) {
    reportProductWalletScan(subtitle, null);
  } else {
    showLoading("Gathering your NFTs", subtitle);
  }
  setLoadBtnLoading(true);
}

function endWalletLookupUi() {
  hideLoading();
  setLoadBtnLoading(false);
}

function walletLookupProgressSubtitle(info = {}) {
  const total = Number(info.total) || 0;
  const page = Number(info.page) || 0;
  if (page > 0 && total > 0) {
    return info.hasMore ? `${total} NFTs found so far (page ${page})…` : `${total} NFTs found`;
  }
  return "Looking up wallet…";
}

function makeWalletNftProgressHandler(gatherMsg) {
  return (info) => {
    const sub = walletLookupProgressSubtitle(info);
    showLoading(gatherMsg, sub);
    if (!productDiscoveryOnly) return;
    const page = Number(info.page) || 0;
    const total = Number(info.total) || 0;
    let progress = null;
    if (page > 0 && total > 0) {
      progress = info.hasMore
        ? Math.min(0.88, 0.22 + page * 0.05 + Math.min(0.25, Math.log10(total + 1) * 0.08))
        : 0.9;
    }
    reportProductWalletScan(sub, progress);
  };
}

/** Debounced load so rapid clicks / key repeats do not stack multiple Worker runs (saves Alchemy / Moralis CU). */
function triggerLoadWallets(opts = {}) {
  clearTimeout(loadWalletsDebounceTimer);
  const run = () => {
    loadWalletsDebounceTimer = null;
    void loadWallets();
  };
  if (opts?.immediate) {
    run();
    return;
  }
  loadWalletsDebounceTimer = setTimeout(run, 500);
}

async function loadWallets() {
  syncWalletsFromInput();
  applyChainSelectionFromDom();
  const chain = String($("chainSelect")?.value || state.chain || "eth").trim().toLowerCase();

  if (!state.wallets.length) {
    endWalletLookupUi();
    if (chain === "solana") {
      return setStatus("👋 Enter at least one valid Solana wallet (base58). Separate several with a comma, space, or new line.");
    }
    return setStatus("👋 Enter at least one valid wallet — 0x + 40 hex chars. Separate several with a comma, space, or new line.");
  }

  if (!configLoaded) {
    endWalletLookupUi();
    return setStatus(
      "⚠️ Configuration not loaded. " +
        "Ensure the Worker config is available at " + getWorkerBase() + "/api/config/flex-grid"
    );
  }

  const host = ALCHEMY_HOST[chain];
  if (chain !== "apechain" && chain !== "solana" && !host) {
    endWalletLookupUi();
    return setStatus("Chain not configured.");
  }

  const contractFilter = getLoadContractFilter(chain);
  if (chain === "polygon") {
    const pc = normalizePolygonContract(contractFilter || String($("polygonContractInput")?.value || "").trim());
    if (!pc) {
      endWalletLookupUi();
      return setStatus("Pick or paste the Polygon collection contract (search above or 0x…).");
    }
    const pci = $("polygonContractInput");
    if (pci) pci.value = pc;
  } else if (!isReadyForWalletLoad(chain)) {
    endWalletLookupUi();
    return setStatus("One collection mode: search a collection or paste its contract (0x…).");
  }

  if (loadWalletsInFlight) {
    console.warn("[FlexGrid] Prevented overlapping loadWallets (already in progress)");
    return;
  }
  loadWalletsInFlight = true;

  try {
    try {
      if (chain === "solana") {
        console.log("[FlexGrid] Chain selected:", chain, "→ Helius via Worker");
      } else {
        console.log("[FlexGrid] Chain selected:", chain, "→", getAlchemyNetworkId(chain));
      }
    } catch {
      console.log("[FlexGrid] Chain selected:", chain);
    }

    state.chain = chain;
    state.host = chain === "apechain" || chain === "solana" ? null : host;

    state.contractLogoCache = Object.create(null);
    state.contractLogoInflight.clear();

    /** After a reveal, re-fetching must not reuse pre-reveal NFT rows or image session cache. */
    const bypassNftCache = (state.collections?.length || 0) > 0;
    const scopedContractEarly = chain !== "polygon" && chain !== "solana" ? getLoadContractFilter(chain) : "";
    const refreshAlchemy = !!(scopedContractEarly || bypassNftCache);
    if (bypassNftCache) {
      resolvedImageBySelectionKey.clear();
      imageCache.clear();
      clearImageLoaderSession();
    }

    const gatherMsg = "Gathering your NFTs";
    beginWalletLookupUi(`Checking ${state.wallets.length} wallet${state.wallets.length === 1 ? "" : "s"}…`);
    await yieldToPaint();
    setStatus(`Loading NFTs… (${state.wallets.length} wallet(s))`);
    const onNftPageProgress = makeWalletNftProgressHandler(gatherMsg);

    const allNfts = [];
    console.log("[LOAD WALLET]", state.wallets.join(", "), chain);

    if (chain === "apechain") {
      let wi = 0;
      for (const w of state.wallets) {
        wi++;
        showLoading(gatherMsg, "");
        setStatus(`Gathering NFTs… wallet ${wi}/${state.wallets.length} (ApeChain — one Moralis sequence at a time).`);
        showLoading(gatherMsg, `Wallet ${wi}/${state.wallets.length}…`);
        const nfts = await loadWalletSafe({
          wallet: w,
          chain,
          contractAddresses: getLoadContractFilter(chain) || undefined,
          onProgress: onNftPageProgress,
          bypassCache: bypassNftCache,
          refreshAlchemy,
        });
        allNfts.push(...(nfts || []));
      }
    } else if (chain === "polygon") {
      const polygonContract = normalizePolygonContract(String($("polygonContractInput")?.value || "").trim());
      showLoading(gatherMsg, "");
      setStatus(`Polygon: loading collection ${polygonContract.slice(0, 10)}… (scoped to this contract only)`);
      const [metaRes, chunk] = await Promise.all([
        fetchContractMetadataFromWorker({ contract: polygonContract, chain: "polygon" }).catch(() => ({
          rawLogoUrl: null,
          contractName: null,
        })),
        loadPolygonWalletsContractSequential({
          wallets: state.wallets.slice(),
          contract: polygonContract,
          onProgress: ({ batchIndex, total, walletCount }) => {
            showLoading(gatherMsg, `${total} NFT(s)`);
            setStatus(
              `Polygon: fetching collection… batch ${batchIndex} (${walletCount} wallet${walletCount === 1 ? "" : "s"}) — ${total} NFT(s) so far`
            );
          },
        }),
      ]);
      allNfts.push(...(chunk || []));
      applyPolygonListEnrichment(
        allNfts,
        polygonContract,
        typeof metaRes?.contractName === "string" ? metaRes.contractName : null,
        typeof metaRes?.rawLogoUrl === "string" ? metaRes.rawLogoUrl : null
      );
    } else {
      const scopedContract = getLoadContractFilter(chain);
      if (scopedContract) {
        setStatus(`Loading ${scopedContract.slice(0, 10)}… only (faster than full wallet).`);
      }
      const WALLET_BATCH_SIZE = 3;
      for (let i = 0; i < state.wallets.length; i += WALLET_BATCH_SIZE) {
        const batch = state.wallets.slice(i, i + WALLET_BATCH_SIZE);
        const batchNum = Math.floor(i / WALLET_BATCH_SIZE) + 1;
        const totalBatches = Math.ceil(state.wallets.length / WALLET_BATCH_SIZE);
        showLoading(gatherMsg, "");
        const batchMsg = scopedContract
          ? `Collection load… wallet batch ${batchNum}/${totalBatches}.`
          : `Gathering NFTs… wallet batch ${batchNum}/${totalBatches}.`;
        setStatus(batchMsg);
        reportProductWalletScan(
          batchMsg.replace(/\.$/, ""),
          0.1 + (batchNum / totalBatches) * 0.55,
        );
        const results = await Promise.all(
          batch.map((w) =>
            fetchNFTsFromWorker({
              wallet: w,
              chain,
              contractAddresses: scopedContract || undefined,
              onProgress: onNftPageProgress,
              bypassCache: bypassNftCache,
              refreshAlchemy,
            })
          )
        );
        results.forEach((nfts) => allNfts.push(...(nfts || [])));
      }
    }

    let walletNftRows = allNfts.slice();
  const staleRevealContracts = contractsWithSharedArtFingerprint(
      walletNftRows.filter((n) => n && typeof n === "object")
    );
    if (
      staleRevealContracts.length > 0 &&
      chain !== "apechain" &&
      chain !== "solana" &&
      state.wallets.length > 0
    ) {
      setStatus("Refreshing revealed art from Alchemy (stale metadata)…");
      showLoading(gatherMsg, "");
      const refreshed = [];
      for (const contract of staleRevealContracts) {
        for (const w of state.wallets) {
          try {
            const rows = await fetchNFTsFromWorker({
              wallet: w,
              chain,
              contractAddresses: contract,
              bypassCache: true,
              refreshAlchemy: true,
            });
            if (Array.isArray(rows)) refreshed.push(...rows);
          } catch (err) {
            console.warn("[FlexGrid] Reveal metadata refresh failed", contract, err?.message || err);
          }
        }
      }
      if (refreshed.length) {
        walletNftRows = mergeRawNftRowsByTokenKey(walletNftRows, refreshed);
      }
    }

    showLoading(gatherMsg, "");
    await yieldToPaint();
    if (DEV) console.log("RAW NFT COUNT (all wallets)", walletNftRows.length);
    if (DEV) console.log("RAW SAMPLE (all)", walletNftRows.slice(0, 10).map((nft) => ({
      contract: nft?.contract?.address,
      name: nft?.contract?.name || nft?.collection?.name,
      tokenType: nft?.tokenType || nft?.id?.tokenMetadata?.tokenType,
      balance: nft?.balance,
      tokenId: nft?.tokenId,
      idTokenId: nft?.id?.tokenId,
    })));
    const validNfts = walletNftRows.filter((n) => n && typeof n === "object");
    const normalized = [];
    const NORMALIZE_CHUNK = 200;
    for (let ni = 0; ni < validNfts.length; ni += NORMALIZE_CHUNK) {
      const end = Math.min(validNfts.length, ni + NORMALIZE_CHUNK);
      for (let j = ni; j < end; j++) normalized.push(normalizeNFT(validNfts[j], chain));
      if (end < validNfts.length) {
        showLoading(gatherMsg, `${end}/${validNfts.length}`);
        await yieldToPaint();
      }
    }
    if (chain === "apechain" && normalized.length > 0) {
      try {
        const s = normalized[0];
        console.log("[ApeChain Debug] NFT sample:", s);
        console.log("[ApeChain Debug] image fields:", {
          media: s?.media,
          rawMetadata: s?.rawMetadata,
          raw: s?.raw,
          _rawImageUrl: s?._rawImageUrl,
          _displayImageUrl: s?._displayImageUrl,
        });
      } catch (_) {}
    }
    const deduped = dedupeNFTs(normalized);
    showLoading(gatherMsg, "Organizing collections");
    reportProductWalletScan("Organizing collections…", 0.94);
    await yieldToPaint();
    const expanded = expandNFTs(deduped);
    if (DEV) console.log("EXPANDED NFT COUNT", expanded.length);
    const grouped = groupByCollection(expanded);
    window.allNFTs = walletNftRows;
    window.collections = grouped;
    const displayedCount = grouped.reduce((s, c) => s + (c.nfts?.length ?? 0), 0);
    if (DEV) console.log(`NFT load complete: total ${allNfts.length} fetched → ${deduped.length} deduped → ${expanded.length} expanded → ${displayedCount} in ${grouped.length} collections`);

    showLoading(gatherMsg, "");
    state.collections = grouped;
    resetCollectionSelectionState();

    renderCollectionsList();
    syncCollectionsWizardUi();
    if (productDiscoveryOnly) {
      productDiscoveryOnly = false;
      endWalletLookupUi();
      return;
    }
    if (isAppV3()) {
      syncSelectedKeysFromSelection();
      onWalletLoadComplete();
    }
    goToStep(2);
    /* Let the collections screen paint before starting contract-metadata + logo patch work */
    requestAnimationFrame(() => {
      requestAnimationFrame(() => queueCollectionLogoFetches());
    });

    const buildBtn = $("gridBuildBtn");
    const exportBtn = $("gridExportBtn");
    if (buildBtn) buildBtn.disabled = !hasItemsForBuild();
    if (exportBtn) exportBtn.disabled = true;

    const stageMeta = $("stageMeta");
    if (stageMeta) stageMeta.textContent = "Wallets loaded — select collections, then 🧩 Build grid.";

    setStatus(
      grouped.length > 0
        ? `🎉 Boom! Loaded your wallets — ${grouped.length} collection(s) found`
        : chain === "polygon"
          ? `😅 No NFTs from this contract for these wallet(s). Double-check the contract and that you still hold items there.`
          : `😅 Hmm... no NFTs found here`
    );
    showConnectionStatus(true);

    persistWalletsFromSuccessfulLoad(chain, state.wallets);
    renderSavedWalletsPanel();
    renderPolygonSavedStrip();

    await new Promise((r) => setTimeout(r, 400));
    endWalletLookupUi();
  } catch (err) {
    endWalletLookupUi();
    const raw = (err?.message || "Error loading NFTs.").toLowerCase();
    let userMsg = "Something went wrong loading your NFTs. Please check your wallet addresses and try again.";
    if (raw.includes("upstream connect error")) {
      userMsg = "Our servers had a temporary hiccup. Please try again in a moment.";
    } else if (raw.includes("502") || raw.includes("service temporarily unavailable")) {
      userMsg = "Service temporarily unavailable. Please try again.";
    } else if ((raw.includes("invalid") && raw.includes("api")) || raw.includes("unauthorized") || raw.includes("api key")) {
      userMsg = "Configuration issue. Please contact the site owner.";
    } else if (
      raw.includes("timed out") ||
      raw.includes("timeout") ||
      raw.includes("aborterror") ||
      raw.includes("abort")
    ) {
      const fromApi = String(err?.message || "").trim();
      userMsg =
        fromApi && (raw.includes("timed out") || raw.includes("timeout") || raw.includes("aborterror"))
          ? fromApi
          : "Request timed out. Try again in a moment.";
      if (!userMsg.toLowerCase().includes("this happens sometimes")) {
        userMsg += " This happens sometimes.";
      }
    }
    setStatus(`❌ ${userMsg}`);
    addError(err, "Load Wallets", { userToast: true });
    showConnectionStatus(false);
  } finally {
    loadWalletsInFlight = false;
    enableButtons();
  }
}

/** Shorten long address-like names for display (e.g. 0x3006b9de...ddfb) */
function shortenForDisplay(name) {
  if (typeof name !== "string" || !name) return name || "";
  const s = name.trim();
  if (/^0x[a-fA-F0-9]{40}$/.test(s)) return s.slice(0, 6) + "..." + s.slice(-4);
  if (isValidSolanaWalletAddress(s)) return s.slice(0, 4) + "..." + s.slice(-4);
  return s;
}

/** Convert raw NFT to grid item format { contract, tokenId, image, name, attributes, sourceKey } */
function nftToGridItem(nft, sourceKey = "") {
  const contractAddr = (
    nft?._contractAddress ||
    nft?.contract?.address ||
    nft?.collection?.address ||
    nft?.contractAddress ||
    ""
  )
    .toString()
    .trim()
    .toLowerCase();
  const tokenId = (nft?._tokenId ?? nft?.tokenId ?? nft?.token_id ?? nft?.id?.tokenId ?? nft?.id ?? "").toString().trim();
  const safeTokenId = tokenId && tokenId !== "null" ? tokenId : "0";
  const rawArt = primaryRawArtUrlForNft(nft);
  const proxied = rawArt ? gridProxyUrl(rawArt) || normalizeImageUrl(rawArt) || null : null;
  const image = proxied && !isFlexGridNonArtImageUrl(proxied) ? proxied : rawArt && !isFlexGridNonArtImageUrl(rawArt) ? rawArt : null;
  const m = mergedNFTMetadata(nft);
  const name =
    nft?.name ||
    nft?.title ||
    (typeof m?.name === "string" && m.name.trim()) ||
    nft?.metadata?.name ||
    (safeTokenId ? `#${safeTokenId}` : "Unnamed NFT");
  if (DEV) console.log("RENDERING NFT", { name: nft?.title || nft?.name, contract: nft?.contract?.address });
  const attributes =
    nft?.rawMetadata?.attributes ||
    nft?.rawMetadata?.metadata?.attributes ||
    nft?.metadata?.attributes ||
    nft?.contractMetadata?.openSea?.traits ||
    [];
  const item = {
    contract: contractAddr,
    tokenId: safeTokenId,
    image,
    name,
    attributes,
    sourceKey: sourceKey || contractAddr,
  };
  if (nft._instanceId) item._instanceId = nft._instanceId;
  if (typeof nft._rawImageUrl === "string" && nft._rawImageUrl.trim()) item._rawImageUrl = nft._rawImageUrl.trim();
  if (typeof nft._displayImageUrl === "string" && nft._displayImageUrl.trim()) item._displayImageUrl = nft._displayImageUrl.trim();
  const imageCandidates =
    Array.isArray(nft._imageCandidates) && nft._imageCandidates.length
      ? nft._imageCandidates
      : collectNftImageUrlVariants(nft);
  if (imageCandidates.length) {
    item._imageCandidates = imageCandidates.slice(0, 10);
    item.imageCandidates = item._imageCandidates;
  }
  const remembered = rememberedWinningUrlForIdentity(nftImageCacheIdentity(nft));
  if (remembered) item._resolvedDisplayUrl = remembered;
  return item;
}

/** Unique key for grouping NFTs. Uses address when present; otherwise derives from name so collections without address don't merge. */
function getCollectionKey(nft) {
  const addr = (
    nft?.contract?.address ||
    nft?.collection?.address ||
    nft?.contractAddress ||
    ""
  )
    .toString()
    .trim()
    .toLowerCase();

  if (addr) return addr;

  const colName = (
    nft?.contract?.name ||
    nft?.collection?.name ||
    nft?.title ||
    "Unknown Collection"
  )
    .toString()
    .trim();

  const slug = colName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    || "unknown";

  return `unknown_${slug}`;
}

function rawNftRowKey(nft) {
  const contract = String(
    nft?.contractAddress || nft?.contract?.address || nft?.collection?.address || ""
  )
    .trim()
    .toLowerCase();
  const tid = String(nft?.tokenId ?? nft?.token_id ?? nft?.id?.tokenId ?? nft?.id ?? "").trim();
  return contract && tid ? `${contract}:${tid}` : "";
}

function mergeRawNftRowsByTokenKey(primary, fresh) {
  const map = new Map();
  for (const n of primary || []) {
    const k = rawNftRowKey(n);
    if (k) map.set(k, n);
  }
  for (const n of fresh || []) {
    const k = rawNftRowKey(n);
    if (k) map.set(k, n);
  }
  return [...map.values()];
}

function dedupeNFTs(nfts) {
  const seen = new Set();
  const out = [];
  let dupes = 0;
  for (let i = 0; i < nfts.length; i++) {
    const nft = nfts[i];
    if (!nft || typeof nft !== "object") continue;
    try {
      const collectionKey = nft._contractAddress || getCollectionKey(nft);
      const tokenId = nft._tokenId || (nft?.tokenId ?? nft?.token_id ?? nft?.id?.tokenId ?? nft?.id ?? `_${i}`).toString().trim();
      const safeTokenId = tokenId && tokenId !== "null" ? tokenId : `_${i}`;
      const key = `${collectionKey}:${safeTokenId}`;
      if (seen.has(key)) {
        dupes++;
        continue;
      }
      seen.add(key);
      out.push(nft);
    } catch (e) {
      if (DEV) console.warn("dedupeNFTs: error for NFT, including anyway", e?.message);
      out.push(nft);
    }
  }
  if (DEV && dupes > 0) console.log(`dedupeNFTs: ${nfts.length} → ${out.length} unique (${dupes} duplicates)`);
  return out;
}

const PLACEHOLDER_IMAGE = "";

/**
 * Normalize NFT into consistent shape with _contractAddress, _tokenId, _tokenType, _balance, _chain.
 * Safe for Alchemy v2/v3 payloads (missing contract or media does not throw).
 */
function normalizeNFT(nft, chain) {
  const _chain = String(chain || state.chain || "eth").toLowerCase();
  const _contractAddress = (nft.contract?.address || nft.collection?.address || nft.contractAddress || "")
    .toString().trim().toLowerCase() || "unknown";
  const _tokenId = (
    nft.tokenId ??
    nft.token_id ??
    (typeof nft.id === "object" && nft.id !== null ? nft.id?.tokenId : nft.id) ??
    "unknown"
  ).toString().trim();
  const _tokenType = String(nft.tokenType || nft.id?.tokenMetadata?.tokenType || "ERC721").toUpperCase();
  const _balance = Math.max(1, parseInt(nft.balance || "1", 10) || 1);
  const merged = mergedNFTMetadata(nft);
  const name =
    (typeof nft.name === "string" && nft.name.trim()) ||
    (typeof nft.title === "string" && nft.title.trim()) ||
    (typeof merged?.name === "string" && merged.name.trim()) ||
    (typeof nft.metadata?.name === "string" && nft.metadata.name.trim()) ||
    "Unnamed NFT";
  const collectionName =
    (typeof nft.collection?.name === "string" && nft.collection.name.trim()) ||
    (typeof nft.contract?.name === "string" && nft.contract.name.trim()) ||
    (typeof nft.contractMetadata?.name === "string" && nft.contractMetadata.name.trim()) ||
    "Unknown Collection";
  let rawImage = null;
  let imageCandidates = [];
  try {
    imageCandidates = collectNftImageUrlVariants(nft);
    rawImage = imageCandidates[0] || primaryRawArtUrlForNft(nft);
    rawImage = rawImage ? String(rawImage).trim() : null;
  } catch (err) {
    console.warn("[FlexGrid] normalizeNFT image:", err?.message || err);
    rawImage = null;
    imageCandidates = [];
  }
  const displayImage = rawImage ? (toProxyUrl(rawImage) || normalizeImageUrl(rawImage) || null) : null;
  return {
    ...nft,
    _contractAddress,
    _tokenId,
    _tokenType,
    _balance,
    _chain,
    name,
    collection: nft.collection && typeof nft.collection === "object" ? { ...nft.collection, name: collectionName } : { name: collectionName },
    _rawImageUrl: rawImage,
    _displayImageUrl: displayImage,
    _imageCandidates: imageCandidates.slice(0, 10),
    image: displayImage || rawImage || (typeof nft.image === "string" ? nft.image : null) || null,
  };
}

/** Expand ERC1155 by _balance, add _instanceId to all */
function expandNFTs(nfts) {
  const out = [];
  for (const nft of nfts) {
    const addr = nft._contractAddress || (nft.contract?.address || nft.contractAddress || "").toString().toLowerCase();
    const tokenId = nft._tokenId || (nft.tokenId ?? nft.token_id ?? nft.id?.tokenId ?? "").toString();
    const tokenType = String(nft._tokenType || nft.tokenType || "ERC721").toUpperCase();

    if (tokenType === "ERC1155") {
      const balance = nft._balance || Math.max(1, parseInt(nft.balance || "1", 10) || 1);
      for (let i = 0; i < balance; i++) {
        out.push({ ...nft, _instanceId: `${addr}_${tokenId}_${i}` });
      }
    } else {
      out.push({ ...nft, _instanceId: `${addr}_${tokenId}` });
    }
  }
  return out;
}

/** Image extraction — never blocks render. Caller must wrap with normalizeImageUrl. Never returns the collection OpenSea logo as token art. */
function getImage(nft) {
  const logo = extractCollectionLogoRawUrlFromNft(nft);
  const raw = pickPrimaryTokenArtUrl(nft, { collectionLogo: logo });
  const s = raw ? coerceUrlCandidate(raw) : "";
  if (s) return s;
  const variants = collectNftImageUrlVariants(nft);
  return variants[0] || "";
}

function groupByCollection(nfts) {
  /** collections[key] = { key, name, nfts: [], count: 0 } — group by _contractAddress only */
  const collections = {};

  for (let i = 0; i < nfts.length; i++) {
    const nft = nfts[i];
    if (!nft || typeof nft !== "object") continue;

    const key = nft._contractAddress || (nft.contract?.address || nft.collection?.address || nft.contractAddress || "")
      .toString().trim().toLowerCase() || "unknown";

    if (!collections[key]) {
      const collectionName =
        nft.contract?.name ||
        nft.collection?.name ||
        nft.contractMetadata?.name ||
        nft.title ||
        nft.contract?.address ||
        "Unknown Collection";
      collections[key] = {
        key,
        name: String(collectionName || "Unknown Collection").trim() || "Unknown Collection",
        nfts: [],
        count: 0,
        /** Raw logo URL from Alchemy contract metadata (openSea.imageUrl); never use in img/src without proxy */
        logo: null,
      };
    }
    collections[key].nfts.push(nft);
    if (!collections[key].logo) {
      const fromMeta = extractCollectionLogoRawUrlFromNft(nft);
      if (fromMeta) collections[key].logo = fromMeta;
    }
  }

  Object.keys(collections).forEach((k) => {
    const derived = collections[k].nfts.length;
    // Solana can provide the true collection size even when we slice items for performance.
    // Keep ETH/Base/Ape behavior unchanged.
    let declared = 0;
    if (k && k.startsWith("sol:")) {
      for (const n of collections[k].nfts) {
        const v = Number(n?._collectionTotalCount || 0);
        if (Number.isFinite(v) && v > declared) declared = v;
      }
    }
    collections[k].count = Math.max(derived, declared);
    if (!collections[k].logo) {
      collections[k].logo = getCollectionLogoUrlForRow(collections[k]);
    }
  });

  const collectionList = Object.values(collections);
  const sorted = collectionList.sort((a, b) => b.count - a.count);

  if (DEV) {
    console.log("COLLECTION COUNT", Object.keys(collections).length);
    Object.values(collections).slice(0, 20).forEach((c) => {
      console.log("COLLECTION", {
        key: c.key,
        name: c.name,
        count: c.count,
        sampleIds: c.nfts.slice(0, 5).map((n) => n._instanceId),
      });
    });
  }

  return sorted;
}

// ---------- Export + helpers ----------

async function loadImageWithRetry(src, tries = 2, timeoutMs = 25000) {
  let lastErr = null;

  for (let i = 0; i < tries; i++) {
    try {
      const img = await Promise.race([
        loadImage(src),
        new Promise((_, rej) => setTimeout(() => rej(new Error("Image load timeout")), timeoutMs)),
      ]);
      return img;
    } catch (e) {
      lastErr = e;
      await sleep(250 + i * 250);
    }
  }
  throw lastErr || new Error("Image failed: " + src);
}

function drawPlaceholder(ctx, x, y, w, h) {
  // Intentionally blank
}

/** Slightly larger than layout rect — softens JPEG seams; see EXPORT_TILE_BLEED (kept small to avoid tile overlap). */
function exportTileDrawRect(x, y, w, h) {
  const bleed = EXPORT_TILE_BLEED;
  const ox = w * (bleed / 2);
  const oy = h * (bleed / 2);
  return { x: x - ox, y: y - oy, w: w * (1 + bleed), h: h * (1 + bleed) };
}

/** Classic grid may lead with empty filler cells — match pblo to first real tile if possible. */
function flexGridFirstTileForPbloAnchor(tiles) {
  if (!tiles?.length) return null;
  for (const t of tiles) {
    if (t?.dataset?.kind === "empty") continue;
    const key = String(t?.dataset?.key || "");
    if (key.startsWith("logo_")) continue;
    if (t?.dataset?.kind === "nft") return t;
  }
  for (const t of tiles) {
    if (t?.dataset?.kind === "empty") continue;
    return t;
  }
  return tiles[0];
}

let pbloBannerMeasureCtx = null;

function poweredBannerMeasureCtx() {
  if (pbloBannerMeasureCtx) return pbloBannerMeasureCtx;
  const c = document.createElement("canvas");
  pbloBannerMeasureCtx = c.getContext("2d");
  return pbloBannerMeasureCtx;
}

const PBLO_BANNER_PAD_X_EM = 0.38;
const PBLO_BANNER_PAD_Y_EM = 0.22;

/** Font size so full banner text fits inside outer tile width (padding scales with em). */
function poweredBannerFontSizeForTileWidth(tileW, text) {
  if (!text || tileW <= 0) return 8;
  const ctx = poweredBannerMeasureCtx();
  const min = 3.5;
  const max = 16;
  let lo = min;
  let hi = max;
  let best = min;
  while (hi - lo > 0.2) {
    const mid = (lo + hi) / 2;
    const innerW = tileW - mid * PBLO_BANNER_PAD_X_EM * 2;
    if (innerW <= 0) {
      hi = mid;
      continue;
    }
    ctx.font = `800 ${mid}px Nunito, system-ui, sans-serif`;
    if (ctx.measureText(text).width <= innerW) {
      best = mid;
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return Math.max(min, Math.min(max, best));
}

function drawPoweredByLabsBannerOnTileRect(ctx, dx, dy, tileW, tileH) {
  const text = GRID_POWERED_BY_BANNER_TEXT;
  const fontSize = poweredBannerFontSizeForTileWidth(tileW, text);
  const padX = fontSize * PBLO_BANNER_PAD_X_EM;
  const padY = fontSize * PBLO_BANNER_PAD_Y_EM;
  ctx.save();
  ctx.font = `800 ${fontSize}px Nunito, system-ui, sans-serif`;
  const barH = fontSize * 1.12 + padY * 2;
  ctx.fillStyle = "rgba(17, 17, 17, 0.78)";
  ctx.fillRect(dx, dy, Math.max(1, tileW), barH);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, dx + padX, dy + barH / 2);
  ctx.restore();
}

/** Match CSS object-fit: cover; object-position: center (no stretch). */
function drawImageCover(ctx, img, dx, dy, dw, dh) {
  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;
  if (!nw || !nh || !dw || !dh) return;
  const scale = Math.max(dw / nw, dh / nh);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (nw - sw) / 2;
  const sy = (nh - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function exportCanvasUniformScale(ctx) {
  try {
    const m = ctx.getTransform();
    return Math.max(Math.abs(m.a), Math.abs(m.d), 1);
  } catch (_) {
    return 2;
  }
}

/** Long edge of this tile in output bitmap pixels (ctx is already scaled). */
function exportTileOutputLongPx(ctx, dw, dh) {
  return Math.max(1, dw, dh) * exportCanvasUniformScale(ctx);
}

function exportBitmapLongEdgeSharpEnough(bw, bh, ctx, dw, dh) {
  const need = exportTileOutputLongPx(ctx, dw, dh);
  const src = Math.max(bw || 0, bh || 0);
  if (src <= 0) return false;
  return src >= need * 0.9;
}

/** CDN URLs often include `?w=…` / `width=` — try a de-sized variant for export. */
function expandUrlVariantsForExport(url) {
  const s = String(url || "").trim();
  if (!s || s.startsWith("data:") || s.startsWith("blob:")) return [];
  const out = [];
  try {
    const u = new URL(s);
    const host = u.hostname.toLowerCase();
    const sized =
      u.searchParams.has("w") ||
      u.searchParams.has("width") ||
      u.searchParams.has("h") ||
      u.searchParams.has("height") ||
      /seadn\.io|looksrare|blur\.io|openseauserdata|nft-cdn/i.test(host);
    if (!sized) return [];
    u.searchParams.delete("w");
    u.searchParams.delete("width");
    u.searchParams.delete("h");
    u.searchParams.delete("height");
    const next = u.toString();
    if (next !== s) out.push(next);
  } catch (_) {}
  return out;
}

/** Extra image URLs to try when exporting (full-res alternates not in dataset.rawUrl). */
function buildExportImageExpandedUrlList(tile) {
  const uniq = new Set();
  const add = (u) => {
    const t = typeof u === "string" ? u.trim() : "";
    if (!t || t.startsWith("__CANDS__:") || t.startsWith("blob:")) return;
    for (const c of buildImageCandidates(t)) {
      if (c) uniq.add(c);
    }
    for (const v of expandUrlVariantsForExport(t)) {
      for (const c of buildImageCandidates(v)) {
        if (c) uniq.add(c);
      }
    }
  };

  const raw = String(getRawArtUrlForGridTile(tile) || "").trim();
  if (raw.startsWith("__CANDS__:")) {
    try {
      const arr = JSON.parse(raw.slice("__CANDS__:".length));
      if (Array.isArray(arr)) for (const c of arr) add(String(c || ""));
    } catch (_) {}
  } else add(raw);

  const key = String(tile?.dataset?.key || "").trim();
  const wantColl = String(tile?.dataset?.collectionKey || "").trim().toLowerCase();
  for (const it of state.currentGridItems || []) {
    if (isGridSlotEmpty(it)) continue;
    if (getGridItemKey(it) !== key) continue;
    if (wantColl && String(it?.sourceKey || "").trim().toLowerCase() !== wantColl) continue;
    if (typeof it._displayImageUrl === "string") add(it._displayImageUrl);
    if (typeof it._rawImageUrl === "string") add(it._rawImageUrl);
    if (typeof it.image === "string") add(it.image);
    if (Array.isArray(it.imageCandidates)) for (const c of it.imageCandidates) add(String(c || ""));
    if (Array.isArray(it._imageCandidates)) for (const c of it._imageCandidates) add(String(c || ""));
    if (typeof it._resolvedDisplayUrl === "string") add(it._resolvedDisplayUrl);
    break;
  }

  const sk = selectionKeyFromImageIdentity(gridTileImageIdentity(tile));
  if (sk) {
    const remembered = resolvedImageBySelectionKey.get(sk);
    if (typeof remembered === "string" && remembered.trim()) add(remembered);
  }

  return [...uniq];
}

/**
 * PNG export: screen `<img>` can look loaded while canvas draw still fails (decode race, WebKit paint,
 * or rare CORS quirks). Decode + drawImage, then createImageBitmap, then re-fetch via proxy/gateways.
 */
async function drawImageCoverWithExportFallbacks(ctx, tile, img, dx, dy, dw, dh) {
  if (!img || tile?.dataset?.kind === "empty") {
    drawPlaceholder(ctx, dx, dy, dw, dh);
    return;
  }
  if (typeof img.decode === "function") {
    try {
      await img.decode();
    } catch (_) {}
  }

  let drew = false;

  const tryFetchBitmap = async (url, requireSharp) => {
    if (!url || typeof url !== "string" || typeof createImageBitmap !== "function") return false;
    const u = url.trim();
    if (!u || u.startsWith("data:")) return false;
    const res = await fetch(u, { mode: "cors", credentials: "omit", cache: "force-cache" });
    if (!res.ok) return false;
    const blob = await res.blob();
    const bmp = await createImageBitmap(blob);
    try {
      if (requireSharp && !exportBitmapLongEdgeSharpEnough(bmp.width, bmp.height, ctx, dw, dh)) {
        return false;
      }
      drawImageCover(ctx, bmp, dx, dy, dw, dh);
      drew = true;
      return true;
    } catch (_) {
      return false;
    } finally {
      if (typeof bmp.close === "function") bmp.close();
    }
  };

  if (isImgUsable(img)) {
    try {
      drawImageCover(ctx, img, dx, dy, dw, dh);
      drew = true;
      if (exportBitmapLongEdgeSharpEnough(img.naturalWidth, img.naturalHeight, ctx, dw, dh)) return;
    } catch (e) {
      if (DEV) console.warn("[export] drawImageCover failed, retrying", e);
      drew = false;
    }
  }

  try {
    if (typeof createImageBitmap === "function" && isImgUsable(img)) {
      const bmp = await createImageBitmap(img);
      try {
        if (exportBitmapLongEdgeSharpEnough(bmp.width, bmp.height, ctx, dw, dh)) {
          drawImageCover(ctx, bmp, dx, dy, dw, dh);
          drew = true;
          return;
        }
      } finally {
        if (typeof bmp.close === "function") bmp.close();
      }
    }
  } catch (_) {}

  const seen = new Set();
  const allUrls = [];
  const pushU = (u) => {
    const t = String(u || "").trim();
    if (!t || seen.has(t)) return;
    seen.add(t);
    allUrls.push(t);
  };

  pushU((img.currentSrc || img.src || "").trim());
  const rawDom = String(tile?.dataset?.rawUrl || "").trim();
  if (rawDom) for (const u of buildImageCandidates(rawDom)) pushU(u);
  for (const u of buildExportImageExpandedUrlList(tile)) pushU(u);

  for (let i = 0; i < allUrls.length; i++) {
    try {
      if (await tryFetchBitmap(allUrls[i], true)) return;
    } catch (_) {}
  }
  for (let i = 0; i < allUrls.length; i++) {
    try {
      if (await tryFetchBitmap(allUrls[i], false)) return;
    } catch (_) {}
  }

  if (!drew) drawPlaceholder(ctx, dx, dy, dw, dh);
}

// ✅ WKWebView-safe export handler + browser fallback
async function saveCanvasPNG(canvas, filename = "lo-grid.png") {
  const useJpeg = /\.jpe?g$/i.test(filename);
  const mime = useJpeg ? "image/jpeg" : "image/png";
  const quality = useJpeg ? 0.95 : undefined;
  const dataUrl = canvas.toDataURL(mime, quality);

  // ✅ iOS Arcade: send to Swift via message handler
  if (window.webkit?.messageHandlers?.flexgrid) {
    window.webkit.messageHandlers.flexgrid.postMessage({
      type: "exportPNG",
      filename,
      dataUrl,
    });
    return;
  }

  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, mime, useJpeg ? quality : undefined)
  );

  if (!blob) {
    if (isIOS()) {
      const win = window.open(dataUrl, "_blank");
      if (!win) alert("Popup blocked. Allow popups to save the image.");
      return;
    }
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }

  if (isIOS()) {
    const url = URL.createObjectURL(blob);
    const win = window.open(url, "_blank");
    if (!win) alert("Popup blocked. Allow popups to save the image.");
    setTimeout(() => URL.revokeObjectURL(url), 8000);
    return;
  }

  const url = URL.createObjectURL(blob);
  triggerBrowserFileDownload(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 8000);
}

function triggerBrowserFileDownload(href, filename) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename || "download";
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Post-export share sheet (X intent + follow). Shown only after successful grid/GIF export. */
const FLEXGRID_SHARE_PAGE_URL = "https://littleollielabs.com/flexgrid/";
const FLEXGRID_SHARE_TWEET_TEXT =
  "Just turned my NFTs into a FlexGrid 🔥 Multi-chain now live (ETH, Base, ApeChain) 👀";
/**
 * Strict ASCII prefill for Web Intent (X rejects many Unicode chars in query, e.g. em dash U+2014).
 * Link is appended in the same `text` value — skip separate `url` param (fewer edge-case failures).
 */
const FLEXGRID_SHARE_INTENT_BODY =
  "Just turned my NFTs into a FlexGrid - ETH, Base, ApeChain are live. Try it:";

function buildXIntentTweetUrl(_shareText, shareUrl) {
  try {
    const link = String(shareUrl || "").trim() || FLEXGRID_SHARE_PAGE_URL;
    const body = `${FLEXGRID_SHARE_INTENT_BODY} ${link}`.replace(/\s+/g, " ").trim();
    const u = new URL("https://twitter.com/intent/tweet");
    u.searchParams.set("text", body.slice(0, 280));
    return u.href;
  } catch (_) {
    return "https://twitter.com/intent/tweet";
  }
}

function createShareModal({ shareText, shareUrl }) {
  document.querySelector(".flexgrid-share-overlay")?.remove();

  const overlay = document.createElement("div");
  overlay.className = "flexgrid-share-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "flexgrid-share-title");

  const modal = document.createElement("div");
  modal.className = "flexgrid-share-modal";
  modal.innerHTML = `
    <div class="flexgrid-share-content">
      <button type="button" class="flexgrid-share-close-x" aria-label="Close">×</button>
      <img class="flexgrid-share-banner" src="src/assets/images/header.png" alt="" width="560" height="120" decoding="async" aria-hidden="true" />
      <div class="flexgrid-share-inner">
        <h2 id="flexgrid-share-title">🔥 Your FlexGrid is ready</h2>
        <p class="flexgrid-share-sub">Show it off on X and tag us 👇</p>
        <div class="flexgrid-share-buttons">
          <a href="#" id="flexgrid-share-intent" target="_blank" rel="noopener noreferrer" class="flexgrid-share-btn flexgrid-share-btn--primary">Share on X</a>
          <a href="https://x.com/littleollienft" target="_blank" rel="noopener noreferrer" class="flexgrid-share-btn flexgrid-share-btn--secondary">Follow @littleollienft</a>
        </div>
        <button type="button" class="flexgrid-share-close">Close</button>
      </div>
    </div>
  `;

  const intent = modal.querySelector("#flexgrid-share-intent");
  if (intent instanceof HTMLAnchorElement) {
    intent.href = buildXIntentTweetUrl(shareText, shareUrl);
  }

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  const close = () => {
    document.removeEventListener("keydown", onKeyDown);
    overlay.remove();
  };

  function onKeyDown(e) {
    if (e.key === "Escape") close();
  }
  document.addEventListener("keydown", onKeyDown);

  modal.addEventListener("click", (e) => e.stopPropagation());
  modal.querySelector(".flexgrid-share-close-x")?.addEventListener("click", close);
  modal.querySelector(".flexgrid-share-close")?.addEventListener("click", close);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });
}

/** Fire after download has been triggered; deferred so export is never blocked. */
function offerFlexGridShareAfterExport() {
  requestAnimationFrame(() => {
    try {
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(
          `${FLEXGRID_SHARE_TWEET_TEXT} ${FLEXGRID_SHARE_PAGE_URL}`.replace(/\s+/g, " ").trim()
        );
      }
    } catch (_) {}
    createShareModal({
      shareText: FLEXGRID_SHARE_TWEET_TEXT,
      shareUrl: FLEXGRID_SHARE_PAGE_URL,
    });
  });
}

function triggerDonationPopupAfterSuccessfulExport() {
  // Post-export UI only; must not affect export/watermark internals.
  setTimeout(() => {
    try {
      showDonationPopup();
    } catch (_) {}
  }, 500);
}

function isImgUsable(img) {
  return img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0;
}

/** NFT tiles boot with `GRID_LOADING_PLACEHOLDER_SRC`; that image is “complete” before real art loads — do not treat as export-ready. */
function countNftTilesStillAwaitingLoad(tiles) {
  let n = 0;
  for (const t of tiles || []) {
    if (t?.dataset?.kind !== "nft") continue;
    if (t.classList.contains("isMissing")) continue;
    const img = t.querySelector("img");
    if (isImgUsable(img)) continue;
    if (t.classList.contains("isLoaded") && img) continue;
    n++;
  }
  return n;
}

/** Start image fetch for any NFT tile that has not begun (lazy / progressive grid). */
function ensureExportGridImageLoads(tiles) {
  for (const tile of tiles || []) {
    if (tile?.dataset?.kind !== "nft") continue;
    const raw = String(tile?.dataset?.rawUrl || "").trim();
    if (!raw) continue;
    const img = tile.querySelector("img");
    if (!img) continue;
    if (img.dataset.didStartLoad === "1") continue;
    img.dataset.didStartLoad = "1";
    void loadTileImage(tile, img, raw).catch(() => {});
  }
}

function waitForTileExportSettled(tile, img, timeoutMs) {
  if (!tile || tile.dataset?.kind !== "nft") return Promise.resolve();
  if (!img) return Promise.resolve();
  if (tile.classList.contains("isMissing")) return Promise.resolve();
  if (tile.classList.contains("isLoaded") && isImgUsable(img)) return Promise.resolve();

  return new Promise((resolve) => {
    let settled = false;
    let iv = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (iv) clearInterval(iv);
      iv = null;
      try {
        img.removeEventListener("load", onImg);
        img.removeEventListener("error", onImg);
      } catch (_) {}
      resolve();
    };

    const tick = () => {
      if (tile.classList.contains("isMissing")) return finish();
      if (tile.classList.contains("isLoaded") && isImgUsable(img)) return finish();
      if (Date.now() - started > timeoutMs) return finish();
    };

    const onImg = () => tick();
    const started = Date.now();
    img.addEventListener("load", onImg);
    img.addEventListener("error", onImg);
    iv = setInterval(tick, 80);
    tick();
  });
}

async function waitForExportImages(tiles) {
  ensureExportGridImageLoads(tiles);

  const preloadById = new Map();
  for (const t of tiles || []) {
    const raw = String(t?.dataset?.rawUrl || "").trim();
    if (!raw || t?.dataset?.kind === "empty") continue;
    const candidates = buildImageCandidates(raw);
    if (!candidates.length) continue;
    const id = cacheKeyFromRawArt(raw, {
      contract: t?.dataset?.contract,
      tokenId: t?.dataset?.tokenId,
    });
    if (!preloadById.has(id)) preloadById.set(id, { id, candidates, rawArt: raw });
  }
  const preloadRows = [...preloadById.values()];
  if (preloadRows.length) {
    const flat = [];
    for (const row of preloadRows) {
      if (row?.candidates && Array.isArray(row.candidates)) {
        for (const c of row.candidates) {
          if (c) flat.push(c);
        }
      }
    }
    if (flat.length) await preloadResolvedUrlsForExport(flat);
  }

  const settleMs = state?.whaleMode ? 20000 : 28000;
  await Promise.all((tiles || []).map((tile) => waitForTileExportSettled(tile, tile.querySelector("img"), settleMs)));

  const imgs = (tiles || []).map((t) => t.querySelector("img")).filter(Boolean);
  await Promise.all(
    imgs.map(async (img) => {
      if (typeof img.decode !== "function") return;
      try {
        await img.decode();
      } catch (_) {}
    })
  );
}

/** Progressive grid build leaves gaps in export if tiles are not mounted yet. */
function ensureAllGridTilesMountedForExport() {
  const meta = state.gridLayoutMeta;
  const grid = getGridPrimary();
  const overflow = getGridOverflow();
  const items = state.currentGridItems;
  if (!grid || !Array.isArray(items) || !meta) return;

  if (meta.mode === "classic") {
    const target = items.length;
    let existing = 0;
    for (const ch of grid.children) {
      if (ch.classList?.contains("tile")) existing += 1;
    }
    for (let i = existing; i < target; i++) {
      const tile = makeGridTileForClassicSlot(items[i], String(i));
      clearTileGridPlacement(tile);
      setTileDraggableForLayout(tile);
      grid.appendChild(tile);
    }
  }

  if (overflow && meta.overflowTotalSlots && overflow.style.display !== "none") {
    const primarySlots = meta.primarySlotCount ?? meta.totalSlots ?? items.length;
    const overflowItems = items.slice(primarySlots);
    let existingO = 0;
    for (const ch of overflow.children) {
      if (ch.classList?.contains("tile")) existingO += 1;
    }
    for (let j = existingO; j < overflowItems.length; j++) {
      const t = makeNFTTile(overflowItems[j]);
      t.dataset.orderIndex = String(primarySlots + j);
      clearTileGridPlacement(t);
      setTileDraggableForLayout(t);
      overflow.appendChild(t);
    }
  }

  ensureExportGridImageLoads(queryAllGridTiles());
}

let exportPngInFlight = false;

async function exportPNG() {
  if (exportPngInFlight) {
    setStatus("📸 Export already in progress…");
    return;
  }
  exportPngInFlight = true;
  try {
    setStatus("📸 Preparing your FlexGrid…");
    const primary = getGridPrimary();
    if (!primary) return setStatus("😅 Nothing to export yet — build a grid first!");

    ensureAllGridTilesMountedForExport();
    const tiles = queryAllGridTiles();
    if (!tiles.length) return setStatus("😅 Nothing to export yet — build a grid first!");

    await waitForExportImages(tiles);
    const stillLoading = countNftTilesStillAwaitingLoad(tiles);
    if (stillLoading > 0) {
      setStatus(
        `📸 ${stillLoading} tile${stillLoading === 1 ? "" : "s"} still loading artwork — wait until the grid finishes, then export again.`,
      );
      return;
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const plan = buildDeterministicExportPlan({
      meta: state.gridLayoutMeta,
      primaryGrid: primary,
      overflowGrid: getGridOverflow(),
      settings: state,
      tiles,
    });

    if (!plan.placements.length) {
      setStatus("😅 Could not read grid layout for export — try rebuilding the grid.");
      return;
    }

    let { pad, scale, outWidth: outW, outHeight: outH, logicalWidth, logicalHeight, placements } =
      plan;

    if (outW * outH > maxCanvasArea()) {
      setStatus(
        "This grid is too large to export at full resolution on this device. Try fewer NFTs or export on desktop.",
      );
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setStatus("😕 Canvas not supported in this browser.");
      return;
    }
    ctx.scale(scale, scale);
    ctx.imageSmoothingQuality = "high";

    const exportBg = state.settingsCanvasBg === "dark" ? "#111111" : "#ffffff";
    ctx.fillStyle = exportBg;
    ctx.fillRect(0, 0, logicalWidth + pad * 2, logicalHeight + pad * 2);

    const firstAnchor = flexGridFirstTileForPbloAnchor(tiles);
    const totalTiles = placements.length;
    for (let i = 0; i < totalTiles; i++) {
      const { tile, x, y, w, h } = placements[i];
      if (i % 12 === 0 || i === totalTiles - 1) {
        setStatus(`📸 Creating your image… ${Math.round(((i + 1) / totalTiles) * 100)}%`);
      }

      const { x: dx, y: dy, w: dw, h: dh } = exportTileDrawRect(
        pad + x,
        pad + y,
        w,
        h,
      );

      const kind = tile?.dataset?.kind;
      if (kind === "empty") continue;

      const img = tile.querySelector("img");
      await drawImageCoverWithExportFallbacks(ctx, tile, img, dx, dy, dw, dh);
      if (state.settingsShowPbloBranding && firstAnchor && tile === firstAnchor) {
        drawPoweredByLabsBannerOnTileRect(ctx, dx, dy, dw, dh);
      }
    }

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob || blob.size < 32) {
      setStatus("😕 Export encoding failed — try again on Wi‑Fi or a smaller grid.");
      if (DEV) console.warn("[export] toBlob failed", { outW, outH, scale });
      return;
    }

    if (DEV) {
      console.log("[export] deterministic layout", {
        tiles: placements.length,
        logicalWidth,
        logicalHeight,
        scale,
        outW,
        outH,
        bytes: blob.size,
        meta: state.gridLayoutMeta,
      });
    }

    await saveCanvasPNG(canvas, "lo-grid.png");

    setStatus("✨ Your FlexGrid is ready — check your downloads");
    updateGuideGlow();
    offerFlexGridShareAfterExport();
    triggerDonationPopupAfterSuccessfulExport();
  } catch (err) {
    console.error(err);
    setStatus("😕 Oops, export failed. Try again?");
  } finally {
    exportPngInFlight = false;
  }
}

// ---------- GIF Export (Create GIF) ----------
// Note: for gif.js "quality", LOWER numbers = better quality (but slower/bigger).
var GRID_GIF_SIZE = 512;
var GRID_GIF_CONFIG = {
  size: 512,
  maxFrames: 25,
  delay: 350,
  // Lower = better quality in gif.js (but slower / larger). Slight bump.
  quality: 10,
};
var MAX_GIF_FRAMES = 400;
var GRID_GIF_MAX_NFT_FRAMES = MAX_GIF_FRAMES;
var gridGifLastSpeedPos = 50;

function gridGifBranding() {
  var L = typeof window !== "undefined" ? window.LO_GIF_BRANDING : null;
  if (!L || typeof L.drawWatermark !== "function" || typeof L.createFinalFrameImageData !== "function") {
    throw new Error("GIF branding utilities failed to load. Refresh the page.");
  }
  return L;
}

function getGridGifNftTiles() {
  // Only tile types that represent NFTs/customs (not filler/empty slots).
  // Some tiles use dataset.kind === "missing" when assets fail to load.
  const tiles = queryAllGridTiles();
  return tiles.filter((t) => {
    const k = t?.dataset?.kind;
    return k === "nft" || k === "missing";
  });
}

function gridGifClamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function gridGifSpeedPosToNftDelayMs(pos) {
  // Mirrors OGT/Quirks mapping so "feel" matches.
  var p = gridGifClamp(Math.round(parseInt(String(pos), 10) || 0), 0, 100);
  if (p <= 50) {
    return Math.round(2000 + (GRID_GIF_CONFIG.delay - 2000) * (p / 50));
  }
  return Math.round(GRID_GIF_CONFIG.delay + (150 - GRID_GIF_CONFIG.delay) * ((p - 50) / 50));
}

function gridGifExportLimitFrames(frames, maxFrames) {
  var cap =
    typeof maxFrames === "number" &&
    isFinite(maxFrames) &&
    maxFrames > 0
      ? maxFrames
      : frames.length;
  if (frames.length <= cap) return frames.slice();
  var step = Math.ceil(frames.length / cap);
  return frames.filter(function (_, i) {
    return i % step === 0;
  });
}

function gridGifEffectiveNftFrameCount(orderedLength, maxPick) {
  if (orderedLength <= 0) return 0;
  var cap = Math.min(
    Math.max(1, Math.floor(maxPick)),
    GRID_GIF_MAX_NFT_FRAMES,
    orderedLength
  );
  var phantom = [];
  for (var i = 0; i < orderedLength; i++) phantom.push(i);
  return gridGifExportLimitFrames(phantom, cap).length;
}

function gridGifFormatSeconds(ms) {
  var sec = Math.max(0, Math.round(ms)) / 1000;
  var d = sec >= 10 ? 1 : 2;
  return Number(sec.toFixed(d)).toString() + " s";
}

function gridGifGetWorkerScriptUrl() {
  try {
    return new URL("vendor/gif.worker.js", document.baseURI || window.location.href).href;
  } catch (e) {
    return "vendor/gif.worker.js";
  }
}

function gridGifMakeCanvas(size, bg) {
  var canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  var ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported.");
  // Prefer higher quality resampling when we downscale NFT art into the GIF frame.
  try {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
  } catch (_) {
    // Older browsers may not support imageSmoothingQuality; ignore.
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

function drawImageContain(ctx, img, x, y, w, h) {
  if (!img) return;
  var iw = img.naturalWidth || img.width;
  var ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  var scale = Math.min(w / iw, h / ih);
  var dw = iw * scale;
  var dh = ih * scale;
  var dx = x + (w - dw) / 2;
  var dy = y + (h - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

function gridGifOpenModal(on) {
  var m = $("gridGifOptionsModal");
  if (!m) return;
  m.classList.toggle("hidden", !on);
  m.setAttribute("aria-hidden", on ? "false" : "true");
}

function gridGifOpenCreating(on) {
  var m = $("gridGifCreatingModal");
  if (!m) return;
  m.classList.toggle("hidden", !on);
  m.setAttribute("aria-hidden", on ? "false" : "true");
}

function getRecommendedExportType(nftCount) {
  var n = Math.max(0, Math.round(Number(nftCount) || 0));
  if (n <= 200) return "gif";
  if (n <= 400) return "gif-warning";
  return "mp4";
}

function setGridExportTypeUI(type) {
  var t = type === "mp4" ? "mp4" : "gif";
  state.exportType = t;
  var gifBtn = $("gridExportTypeGif");
  var mp4Btn = $("gridExportTypeMp4");
  if (gifBtn) {
    gifBtn.classList.toggle("btnPrimary", t === "gif");
    gifBtn.setAttribute("aria-pressed", t === "gif" ? "true" : "false");
  }
  if (mp4Btn) {
    mp4Btn.classList.toggle("btnPrimary", t === "mp4");
    mp4Btn.setAttribute("aria-pressed", t === "mp4" ? "true" : "false");
  }
  var confirm = $("gridGifOptionsConfirm");
  if (confirm) confirm.textContent = t === "mp4" ? "Export MP4" : "Export GIF";
}

function updateGridExportTypeHint(nftCount) {
  var hintEl = $("gridExportTypeHint");
  if (!hintEl) return;
  var rec = getRecommendedExportType(nftCount);
  if (rec === "gif-warning") {
    hintEl.textContent = "⚠️ GIF may be slow for larger collections. MP4 recommended.";
  } else if (rec === "mp4") {
    hintEl.textContent = "🚀 MP4 recommended for large collections (faster + smoother).";
  } else {
    hintEl.textContent = "";
  }
}

function pickVideoMimeType() {
  try {
    if (typeof window.MediaRecorder !== "function") return "";
    var prefers = [
      "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
    ];
    for (var i = 0; i < prefers.length; i++) {
      var t = prefers[i];
      if (window.MediaRecorder.isTypeSupported && window.MediaRecorder.isTypeSupported(t)) return t;
    }
  } catch (_) {}
  return "";
}

async function exportMP4() {
  var tiles = getGridGifNftTiles();
  var nftCount = tiles.length;
  if (nftCount === 0) {
    setStatus("😕 Nothing to export yet — build a grid first!");
    return;
  }

  var gifBtn = $("gridGifBtn");
  var pngBtn = $("gridExportBtn");
  if (gifBtn) gifBtn.disabled = true;
  if (pngBtn) pngBtn.disabled = true;

  // Safety: huge GIF-like runs as video can still be heavy, but much safer than gif.js.
  await waitForExportImages(tiles);
  if (countNftTilesStillAwaitingLoad(tiles) > 0) {
    setStatus("📸 Artwork still loading — wait for grid images to finish, then export again.");
    if (gifBtn) gifBtn.disabled = false;
    if (pngBtn) pngBtn.disabled = false;
    return;
  }

  var mime = pickVideoMimeType();
  if (!mime) {
    setStatus("😕 Video export not supported in this browser. Try GIF instead.");
    if (gifBtn) gifBtn.disabled = false;
    if (pngBtn) pngBtn.disabled = false;
    return;
  }

  var bg = "#0B0F1A";
  var size = GRID_GIF_SIZE;
  var fps = 30;
  var frameMs = Math.round(1000 / fps);

  var maxPick = parseInt(String($("gridGifOptionsMax")?.value || GRID_GIF_CONFIG.maxFrames), 10) || GRID_GIF_CONFIG.maxFrames;
  var speedPos = parseInt(String($("gridGifOptionsSpeed")?.value || gridGifLastSpeedPos), 10) || gridGifLastSpeedPos;
  gridGifLastSpeedPos = speedPos;
  var delayMs = gridGifSpeedPosToNftDelayMs(speedPos);

  // Respect the same frame limiting logic as GIF.
  var cap = Math.min(Math.max(1, Math.floor(maxPick)), GRID_GIF_MAX_NFT_FRAMES, nftCount);
  var phantom = [];
  for (var i = 0; i < nftCount; i++) phantom.push(i);
  var frameIndices = gridGifExportLimitFrames(phantom, cap);

  gridGifOpenCreating(true);
  setStatus("🎬 Creating MP4…");

  try {
    var L = gridGifBranding();
    var canvas = gridGifMakeCanvas(size, bg);
    var ctx = canvas.getContext("2d");
    var stream = canvas.captureStream(fps);

    var recorder = new window.MediaRecorder(stream, { mimeType: mime });
    var chunks = [];
    recorder.ondataavailable = function (e) {
      if (e && e.data && e.data.size) chunks.push(e.data);
    };

    var stopped = new Promise(function (resolve) {
      recorder.onstop = resolve;
    });

    recorder.start(250);

    function paintFrame(imgEl, includeWatermark) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);
      if (isImgUsable(imgEl)) drawImageContain(ctx, imgEl, 0, 0, size, size);
      if (includeWatermark) L.drawWatermark(ctx, size, size);
    }

    async function hold(ms) {
      var n = Math.max(1, Math.round(ms / frameMs));
      for (var j = 0; j < n; j++) {
        await new Promise(function (r) {
          setTimeout(r, frameMs);
        });
      }
    }

    // Opening brand frame (matches GIF).
    var firstLogoIndex = -1;
    for (var li = 0; li < tiles.length; li++) {
      var k = tiles[li]?.dataset?.key;
      if (typeof k === "string" && k.startsWith("logo_")) {
        firstLogoIndex = li;
        break;
      }
    }
    var logoTile = firstLogoIndex >= 0 ? tiles[firstLogoIndex] : tiles[0];
    var logoImg = logoTile ? logoTile.querySelector("img") : null;
    paintFrame(logoImg, true);
    await hold(1000);

    // NFT frames.
    for (var fi = 0; fi < frameIndices.length; fi++) {
      var idx = frameIndices[fi];
      var tile = tiles[idx];
      var img = tile ? tile.querySelector("img") : null;
      paintFrame(img, true);
      await hold(delayMs);
      if ((fi & 7) === 7) {
        // yield a touch on long exports
        await new Promise(function (r) {
          setTimeout(r, 0);
        });
      }
    }

    // Final promo frame: draw the cached CTA card.
    var finalIdata = L.createFinalFrameImageData(size, size);
    ctx.putImageData(finalIdata, 0, 0);
    var finalDelay =
      typeof L.finalFrameDelayMs === "function"
        ? L.finalFrameDelayMs(delayMs)
        : Math.round(delayMs * 1.5) + 500;
    await hold(finalDelay);

    recorder.stop();
    await stopped;

    var blob = new Blob(chunks, { type: mime.split(";")[0] || "video/webm" });
    var ext = mime.indexOf("video/mp4") === 0 ? "mp4" : "webm";
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "lo-grid." + ext;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 5000);

    gridGifOpenCreating(false);
    setStatus(
      ext === "mp4"
        ? "✨ MP4 saved! Check your downloads"
        : "✨ WebM video saved (this browser does not support MP4 encoding). Check your downloads"
    );
    updateGuideGlow();
    syncGridFooterButtons(!hasItemsForBuild(), false);
    offerFlexGridShareAfterExport();
    triggerDonationPopupAfterSuccessfulExport();
  } catch (e) {
    gridGifOpenCreating(false);
    const why = e instanceof Error && e.message ? e.message : String(e || "");
    setStatus(why ? "😕 MP4 export failed: " + why : "😕 MP4 export failed. Try again?");
    console.error(e);
    var gifBtn2 = $("gridGifBtn");
    var pngBtn2 = $("gridExportBtn");
    if (gifBtn2) gifBtn2.disabled = false;
    if (pngBtn2) pngBtn2.disabled = false;
    syncGridFooterButtons(!hasItemsForBuild(), false);
  }
}

async function exportGIF() {
  var tiles = getGridGifNftTiles();
  var nftCount = tiles.length;
  if (nftCount === 0) {
    setStatus("😕 Nothing to export yet — build a grid first!");
    return;
  }

  if (nftCount > MAX_GIF_FRAMES) {
    console.warn("[FlexGrid] GIF frame cap applies", { nftCount: nftCount, cap: MAX_GIF_FRAMES });
  }
  if (nftCount > 500) {
    setStatus("⚠️ This may crash your device. MP4 strongly recommended.");
  }

  var gifBtn = $("gridGifBtn");
  var pngBtn = $("gridExportBtn");

  try {
    await loadGifExportLibs();
  } catch (e) {
    addError(e, "GIF export", { userToast: true });
    if (gifBtn) gifBtn.disabled = false;
    if (pngBtn) pngBtn.disabled = false;
    syncGridFooterButtons(!hasItemsForBuild(), false);
    return;
  }

  // Prevent multiple concurrent exports.
  if (gifBtn) gifBtn.disabled = true;
  if (pngBtn) pngBtn.disabled = true;

  var maxPick = parseInt(String($("gridGifOptionsMax")?.value || GRID_GIF_CONFIG.maxFrames), 10) || GRID_GIF_CONFIG.maxFrames;
  var speedPos = parseInt(String($("gridGifOptionsSpeed")?.value || gridGifLastSpeedPos), 10) || gridGifLastSpeedPos;
  gridGifLastSpeedPos = speedPos;

  // Ensure images are ready to draw.
  await waitForExportImages(tiles);
  if (countNftTilesStillAwaitingLoad(tiles) > 0) {
    setStatus("📸 Artwork still loading — wait for grid images to finish, then export again.");
    if (gifBtn) gifBtn.disabled = false;
    if (pngBtn) pngBtn.disabled = false;
    return;
  }

  var bg = "#0B0F1A";
  var size = GRID_GIF_SIZE;

  var delayMs = gridGifSpeedPosToNftDelayMs(speedPos);
  var frameIndices = [];
  var cap = Math.min(Math.max(1, Math.floor(maxPick)), GRID_GIF_MAX_NFT_FRAMES, nftCount);
  var phantom = [];
  for (var i = 0; i < nftCount; i++) phantom.push(i);
  var limited = gridGifExportLimitFrames(phantom, cap);
  frameIndices = limited;
  var eff = frameIndices.length;

  gridGifOpenCreating(true);
  setStatus("🎞️ Creating GIF…");

  try {
    if (typeof window.GIF !== "function") {
      throw new Error("GIF library not loaded.");
    }

    var L = gridGifBranding();

    var gif = new window.GIF({
      workers: 2,
      quality: GRID_GIF_CONFIG.quality,
      repeat: 0,
      workerScript: gridGifGetWorkerScriptUrl(),
      width: size,
      height: size,
    });

    gif.on("progress", function (p) {
      var pct = Math.max(0, Math.min(100, Math.round((typeof p === "number" ? p : 0) * 100)));
      setStatus("Encoding GIF " + pct + "%");
    });

    gif.on("finished", function (blob) {
      gridGifOpenCreating(false);
      setStatus("✨ GIF saved! Check your downloads");
      updateGuideGlow();
      syncGridFooterButtons(!hasItemsForBuild(), false);
      var downloadOk = false;
      try {
        if (blob) {
          var outBlob = blob && blob.type === "image/gif" ? blob : new Blob([blob], { type: "image/gif" });
          var url = URL.createObjectURL(outBlob);
          var a = document.createElement("a");
          a.href = url;
          a.download = "lo-grid.gif";
          a.rel = "noopener";
          document.body.appendChild(a);
          a.click();
          a.remove();
          downloadOk = true;
          setTimeout(function () {
            URL.revokeObjectURL(url);
          }, 4000);
        }
      } catch (e) {
        console.error(e);
      }
      if (downloadOk) {
        offerFlexGridShareAfterExport();
        triggerDonationPopupAfterSuccessfulExport();
      }
    });

    // Opening brand frame: first collection logo tile (no pblo overlay).
    var brandCanvas = gridGifMakeCanvas(size, bg);
    var bctx = brandCanvas.getContext("2d");
    // Collection-logo tiles have dataset.key like "logo_<contract>" (see getGridItemKey()).
    var firstLogoIndex = -1;
    for (var li = 0; li < tiles.length; li++) {
      var k = tiles[li]?.dataset?.key;
      if (typeof k === "string" && k.startsWith("logo_")) {
        firstLogoIndex = li;
        break;
      }
    }
    var logoTile = firstLogoIndex >= 0 ? tiles[firstLogoIndex] : tiles[0];
    var logoImg = logoTile ? logoTile.querySelector("img") : null;
    if (isImgUsable(logoImg)) {
      drawImageCover(bctx, logoImg, 0, 0, size, size);
    }
    L.drawWatermark(bctx, size, size);
    var brandIdata = bctx.getImageData(0, 0, size, size);
    gif.addFrame(brandIdata, { delay: 1000, copy: true });

    // NFT frames.
    for (var fi = 0; fi < frameIndices.length; fi++) {
      var idx = frameIndices[fi];
      var tile = tiles[idx];
      var img = tile ? tile.querySelector("img") : null;
      var canvas = gridGifMakeCanvas(size, bg);
      var ctx = canvas.getContext("2d");
      if (isImgUsable(img)) {
        drawImageContain(ctx, img, 0, 0, size, size);
      }
      L.drawWatermark(ctx, size, size);
      var idata = ctx.getImageData(0, 0, size, size);
      gif.addFrame(idata, { delay: delayMs, copy: true });
      if ((fi & 3) === 3) {
        await new Promise(function (r) {
          setTimeout(r, 0);
        });
      }
    }

    // Final promo frame (always last) — white bg + black text.
    var finalIdata = L.createFinalFrameImageData(size, size);
    var finalDelay =
      typeof L.finalFrameDelayMs === "function"
        ? L.finalFrameDelayMs(delayMs)
        : Math.round(delayMs * 1.5) + 500;
    gif.addFrame(finalIdata, { delay: finalDelay, copy: true });

    gif.render();
  } catch (e) {
    gridGifOpenCreating(false);
    const why = e instanceof Error && e.message ? e.message : String(e || "");
    setStatus(
      why
        ? "😕 GIF export failed: " + (why.length > 120 ? why.slice(0, 117) + "…" : why)
        : "😕 GIF export failed. Try again?"
    );
    console.error(e);
    if (gifBtn) gifBtn.disabled = false;
    if (pngBtn) pngBtn.disabled = false;
    syncGridFooterButtons(!hasItemsForBuild(), false);
  }
}

function updateGridGifOptionsUi() {
  var tiles = getGridGifNftTiles();
  var nftCount = tiles.length;
  var maxInput = $("gridGifOptionsMax");
  var speedEl = $("gridGifOptionsSpeed");
  var summary = $("gridGifOptionsSummary");
  var duration = $("gridGifOptionsDuration");
  if (!maxInput || !speedEl) return;

  var cap = GRID_GIF_MAX_NFT_FRAMES;
  try {
    maxInput.max = String(cap);
  } catch (_) {}
  var defaultMaxPick = Math.min(nftCount, cap);
  maxInput.value = String(defaultMaxPick || 1);

  // Default export type is driven by recommendation when the modal opens.
  updateGridExportTypeHint(nftCount);

  var speedPos = parseInt(String(speedEl.value || gridGifLastSpeedPos), 10) || gridGifLastSpeedPos;
  var maxPick = parseInt(String(maxInput.value), 10) || defaultMaxPick;
  var eff = gridGifEffectiveNftFrameCount(nftCount, maxPick);
  var delayMs = gridGifSpeedPosToNftDelayMs(speedPos);
  var Lbr = typeof window !== "undefined" ? window.LO_GIF_BRANDING : null;
  var finalMs =
    Lbr && typeof Lbr.finalFrameDelayMs === "function"
      ? Lbr.finalFrameDelayMs(delayMs)
      : Math.round(delayMs * 1.5) + 500;
  var totalMs = 1000 + eff * delayMs + finalMs;

  if (summary) {
    summary.textContent =
      "Your grid has " +
      nftCount +
      " NFT tiles. This will export " +
      eff +
      " NFT frames plus the opening brand frame and a closing CTA frame.";
  }
  if (duration) {
    duration.textContent = "Estimated length: " + gridGifFormatSeconds(totalMs);
  }
}

function syncMp4ExportUi() {
  var mime = pickVideoMimeType();
  var mp4Btn = $("gridExportTypeMp4");
  var isMp4 = mime.indexOf("video/mp4") === 0;
  if (mp4Btn) {
    mp4Btn.disabled = !mime;
    mp4Btn.textContent = isMp4 ? "MP4" : mime ? "WebM video" : "MP4";
    mp4Btn.title = !mime
      ? "Video export is not supported in this browser. Use GIF or PNG."
      : isMp4
        ? "Export H.264 MP4"
        : "Exports WebM (not MP4) in this browser";
  }
}

function openGridGifOptions() {
  updateGridGifOptionsUi();
  syncMp4ExportUi();
  // Set default export type based on tile count (users can override).
  var tiles = getGridGifNftTiles();
  var rec = getRecommendedExportType(tiles.length);
  if (rec === "mp4" && pickVideoMimeType().indexOf("video/mp4") === 0) setGridExportTypeUI("mp4");
  else setGridExportTypeUI("gif");
  gridGifOpenModal(true);
  var maxInput = $("gridGifOptionsMax");
  if (maxInput) maxInput.focus();
}

function getComputedGridCols(gridEl) {
  if (!gridEl) return 1;
  const cs = window.getComputedStyle(gridEl);
  const tmpl = cs.gridTemplateColumns || "";

  const m = tmpl.match(/repeat\((\d+),/);
  if (m) return Math.max(1, parseInt(m[1], 10));

  const parts = tmpl.split(" ").filter(Boolean);
  return Math.max(1, parts.length);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// ---------- Collapsible sections ----------
function collapseWalletSection() {
  state.walletCollapsed = true;
  const el = $("walletSection");
  if (el) el.classList.add("collapsed");
  syncWalletHeader();
}
function expandWalletSection() {
  state.walletCollapsed = false;
  const el = $("walletSection");
  if (el) el.classList.remove("collapsed");
  syncWalletHeader();
}
function toggleWalletSection() {
  state.walletCollapsed = !state.walletCollapsed;
  const el = $("walletSection");
  if (el) {
    if (state.walletCollapsed) el.classList.add("collapsed");
    else el.classList.remove("collapsed");
  }
  syncWalletHeader();
}
function syncWalletHeader() {
  const header = $("walletSectionHeader");
  if (!header) return;
  const n = state.wallets?.length ?? 0;
  const label = header.querySelector("span:first-child");
  if (label) label.textContent = n > 0 ? `Wallets (${n})` : "Wallets";
}

function collapseCollectionsSection() {
  state.collectionsCollapsed = true;
  const el = $("collectionsSection");
  if (el) el.classList.add("collapsed");
}
function expandCollectionsSection() {
  state.collectionsCollapsed = false;
  const el = $("collectionsSection");
  if (el) el.classList.remove("collapsed");
}
function toggleCollectionsSection() {
  state.collectionsCollapsed = !state.collectionsCollapsed;
  const el = $("collectionsSection");
  if (el) {
    if (state.collectionsCollapsed) el.classList.add("collapsed");
    else el.classList.remove("collapsed");
  }
}

function toggleTraitOrderSection() {
  state.traitOrderCollapsed = !state.traitOrderCollapsed;
  const el = $("traitOrderSection");
  const header = $("traitOrderSectionHeader");
  if (el) {
    if (state.traitOrderCollapsed) el.classList.add("collapsed");
    else el.classList.remove("collapsed");
  }
  if (header) header.setAttribute("aria-expanded", state.traitOrderCollapsed ? "false" : "true");
}

function toggleStageLayoutSection() {
  const el = $("stageLayoutSection");
  const header = $("stageLayoutSectionHeader");
  if (!el) return;
  el.classList.toggle("collapsed");
  const collapsed = el.classList.contains("collapsed");
  if (header) header.setAttribute("aria-expanded", collapsed ? "false" : "true");
}

// ---------- Events + Retry ----------
(function bindEvents() {
  if (globalThis.__FLEXGRID_UI_EVENTS_BOUND__) return;
  globalThis.__FLEXGRID_UI_EVENTS_BOUND__ = true;
  console.log("[INIT] App started");

  const hubBackBtn = $("hubBackBtn");
  if (hubBackBtn && !hubBackBtn.dataset.boundHubBack) {
    hubBackBtn.dataset.boundHubBack = "1";
    hubBackBtn.addEventListener("click", onHubBackClick);
  }
  syncHubBackButton();

  wireSavedWalletsDropdown();
  renderSavedWalletsPanel();

  const walletInput = $("walletInput");
  if (walletInput) {
    walletInput.autocapitalize = "none";
    walletInput.autocomplete = "off";
    walletInput.spellcheck = false;
    walletInput.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        const value = String(walletInput.value || "").trim();
        if (!value) return;
        syncWalletsFromInput();
        uiState.wallet = value;
        uiState.step = 3;
        beginWalletLookupUi("Starting lookup…");
        void yieldToPaint().then(() => {
          triggerLoadWallets({ immediate: true });
        });
        renderUI({ scrollTop: true });
      }
    });
    walletInput.addEventListener("input", () => {
      if (walletValidationDebounce) clearTimeout(walletValidationDebounce);
      walletValidationDebounce = setTimeout(() => {
        syncWalletsFromInput();
        maybeAutoNewlineWalletInput();
        walletValidationDebounce = null;
      }, 200);
    });
    walletInput.addEventListener("scroll", () => {
      renderWalletInputOverlay();
    });
    walletInput.addEventListener("blur", () => {
      if (walletValidationDebounce) clearTimeout(walletValidationDebounce);
      walletValidationDebounce = null;
      syncWalletsFromInput();
      maybeAutoNewlineWalletInput();
    });
  }

  const polygonContractInput = $("polygonContractInput");
  if (polygonContractInput) {
    polygonContractInput.addEventListener("input", () => {
      syncPolygonSavedSelectionFromContractInput();
      enableButtons();
      updateWalletInputHint();
      schedulePolygonContractPreview();
    });
    polygonContractInput.addEventListener("blur", () => {
      const v = String(polygonContractInput.value || "").trim();
      if (v && !v.startsWith("0x")) polygonContractInput.value = v;
      syncPolygonSavedSelectionFromContractInput();
      enableButtons();
      updateWalletInputHint();
      schedulePolygonContractPreview();
    });
  }

  const polygonSaveCollectionBtn = $("polygonSaveCollectionBtn");
  if (polygonSaveCollectionBtn) {
    polygonSaveCollectionBtn.addEventListener("click", () => {
      void bookmarkPolygonCollectionFromUi();
    });
  }

  const polygonSavedStrip = $("polygonSavedStrip");
  if (polygonSavedStrip) {
    polygonSavedStrip.addEventListener("click", (e) => {
      const rm = e.target.closest?.(".polygonSavedCardRemove");
      if (rm) {
        e.preventDefault();
        e.stopPropagation();
        const sid = rm.getAttribute("data-saved-id-remove");
        if (sid && sid === polygonSavedCardSelectedId) clearPolygonSavedCardSelection();
        if (sid) removePolygonSavedCollection(sid);
        renderPolygonSavedStrip();
        syncWalletEntryUiForSelectedChain();
        return;
      }
      const card = e.target.closest?.(".polygonSavedCard");
      if (!card) return;
      const c = card.getAttribute("data-contract");
      if (!c) return;
      polygonSavedCardSelectedId = String(card.getAttribute("data-saved-id") || "");
      const sel = $("chainSelect");
      if (sel) {
        sel.value = "polygon";
        try {
          sel.dispatchEvent(new Event("change", { bubbles: true }));
        } catch (_) {
          applyChainSelectionFromDom();
        }
      }
      syncWalletEntryUiForSelectedChain();
      const wi = $("walletInput");
      // IMPORTANT: Saved collection cards must NOT overwrite the wallet the user entered above.
      // Only fill the wallet input from the card if the wallet input is currently empty.
      if (wi) {
        const existing = String(wi.value || "").trim();
        if (!existing) {
          const wSaved = card.getAttribute("data-wallet") || "";
          if (wSaved) wi.value = wSaved;
        }
      }
      if (polygonContractInput) polygonContractInput.value = c;
      syncWalletsFromInput();
      schedulePolygonContractPreview();
      // IMPORTANT UX: selecting a saved collection should only fill the contract input.
      // Do NOT auto-fetch NFTs / auto-advance pages; user must press "🔍 LOAD WALLET".
      if (uiState.step !== 2) {
        uiState.step = 2;
        renderUI({ scrollTop: true });
      }
    });
  }

  const selectAllBtn = $("selectAllBtn");
  const selectNoneBtn = $("selectNoneBtn");
  if (selectAllBtn) selectAllBtn.addEventListener("click", () => setAllCollections(true));
  if (selectNoneBtn) selectNoneBtn.addEventListener("click", () => setAllCollections(false));

  const customGridFileInput = $("customGridFileInput");
  const customGridChooseBtn = $("customGridChooseBtn");
  const customGridBuildBtn = $("customGridBuildBtn");
  if (customGridChooseBtn && customGridFileInput) {
    customGridChooseBtn.addEventListener("click", () => customGridFileInput.click());
    customGridFileInput.addEventListener("change", () => {
      const files = customGridFileInput.files;
      if (files?.length) {
        addCustomImagesFromFileList(files);
      }
      customGridFileInput.value = "";
    });
  }
  if (customGridBuildBtn) {
    customGridBuildBtn.addEventListener("click", () => buildCustomGrid());
  }

  renderStageLayoutPicker();
  renderCustomImagesPanel();

  const importInput = $("importImageInput");
  if (importInput) {
    importInput.addEventListener("change", () => {
      const files = importInput.files;
      const n = files?.length || 0;
      if (n) {
        const added = addCustomImagesFromFileList(files);
        finalizeCustomImageImport(added);
      }
      importInput.value = "";
    });
  }
  const gridImportImageBtn = $("gridImportImageBtn");
  if (gridImportImageBtn && importInput) gridImportImageBtn.addEventListener("click", () => importInput.click());

  const gridRemoveImportedBtn = $("gridRemoveImportedBtn");
  if (gridRemoveImportedBtn) {
    gridRemoveImportedBtn.addEventListener("click", () => toggleCustomImageRemoveMode());
  }

  const gridShuffleBtn = $("gridShuffleBtn");
  if (gridShuffleBtn) gridShuffleBtn.addEventListener("click", () => shuffleCurrentGridOrder());

  const chainSelect = $("chainSelect");
  if (chainSelect) {
    chainSelect.addEventListener("change", () => {
      applyChainSelectionFromDom();
      const ch = String(chainSelect.value || "eth").trim().toLowerCase();
      console.log("[FlexGrid] Chain selected:", ch);
      syncWalletEntryUiForSelectedChain();
    });
  }

  const loadBtn = $("loadBtn");
  if (loadBtn)
    loadBtn.addEventListener("click", () => {
      // Step 2 submit: set UI-only wallet, then trigger existing wallet/NFT load logic.
      const value = String(($("walletInput")?.value || "")).trim();
      if (!value) return;
      syncWalletsFromInput();
      uiState.wallet = value;
      uiState.step = 3;
      syncCollectionsWizardUi();
      beginWalletLookupUi("Starting lookup…");
      void yieldToPaint().then(() => {
        triggerLoadWallets({ immediate: true });
      });
      renderUI({ scrollTop: true });
    });
  const gridBuildBtn = $("gridBuildBtn");
  const gridExportBtn = $("gridExportBtn");
  if (gridBuildBtn)
    gridBuildBtn.addEventListener("click", () => {
      // Step 3 -> Step 4: keep build logic intact, only control visibility after.
      buildGrid();
      uiState.step = 4;
      renderUI({ scrollTop: true });
    });
  if (gridExportBtn) gridExportBtn.addEventListener("click", () => void exportPNG());
  const fgDownloadBtn = $("fgDownloadBtn");
  if (fgDownloadBtn) fgDownloadBtn.addEventListener("click", () => void exportPNG());
  const fgGifToolbarBtn = $("fgGifBtn");
  if (fgGifToolbarBtn) fgGifToolbarBtn.addEventListener("click", () => openGridGifOptions());

  const gridGifBtn = $("gridGifBtn");
  if (gridGifBtn) gridGifBtn.addEventListener("click", openGridGifOptions);

  const gifOptionsModal = $("gridGifOptionsModal");
  const gifOptionsClose = $("gridGifOptionsClose");
  const gifOptionsCancel = $("gridGifOptionsCancel");
  const gifOptionsConfirm = $("gridGifOptionsConfirm");
  const gifMaxInput = $("gridGifOptionsMax");
  const gifSpeedInput = $("gridGifOptionsSpeed");

  if (gifOptionsModal) {
    // Mobile Safari quirk: dragging the <input type="range"> thumb can end with a click on the overlay,
    // which closes the modal unexpectedly. Track whether the gesture started inside the panel.
    let startedInside = false;
    const panel = gifOptionsModal.querySelector(".grid-gif-options-panel");
    const markInside = () => {
      startedInside = true;
    };
    const clearInsideSoon = () => {
      // Clear on next tick so the same pointerup doesn't immediately allow a stray overlay click to close.
      setTimeout(() => {
        startedInside = false;
      }, 0);
    };
    if (panel) {
      panel.addEventListener("pointerdown", markInside);
      panel.addEventListener("touchstart", markInside, { passive: true });
      panel.addEventListener("pointerup", clearInsideSoon);
      panel.addEventListener("pointercancel", clearInsideSoon);
      panel.addEventListener("touchend", clearInsideSoon);
      panel.addEventListener("touchcancel", clearInsideSoon);
    }
    gifOptionsModal.addEventListener("click", (e) => {
      // Close only when clicking the overlay itself (and not after a drag gesture from inside).
      if (e.target === gifOptionsModal && !startedInside) gridGifOpenModal(false);
    });
  }
  if (gifOptionsClose) gifOptionsClose.addEventListener("click", () => gridGifOpenModal(false));
  if (gifOptionsCancel) gifOptionsCancel.addEventListener("click", () => gridGifOpenModal(false));
  if (gifOptionsConfirm)
    gifOptionsConfirm.addEventListener("click", () => {
      gridGifOpenModal(false);
      const tiles = getGridGifNftTiles();
      const nftCount = tiles.length;
      const rec = getRecommendedExportType(nftCount);
      const selected = state.exportType === "mp4" ? "mp4" : "gif";

      if (selected === "gif") {
        if (nftCount > 500) {
          setStatus("⚠️ This may crash your device. MP4 strongly recommended.");
        }
        if (rec === "mp4") {
          const ok = window.confirm("MP4 is recommended for this size. Continue with GIF anyway?");
          if (!ok) {
            setGridExportTypeUI("mp4");
            gridGifOpenModal(true);
            return;
          }
        }
        exportGIF();
        return;
      }
      exportMP4();
    });

  if (gifMaxInput) gifMaxInput.addEventListener("input", updateGridGifOptionsUi);
  if (gifSpeedInput) gifSpeedInput.addEventListener("input", updateGridGifOptionsUi);

  const exportTypeGif = $("gridExportTypeGif");
  const exportTypeMp4 = $("gridExportTypeMp4");
  const triggerExportFromToggle = (t) => {
    setGridExportTypeUI(t);
    // These top buttons are treated as quick actions.
    const c = $("gridGifOptionsConfirm");
    if (c) c.click();
  };
  if (exportTypeGif) exportTypeGif.addEventListener("click", () => triggerExportFromToggle("gif"));
  if (exportTypeMp4) exportTypeMp4.addEventListener("click", () => triggerExportFromToggle("mp4"));

  // Anti-regression: never auto-load wallets / skip chain selection on entry.
  // Any wrapper-provided sessionStorage shortcuts are intentionally ignored for the 4-step onboarding UX.

  // Step indicator clicks
  document.querySelectorAll(".stepItem").forEach((el) => {
    el.addEventListener("click", () => {
      const s = parseInt(el.dataset.step, 10);
      if (Number.isFinite(s)) handleStepClick(s);
    });
  });

  const exportTop = $("gridExportBtnTop");
  const exportMain = $("gridExportBtn");
  if (exportTop && exportMain) {
    exportTop.addEventListener("click", () => {
      if (!exportMain.disabled) exportMain.click();
    });
  }
  const backCollections = $("fgBackToCollections");
  if (backCollections) {
    backCollections.addEventListener("click", () => {
      uiState.step = 3;
      renderUI({ scrollTop: true });
    });
  }

  initFlexgrid2Shell();

  initWalletScope({ onChange: enableButtons });

  // Chain selection step
  initChainStep({
    onSelected: (chain) => {
      uiState.chain = chain || null;
      if (chain === "custom") {
        state.chain = "custom";
        state.host = null;
        uiState.wallet = null;
        renderUI();
        return;
      }
      applyChainSelectionFromDom();
      syncWalletEntryUiForSelectedChain();
      renderUI();
    },
    onGoToChainStep: () => {
      goToStep(1);
    },
    onChainStepComplete: () => {
      if (!getSelectedChains().length) return;
      applyChainToHiddenSelect(getSelectedChain());
      applyChainSelectionFromDom();
      syncWalletEntryUiForSelectedChain();
      goToStep(2);
    },
  });

  const walletNextBtn = $("walletNextBtn");
  if (walletNextBtn) {
    walletNextBtn.addEventListener("click", () => advanceFromWalletStep());
  }

  window.__fgQueryFeaturedOwnership = countOwnedNftsForContract;
  window.__fgMergeProductCollections = mergeProductCollectionsFromSpecs;
  window.__fgRenderCollectionsList = () => renderCollectionsList();
  window.__fgRenderOptionsNftPanel = () => renderProductOptionsNftPanel();
  window.__fgSetAllCollections = (on) => {
    setAllCollections(!!on);
    if (isAppV3() && getFlowPane() === "flex") {
      if (hasItemsForBuild()) buildGrid();
      syncFlexCounts();
      refreshProductOptionsPanels();
      syncProductGridExportState();
    }
  };
  $("fgOptSelectAllCollections")?.addEventListener("click", () => window.__fgSetAllCollections(true));
  $("fgOptClearCollections")?.addEventListener("click", () => window.__fgSetAllCollections(false));
  $("fgOptSelectAllNfts")?.addEventListener("click", () => window.__fgSetAllCollections(true));
  $("fgOptClearNfts")?.addEventListener("click", () => window.__fgSetAllCollections(false));
  initAppFlow({
    onWalletContinue: advanceFromWalletStep,
    syncWalletsFromInput,
    makeFlexGrid: makeFlexGridFromSelections,
    discoverWallet: discoverWalletCollectionsProduct,
    queryFeaturedOwnership: countOwnedNftsForContract,
    getImageLoadSnapshot: () => {
      const st = state.imageLoadState || {};
      return {
        total: Number(st.total) || 0,
        loaded: Number(st.loaded) || 0,
        failed: Number(st.failed) || 0,
      };
    },
  });
  window.__fgRenderUiForPrefetch = () => renderUI({ scrollTop: false });
  window.__fgApplySettingsToGrids = () => applySettingsToLiveGrids();
  window.__fgSyncWatermark = () => syncWatermarkDOMToOneTile();
  window.flexgridFlowBack = flexgridFlowBack;
  window.__fgSetFlowLoadingMessage = setFlowLoadingMessage;
  window.__fgSetWalletScanProgress = setWalletScanProgress;
  window.__fgKickHeroVideos = kickHeroVideos;
  window.__fgProductLeaveGrid = () => {
    uiState.step = 2;
    renderUI({ scrollTop: true });
  };
  const fgLoadWholeWallet = $("fgLoadWholeWallet");
  if (fgLoadWholeWallet) {
    fgLoadWholeWallet.addEventListener("click", () => {
      try {
        document.querySelector('.fg-mode-btn[data-wallet-mode="full"]')?.click();
      } catch (_) {}
      const scoped = $("scopedContractInput");
      if (scoped) scoped.value = "";
      if ($("loadBtn")) $("loadBtn").click();
    });
  }

  initBootstrapUi();

  const retryBtn = $("retryBtn");
  if (retryBtn && typeof retryMissingTiles === "function") {
    retryBtn.addEventListener("click", retryMissingTiles);
  }
  const removeUnloadedBtn = $("removeUnloadedBtn");
  if (removeUnloadedBtn && typeof removeUnloadedAndReshuffle === "function") {
    removeUnloadedBtn.addEventListener("click", removeUnloadedAndReshuffle);
  }

  const clearErrBtn = $("clearErrorLog");
  if (clearErrBtn) clearErrBtn.addEventListener("click", clearErrorLog);

  const traitControlsContainer = $("collectionTraitControls");
  if (traitControlsContainer) {
    installTraitOrderDragHandlers();
    traitControlsContainer.addEventListener("change", (e) => {
      const sel = e.target;
      if (sel && sel.matches && sel.matches("select.trait-type") && sel.dataset.key) {
        onTraitChange(sel.dataset.key, sel.value || "");
      }
    });
  }

  const collectionsHeader = $("collectionsSectionHeader");
  if (collectionsHeader) {
    collectionsHeader.addEventListener("click", toggleCollectionsSection);
    collectionsHeader.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleCollectionsSection(); }
    });
  }

  const traitOrderHeader = $("traitOrderSectionHeader");
  if (traitOrderHeader) {
    traitOrderHeader.addEventListener("click", toggleTraitOrderSection);
    traitOrderHeader.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleTraitOrderSection(); }
    });
  }

  const stageLayoutSectionHeader = $("stageLayoutSectionHeader");
  if (stageLayoutSectionHeader) {
    stageLayoutSectionHeader.addEventListener("click", toggleStageLayoutSection);
    stageLayoutSectionHeader.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleStageLayoutSection(); }
    });
  }

  // Entry point
  uiState.step = 1;
  renderUI();
  syncWalletEntryUiForSelectedChain();

  const settingsBtn = $("settingsBtn");
  if (settingsBtn) {
    settingsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleSettings();
    });
  }

  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape") return;
      const manualOpen = manualModal.overlay && !manualModal.overlay.classList.contains("hidden");
      if (manualOpen) return;
      if (!state.isSettingsOpen) return;
      e.preventDefault();
      closeSettings();
    },
    true
  );

  window.addEventListener("resize", syncWatermarkDOMToOneTile);
  window.addEventListener("orientationchange", syncWatermarkDOMToOneTile);
})();

// Load configuration securely (deduped if the module is evaluated more than once)
let flexgridConfigInitPromise = null;
async function initializeConfig() {
  if (flexgridConfigInitPromise) return flexgridConfigInitPromise;
  flexgridConfigInitPromise = (async () => {
    try {
      const { loadConfig } = await import("./config.js");
      const config = await loadConfig();

      setImgProxy(config.workerUrl);

      if (!IMG_PROXY) {
        throw new Error("Unable to load configuration. Ensure your Worker supplies workerUrl.");
      }
      setConfigLoaded(true);
      try {
        window.__fgConfigReady = true;
      } catch (_) {}

      if (DEV) console.log("Config loaded");

      enableButtons();
      if (isPreviewFixtureActive()) {
        try {
          window.__fgConfigReady = true;
        } catch (_) {}
        setStatus(
          "Preview fixture — NFT lists use ?preview= data; ownership and exports still use the live Worker."
        );
      } else {
        setStatus("");
      }
      showConnectionStatus(false);
      updateGuideGlow();
    } catch (error) {
      flexgridConfigInitPromise = null;
      const statusEl = $("status");
      if (statusEl) {
        statusEl.innerHTML = `
        <div style="color: #ff6b6b; font-weight: 900; margin-bottom: 8px;">
          ⚠️ Configuration Error
        </div>
      `;

        const msg = document.createElement("div");
        msg.style.marginBottom = "8px";
        msg.textContent = error.message;

        statusEl.appendChild(msg);

        const hint = document.createElement("div");
        hint.style.fontSize = "16px";
        hint.style.opacity = "0.9";
        hint.textContent = "See docs/FLEX_GRID_SETUP.md in the flexgrid folder for setup instructions.";
        statusEl.appendChild(hint);
      }
      addError(error, "Config Loading", { userToast: true });

      const loadBtn = $("loadBtn");
      const buildBtn = $("gridBuildBtn");
      const exportBtn = $("gridExportBtn");
      if (loadBtn) loadBtn.disabled = true;
      if (buildBtn) buildBtn.disabled = true;
      if (exportBtn) exportBtn.disabled = true;
      syncGridFooterButtons(true, true);

      showConnectionStatus(false);
      throw error;
    }
  })();
  return flexgridConfigInitPromise;
}

void initializeConfig();
enableButtons();
